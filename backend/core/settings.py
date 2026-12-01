import os
import sys
from pathlib import Path

import dj_database_url
from django.core.exceptions import ImproperlyConfigured
from django.utils.translation import gettext_lazy as _
from dotenv import load_dotenv

load_dotenv()

BASE_DIR = Path(__file__).resolve().parent.parent

TESTING = len(sys.argv) > 1 and sys.argv[1] == 'test'

DEBUG = os.environ.get('DEBUG', 'False') == 'True'

# A real secret key is mandatory outside local development.
SECRET_KEY = os.environ.get('SECRET_KEY')
if not SECRET_KEY:
    if DEBUG or TESTING:
        SECRET_KEY = 'insecure-local-development-key'
    else:
        raise ImproperlyConfigured('SECRET_KEY must be set when DEBUG is not True.')

ALLOWED_HOSTS = [h.strip() for h in os.environ.get('ALLOWED_HOSTS', 'localhost,127.0.0.1').split(',') if h.strip()]


# Application definition

INSTALLED_APPS = [
    'django.contrib.admin',
    'django.contrib.auth',
    'django.contrib.contenttypes',
    'django.contrib.sessions',
    'django.contrib.messages',
    'django.contrib.staticfiles',
    'corsheaders',
    'rest_framework',
    'rest_framework.authtoken',
    'users',
    'congregations',
    'finance',
    'payments',
]

REST_FRAMEWORK = {
    'DEFAULT_AUTHENTICATION_CLASSES': [
        # Staff on the web dashboard: "Authorization: Bearer <Supabase access token>"
        'users.authentication.SupabaseJWTAuthentication',
        # Members on the mobile app: "Authorization: Token <key>"
        'users.authentication.ExpiringTokenAuthentication',
        'rest_framework.authentication.SessionAuthentication',
    ],
    'DEFAULT_PERMISSION_CLASSES': [
        'rest_framework.permissions.IsAuthenticated',
    ],
    'DEFAULT_PAGINATION_CLASS': 'rest_framework.pagination.PageNumberPagination',
    'PAGE_SIZE': 20,
    'DEFAULT_THROTTLE_RATES': {
        'otp_request': os.environ.get('OTP_REQUEST_RATE', '5/min'),
        'otp_verify': os.environ.get('OTP_VERIFY_RATE', '10/min'),
    },
}

# API tokens stop working after this many hours; signing in again issues a new one.
TOKEN_TTL_HOURS = int(os.environ.get('TOKEN_TTL_HOURS', str(24 * 30)))

AUTH_USER_MODEL = 'users.CustomUser'

MIDDLEWARE = [
    'django.middleware.security.SecurityMiddleware',
    'whitenoise.middleware.WhiteNoiseMiddleware',
    'django.contrib.sessions.middleware.SessionMiddleware',
    'corsheaders.middleware.CorsMiddleware',
    'django.middleware.locale.LocaleMiddleware',
    'django.middleware.common.CommonMiddleware',
    'django.middleware.csrf.CsrfViewMiddleware',
    'django.contrib.auth.middleware.AuthenticationMiddleware',
    'django.contrib.messages.middleware.MessageMiddleware',
    'django.middleware.clickjacking.XFrameOptionsMiddleware',
]

ROOT_URLCONF = 'core.urls'

TEMPLATES = [
    {
        'BACKEND': 'django.template.backends.django.DjangoTemplates',
        'DIRS': [BASE_DIR / 'templates'],
        'APP_DIRS': True,
        'OPTIONS': {
            'context_processors': [
                'django.template.context_processors.request',
                'django.contrib.auth.context_processors.auth',
                'django.contrib.messages.context_processors.messages',
            ],
        },
    },
]

WSGI_APPLICATION = 'core.wsgi.application'


# Database
# Tests always run on a throwaway SQLite database, never on the shared Postgres.

if TESTING:
    DATABASES = {'default': {'ENGINE': 'django.db.backends.sqlite3', 'NAME': ':memory:'}}
else:
    # Persistent connections default OFF. Supabase's pooler caps clients (15 in session
    # mode), and `runserver` starts a thread per request, so with CONN_MAX_AGE > 0 every
    # thread strands an open connection until the pool is exhausted (EMAXCONNSESSION).
    # Set DB_CONN_MAX_AGE (seconds) only under a server with a fixed worker pool.
    DATABASES = {
        'default': dj_database_url.config(
            default='sqlite:///' + str(BASE_DIR / 'db.sqlite3'),
            conn_max_age=int(os.getenv('DB_CONN_MAX_AGE', '0')),
            conn_health_checks=True,
        )
    }
    # Supabase transaction-mode pooler (port 6543) can't hold server-side cursors.
    if DATABASES['default'].get('PORT') in (6543, '6543'):
        DATABASES['default']['DISABLE_SERVER_SIDE_CURSORS'] = True

DEFAULT_AUTO_FIELD = 'django.db.models.BigAutoField'

# Only the listed web origins may call the API from a browser.
# Native mobile apps are not affected by CORS.
CORS_ALLOWED_ORIGINS = [
    origin.strip()
    for origin in os.environ.get('CORS_ALLOWED_ORIGINS', 'http://localhost:3000').split(',')
    if origin.strip()
]

AUTH_PASSWORD_VALIDATORS = [
    {'NAME': 'django.contrib.auth.password_validation.UserAttributeSimilarityValidator'},
    {'NAME': 'django.contrib.auth.password_validation.MinimumLengthValidator'},
    {'NAME': 'django.contrib.auth.password_validation.CommonPasswordValidator'},
    {'NAME': 'django.contrib.auth.password_validation.NumericPasswordValidator'},
]


# Internationalization

LANGUAGE_CODE = 'en-us'
TIME_ZONE = 'Africa/Nairobi'
USE_I18N = True
USE_TZ = True

LANGUAGES = [
    ('en', _('English')),
    ('sw', _('Swahili')),
]

LOCALE_PATHS = [BASE_DIR / 'locale']


# Static files

STATIC_URL = 'static/'
STATIC_ROOT = os.path.join(BASE_DIR, 'staticfiles')
STATICFILES_DIRS = [BASE_DIR / 'static']

# Logo printed on receipts and statements (shipped with the backend).
RECEIPT_LOGO_PATH = BASE_DIR / 'static' / 'img' / 'logo.png'

CONFERENCE_NAME = os.environ.get('CONFERENCE_NAME', 'Nyamira Conference')
CONFERENCE_ADDRESS = os.environ.get('CONFERENCE_ADDRESS', 'P.O. Box 285, Nyamira')


# Staff sign-in (web dashboard) uses Supabase Auth.
SUPABASE_URL = os.environ.get('SUPABASE_URL', '').rstrip('/')
# Only needed if the project still signs tokens with the legacy shared secret (HS256).
SUPABASE_JWT_SECRET = os.environ.get('SUPABASE_JWT_SECRET', '')
# Service role / secret key: lets the API create sign-in accounts for new staff. Never expose it.
SUPABASE_SERVICE_ROLE_KEY = os.environ.get('SUPABASE_SERVICE_ROLE_KEY', '')

# Member sign-in (mobile app)
# Until an SMS provider is connected every code is this fixed value.
OTP_TEST_CODE = os.environ.get('OTP_TEST_CODE', '1234')


# Payments

PAYMENT_PROVIDER = os.environ.get('PAYMENT_PROVIDER', 'paystack')
PAYSTACK_SECRET_KEY = os.environ.get('PAYSTACK_SECRET_KEY', '')
PAYSTACK_BASE_URL = os.environ.get('PAYSTACK_BASE_URL', 'https://api.paystack.co')
PAYMENT_HTTP_TIMEOUT = int(os.environ.get('PAYMENT_HTTP_TIMEOUT', '20'))

GIFT_MIN_AMOUNT = int(os.environ.get('GIFT_MIN_AMOUNT', '10'))
GIFT_MAX_AMOUNT = int(os.environ.get('GIFT_MAX_AMOUNT', '250000'))

# While the app polls, a gift still pending after this many seconds is checked
# directly with the gateway (at most once per PAYMENT_RECHECK_INTERVAL seconds).
PAYMENT_VERIFY_AFTER_SECONDS = int(os.environ.get('PAYMENT_VERIFY_AFTER_SECONDS', '30'))
PAYMENT_RECHECK_INTERVAL = int(os.environ.get('PAYMENT_RECHECK_INTERVAL', '10'))
# A gift the gateway still has no answer for after this long is marked failed.
PAYMENT_EXPIRE_MINUTES = int(os.environ.get('PAYMENT_EXPIRE_MINUTES', '30'))


# Production hardening

if not DEBUG and not TESTING:
    SECURE_PROXY_SSL_HEADER = ('HTTP_X_FORWARDED_PROTO', 'https')
    SESSION_COOKIE_SECURE = True
    CSRF_COOKIE_SECURE = True
    CSRF_TRUSTED_ORIGINS = CORS_ALLOWED_ORIGINS

LOGGING = {
    'version': 1,
    'disable_existing_loggers': False,
    'handlers': {'console': {'class': 'logging.StreamHandler'}},
    'loggers': {
        'payments': {'handlers': ['console'], 'level': 'INFO'},
        'users': {'handlers': ['console'], 'level': 'INFO'},
    },
}
