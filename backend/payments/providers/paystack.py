import hashlib
import hmac
import json
import logging
from decimal import Decimal

import requests
from django.conf import settings

from .base import InitiateResult, PaymentProvider, ProviderStatus, VerifyResult

logger = logging.getLogger('payments')

# Paystack transaction states -> ours
SUCCESS_STATES = {'success'}
FAILED_STATES = {'failed', 'abandoned', 'reversed'}


class PaystackProvider(PaymentProvider):
    name = 'paystack'

    def _headers(self):
        return {
            'Authorization': f'Bearer {settings.PAYSTACK_SECRET_KEY}',
            'Content-Type': 'application/json',
        }

    def initiate(self, transaction) -> InitiateResult:
        payload = {
            'email': transaction.email or f'{transaction.phone_number}@members.nyamiraconference.org',
            'amount': int(transaction.total_amount * 100),  # cents
            'currency': transaction.currency,
            'reference': transaction.paystack_reference,
            'mobile_money': {'phone': '+' + transaction.phone_number, 'provider': 'mpesa'},
            'metadata': {
                'church_id': transaction.local_church_id,
                'church': transaction.local_church.name if transaction.local_church else '',
            },
        }
        try:
            response = requests.post(
                f'{settings.PAYSTACK_BASE_URL}/charge',
                json=payload,
                headers=self._headers(),
                timeout=settings.PAYMENT_HTTP_TIMEOUT,
            )
            body = response.json()
        except (requests.RequestException, ValueError) as exc:
            logger.warning('Paystack charge failed for %s: %s', transaction.paystack_reference, exc)
            return InitiateResult(ok=False, message='Could not reach the payment service. Please try again.')

        data = body.get('data') or {}
        if body.get('status') and data.get('status') not in FAILED_STATES:
            return InitiateResult(ok=True, provider_reference=str(data.get('id') or ''), raw=body)
        message = data.get('gateway_response') or data.get('message') or body.get('message') or 'The payment request was declined.'
        return InitiateResult(ok=False, message=message, raw=body)

    def verify(self, transaction) -> VerifyResult:
        try:
            response = requests.get(
                f'{settings.PAYSTACK_BASE_URL}/transaction/verify/{transaction.paystack_reference}',
                headers=self._headers(),
                timeout=settings.PAYMENT_HTTP_TIMEOUT,
            )
            body = response.json()
        except (requests.RequestException, ValueError) as exc:
            logger.warning('Paystack verify failed for %s: %s', transaction.paystack_reference, exc)
            return VerifyResult(status=ProviderStatus.ERROR, message=str(exc))

        if response.status_code == 404 or (not body.get('status') and 'not found' in str(body.get('message', '')).lower()):
            return VerifyResult(status=ProviderStatus.NOT_FOUND, message=body.get('message', ''), raw=body)
        if not body.get('status'):
            return VerifyResult(status=ProviderStatus.ERROR, message=body.get('message', ''), raw=body)

        data = body.get('data') or {}
        state = (data.get('status') or '').lower()
        amount = Decimal(data['amount']) / 100 if data.get('amount') is not None else None
        # Paystack puts the M-Pesa confirmation code in receipt_number for mobile money.
        authorization = data.get('authorization') or {}
        receipt = data.get('receipt_number') or authorization.get('receipt_number') or ''

        if state in SUCCESS_STATES:
            status = ProviderStatus.SUCCESS
        elif state in FAILED_STATES:
            status = ProviderStatus.FAILED
        else:
            status = ProviderStatus.PENDING
        return VerifyResult(
            status=status,
            amount=amount,
            currency=data.get('currency', ''),
            receipt_number=str(receipt),
            message=data.get('gateway_response') or '',
            raw=body,
        )

    def webhook_reference(self, request):
        signature = request.headers.get('x-paystack-signature', '')
        if not signature or not settings.PAYSTACK_SECRET_KEY:
            return None
        expected = hmac.new(settings.PAYSTACK_SECRET_KEY.encode('utf-8'), request.body, hashlib.sha512).hexdigest()
        if not hmac.compare_digest(expected, signature):
            return None
        try:
            event = json.loads(request.body)
        except ValueError:
            return None
        return (event.get('data') or {}).get('reference')
