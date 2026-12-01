from datetime import timedelta

from django.conf import settings
from django.utils import timezone
from rest_framework.authentication import BaseAuthentication, TokenAuthentication, get_authorization_header
from rest_framework.authtoken.models import Token
from rest_framework.exceptions import AuthenticationFailed

from .supabase import SupabaseTokenError, decode_token, user_for_claims


def token_is_expired(token: Token) -> bool:
    return token.created < timezone.now() - timedelta(hours=settings.TOKEN_TTL_HOURS)


def issue_token(user) -> Token:
    """Return a valid token for the user, replacing an expired one."""
    token, created = Token.objects.get_or_create(user=user)
    if not created and token_is_expired(token):
        token.delete()
        token = Token.objects.create(user=user)
    return token


class ExpiringTokenAuthentication(TokenAuthentication):
    """Member (mobile app) token auth: `Authorization: Token <key>`, expiring after TOKEN_TTL_HOURS."""

    def authenticate_credentials(self, key):
        user, token = super().authenticate_credentials(key)
        if token_is_expired(token):
            token.delete()
            raise AuthenticationFailed('Your session has expired. Please sign in again.')
        return user, token


class SupabaseJWTAuthentication(BaseAuthentication):
    """Staff (web dashboard) auth: `Authorization: Bearer <Supabase access token>`."""
    keyword = b'bearer'

    def authenticate(self, request):
        parts = get_authorization_header(request).split()
        if not parts or parts[0].lower() != self.keyword:
            return None
        if len(parts) != 2:
            raise AuthenticationFailed('Invalid Authorization header.')
        try:
            claims = decode_token(parts[1].decode('ascii'))
        except (SupabaseTokenError, UnicodeDecodeError) as exc:
            raise AuthenticationFailed(str(exc) or 'Invalid session token.')

        user = user_for_claims(claims)
        if user is None:
            raise AuthenticationFailed('This account is not registered with the conference treasury.')
        if not user.is_active:
            raise AuthenticationFailed('This account has been disabled.')
        return user, claims

    def authenticate_header(self, request):
        return 'Bearer realm="api"'
