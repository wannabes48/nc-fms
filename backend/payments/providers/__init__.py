from django.conf import settings
from django.core.exceptions import ImproperlyConfigured

from .base import InitiateResult, PaymentProvider, ProviderStatus, VerifyResult
from .paystack import PaystackProvider

PROVIDERS = {
    'paystack': PaystackProvider,
    # 'daraja': DarajaProvider,  # add when the conference Paybill is ready
}


def get_provider(name=None) -> PaymentProvider:
    key = name or settings.PAYMENT_PROVIDER
    try:
        return PROVIDERS[key]()
    except KeyError:
        raise ImproperlyConfigured(f'Unknown PAYMENT_PROVIDER "{key}"')


__all__ = ['get_provider', 'PaymentProvider', 'InitiateResult', 'VerifyResult', 'ProviderStatus']
