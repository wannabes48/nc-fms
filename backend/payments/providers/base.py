"""The interface every mobile-money gateway implements.

Paystack is used today. A Daraja (direct Paybill) provider can be added later by
implementing this class and setting PAYMENT_PROVIDER=daraja; nothing else changes.
"""
from dataclasses import dataclass, field
from decimal import Decimal
from typing import Optional


class ProviderStatus:
    SUCCESS = 'success'
    FAILED = 'failed'
    PENDING = 'pending'
    NOT_FOUND = 'not_found'
    ERROR = 'error'  # could not reach the gateway; try again later


@dataclass
class InitiateResult:
    ok: bool
    provider_reference: str = ''
    message: str = ''
    raw: dict = field(default_factory=dict)


@dataclass
class VerifyResult:
    status: str
    amount: Optional[Decimal] = None
    currency: str = ''
    receipt_number: str = ''
    message: str = ''
    raw: dict = field(default_factory=dict)


class PaymentProvider:
    name = 'base'

    def initiate(self, transaction) -> InitiateResult:
        """Send the STK push for a saved PENDING transaction."""
        raise NotImplementedError

    def verify(self, transaction) -> VerifyResult:
        """Ask the gateway for the current state of a transaction."""
        raise NotImplementedError

    def webhook_reference(self, request) -> Optional[str]:
        """Check the webhook is genuine and return the transaction reference it is about.

        Returns None for a forged or irrelevant call. The state itself is always
        re-read with verify(), so a webhook can never mark a gift paid on its own.
        """
        raise NotImplementedError
