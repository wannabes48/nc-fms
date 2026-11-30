"""All money logic lives here: creating a gift, starting payment, and applying
the gateway's answer. Views stay thin and call these functions."""
import logging
import uuid
from datetime import timedelta
from decimal import Decimal

from django.conf import settings
from django.db import transaction as db_transaction
from django.utils import timezone

from finance.models import Transaction, TransactionAllocation

from .providers import ProviderStatus, get_provider

logger = logging.getLogger('payments')

Status = Transaction.TransactionStatus


def generate_reference():
    return f"NC-{uuid.uuid4().hex[:12].upper()}"


def create_gift(*, user, church, phone, lines, idempotency_key=None, email=None):
    """Save a PENDING transaction with its allocations in one database transaction.

    `lines` is a validated list of (category, Decimal amount, description).
    Returns (transaction, created). A repeated idempotency key returns the original.
    """
    if idempotency_key:
        existing = Transaction.objects.filter(idempotency_key=idempotency_key, user=user).first()
        if existing:
            return existing, False

    total = sum((amount for _, amount, _ in lines), Decimal('0'))
    with db_transaction.atomic():
        tx = Transaction.objects.create(
            user=user,
            local_church=church,
            total_amount=total,
            phone_number=phone,
            paystack_reference=generate_reference(),
            provider=settings.PAYMENT_PROVIDER,
            idempotency_key=idempotency_key or None,
            email=email or None,
            status=Status.PENDING,
        )
        TransactionAllocation.objects.bulk_create([
            TransactionAllocation(
                transaction=tx,
                category=category,
                amount=amount,
                custom_description=(description or None) if category.requires_description else None,
            )
            for category, amount, description in lines
        ])
    return tx, True


def start_payment(tx):
    """Send the STK push for a saved transaction. On failure the row is marked FAILED."""
    result = get_provider(tx.provider).initiate(tx)
    if result.ok:
        tx.provider_reference = result.provider_reference
        tx.gateway_response = {'initiate': result.raw}
        tx.save(update_fields=['provider_reference', 'gateway_response', 'updated_at'])
    else:
        tx.status = Status.FAILED
        tx.failure_reason = (result.message or 'The payment request could not be sent.')[:255]
        tx.gateway_response = {'initiate': result.raw}
        tx.save(update_fields=['status', 'failure_reason', 'gateway_response', 'updated_at'])
        logger.info('STK push for %s failed: %s', tx.paystack_reference, tx.failure_reason)
    return result


def apply_verification(tx_id, result):
    """Apply a gateway answer to a transaction. Safe to call many times."""
    with db_transaction.atomic():
        tx = Transaction.objects.select_for_update().get(pk=tx_id)
        tx.last_checked_at = timezone.now()
        fields = ['last_checked_at', 'updated_at']

        if tx.status != Status.PENDING:
            # Already settled. Only fill in a missing receipt code.
            if result.status == ProviderStatus.SUCCESS and result.receipt_number and not tx.mpesa_receipt_number:
                tx.mpesa_receipt_number = result.receipt_number
                fields.append('mpesa_receipt_number')
            tx.save(update_fields=fields)
            return tx

        if result.status == ProviderStatus.SUCCESS:
            tx.gateway_response = {**(tx.gateway_response or {}), 'verify': result.raw}
            tx.mpesa_receipt_number = result.receipt_number or tx.mpesa_receipt_number
            tx.paid_at = timezone.now()
            fields += ['gateway_response', 'mpesa_receipt_number', 'paid_at', 'status']
            amount_ok = result.amount is not None and result.amount == tx.total_amount
            currency_ok = (result.currency or tx.currency).upper() == tx.currency.upper()
            if amount_ok and currency_ok:
                tx.status = Status.COMPLETED
            else:
                tx.status = Status.REVIEW
                tx.failure_reason = (
                    f'Paid {result.currency} {result.amount} but expected {tx.currency} {tx.total_amount}'
                )[:255]
                fields.append('failure_reason')
                logger.error('Amount mismatch on %s: %s', tx.paystack_reference, tx.failure_reason)

        elif result.status == ProviderStatus.FAILED:
            tx.status = Status.FAILED
            tx.failure_reason = (result.message or 'Cancelled or not completed on the phone.')[:255]
            tx.gateway_response = {**(tx.gateway_response or {}), 'verify': result.raw}
            fields += ['status', 'failure_reason', 'gateway_response']

        elif result.status == ProviderStatus.NOT_FOUND and _is_expired(tx):
            tx.status = Status.FAILED
            tx.failure_reason = 'The payment was never started on the phone.'
            fields += ['status', 'failure_reason']

        elif result.status == ProviderStatus.PENDING and _is_expired(tx):
            tx.status = Status.FAILED
            tx.failure_reason = 'Timed out waiting for M-Pesa.'
            fields += ['status', 'failure_reason']

        tx.save(update_fields=fields)
        return tx


def verify_and_apply(tx):
    result = get_provider(tx.provider).verify(tx)
    if result.status == ProviderStatus.ERROR:
        Transaction.objects.filter(pk=tx.pk).update(last_checked_at=timezone.now())
        tx.refresh_from_db()
        return tx
    return apply_verification(tx.pk, result)


def maybe_verify_pending(tx):
    """Called while the app polls: ask the gateway directly if the webhook is slow."""
    if tx.status != Status.PENDING:
        return tx
    now = timezone.now()
    old_enough = tx.created_at <= now - timedelta(seconds=settings.PAYMENT_VERIFY_AFTER_SECONDS)
    not_recent = tx.last_checked_at is None or tx.last_checked_at <= now - timedelta(seconds=settings.PAYMENT_RECHECK_INTERVAL)
    if old_enough and not_recent:
        return verify_and_apply(tx)
    return tx


def reconcile_pending(min_age_seconds=60, limit=200):
    """Check every gift still PENDING with the gateway. Run from cron."""
    cutoff = timezone.now() - timedelta(seconds=min_age_seconds)
    pending = Transaction.objects.filter(status=Status.PENDING, created_at__lte=cutoff).order_by('created_at')[:limit]
    counts = {}
    for tx in pending:
        updated = verify_and_apply(tx)
        counts[updated.status] = counts.get(updated.status, 0) + 1
    return counts


def _is_expired(tx):
    return tx.created_at <= timezone.now() - timedelta(minutes=settings.PAYMENT_EXPIRE_MINUTES)
