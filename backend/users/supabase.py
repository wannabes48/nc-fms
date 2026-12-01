"""Supabase Auth integration.

Staff sign in to the web dashboard with Supabase Auth (email + password). The
dashboard sends the Supabase access token to this API as `Authorization: Bearer <jwt>`.
We verify the token here and map it to a Django user; roles and scope (StaffRole)
stay in Django, which is the single source of truth for who may see what.

Verification supports both Supabase signing modes:
  * asymmetric signing keys (ES256/RS256), checked against the project's JWKS;
  * the legacy shared secret (HS256), when SUPABASE_JWT_SECRET is set.

Members on the mobile app keep using phone OTP + DRF tokens; nothing here touches them.
"""
import logging
from dataclasses import dataclass
from functools import lru_cache

import jwt
import requests
from django.conf import settings
from django.contrib.auth import get_user_model
from django.db import transaction

logger = logging.getLogger('users')

ASYMMETRIC_ALGORITHMS = ['ES256', 'RS256']


class SupabaseTokenError(Exception):
    pass


class SupabaseAdminError(Exception):
    pass


def _issuer():
    return f"{settings.SUPABASE_URL.rstrip('/')}/auth/v1"


@lru_cache(maxsize=1)
def _jwks_client(url):
    return jwt.PyJWKClient(url, cache_keys=True, lifespan=600)


def decode_token(token: str) -> dict:
    """Verify a Supabase access token and return its claims."""
    if not settings.SUPABASE_URL:
        raise SupabaseTokenError('Supabase is not configured on the server.')
    try:
        header = jwt.get_unverified_header(token)
    except jwt.PyJWTError as exc:
        raise SupabaseTokenError('Malformed token.') from exc

    alg = header.get('alg')
    options = {'require': ['exp', 'sub', 'aud', 'iss']}
    try:
        if alg == 'HS256':
            if not settings.SUPABASE_JWT_SECRET:
                raise SupabaseTokenError('This token type is not accepted.')
            key, algorithms = settings.SUPABASE_JWT_SECRET, ['HS256']
        elif alg in ASYMMETRIC_ALGORITHMS:
            key = _jwks_client(f'{_issuer()}/.well-known/jwks.json').get_signing_key_from_jwt(token).key
            algorithms = ASYMMETRIC_ALGORITHMS
        else:
            raise SupabaseTokenError('This token type is not accepted.')
        claims = jwt.decode(
            token, key, algorithms=algorithms, audience='authenticated', issuer=_issuer(),
            options=options, leeway=30,
        )
    except jwt.ExpiredSignatureError as exc:
        raise SupabaseTokenError('Your session has expired. Please sign in again.') from exc
    except jwt.PyJWKClientError as exc:
        logger.warning('Could not load Supabase signing keys: %s', exc)
        raise SupabaseTokenError('Could not verify the session. Try again shortly.') from exc
    except jwt.PyJWTError as exc:
        raise SupabaseTokenError('Invalid session token.') from exc

    if claims.get('role') != 'authenticated':
        raise SupabaseTokenError('Invalid session token.')
    return claims


def user_for_claims(claims: dict):
    """The Django user behind a verified Supabase token, or None.

    Users are matched by their stored Supabase id. A staff account that has not
    signed in through Supabase before is linked once, by email. Public sign-ups
    must be disabled in Supabase (see README) so only accounts the conference
    created can ever be linked.
    """
    User = get_user_model()
    uid = claims['sub']
    user = User.objects.filter(supabase_uid=uid).first()
    if user:
        return user

    email = (claims.get('email') or '').strip()
    if not email:
        return None
    with transaction.atomic():
        user = (
            User.objects.select_for_update()
            .filter(email__iexact=email, supabase_uid__isnull=True, is_staff=True)
            .first()
        )
        if user:
            user.supabase_uid = uid
            user.save(update_fields=['supabase_uid'])
            logger.info('Linked staff user %s to Supabase account', user.pk)
    return user


# ---------- Admin API (server-side only; needs the service role / secret key) ----------

@dataclass
class AuthAccount:
    status: str  # 'created' | 'exists' | 'not_configured'
    uid: str = ''


def _admin_headers():
    key = settings.SUPABASE_SERVICE_ROLE_KEY
    return {'apikey': key, 'Authorization': f'Bearer {key}', 'Content-Type': 'application/json'}


def admin_configured():
    return bool(settings.SUPABASE_URL and settings.SUPABASE_SERVICE_ROLE_KEY)


def create_auth_user(email: str, password: str, full_name: str = '') -> AuthAccount:
    """Create a confirmed Supabase Auth account for a new staff member."""
    if not admin_configured():
        return AuthAccount('not_configured')
    try:
        response = requests.post(
            f'{_issuer()}/admin/users',
            json={'email': email, 'password': password, 'email_confirm': True,
                  'user_metadata': {'full_name': full_name}},
            headers=_admin_headers(),
            timeout=settings.PAYMENT_HTTP_TIMEOUT,
        )
    except requests.RequestException as exc:
        raise SupabaseAdminError('Could not reach Supabase to create the sign-in account.') from exc

    if response.status_code in (200, 201):
        return AuthAccount('created', response.json().get('id', ''))
    try:
        body = response.json()
    except ValueError:
        body = {}
    code = str(body.get('error_code') or body.get('code') or '')
    message = body.get('msg') or body.get('message') or body.get('error_description') or 'unknown error'
    if response.status_code == 422 and ('exists' in code or 'already' in message.lower()):
        # Already has a Supabase account; it is linked by email on first sign-in.
        return AuthAccount('exists')
    raise SupabaseAdminError(f'Supabase refused to create the sign-in account: {message}')


def set_auth_user_banned(uid: str, banned: bool):
    """Block or unblock sign-in for a deactivated staff member. Best effort."""
    if not uid or not admin_configured():
        return
    try:
        requests.put(
            f'{_issuer()}/admin/users/{uid}',
            json={'ban_duration': '876000h' if banned else 'none'},
            headers=_admin_headers(),
            timeout=settings.PAYMENT_HTTP_TIMEOUT,
        )
    except requests.RequestException as exc:
        logger.warning('Could not update Supabase ban for %s: %s', uid, exc)
