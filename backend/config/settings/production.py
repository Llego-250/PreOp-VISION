"""Production settings for PreOp Vision backend (SRS NFR-007, §11.2)."""

import os

from .base import *  # noqa: F401, F403

DEBUG = False

if SECRET_KEY.startswith("insecure-"):  # noqa: F405
    raise RuntimeError("DJANGO_SECRET_KEY must be set via environment variable in production.")

if not os.environ.get("POSTGRES_DB"):
    raise RuntimeError("POSTGRES_DB must be configured for production deployment.")

SECURE_SSL_REDIRECT = True
SECURE_HSTS_SECONDS = 31536000
SECURE_HSTS_INCLUDE_SUBDOMAINS = True
SECURE_HSTS_PRELOAD = True
SECURE_PROXY_SSL_HEADER = ("HTTP_X_FORWARDED_PROTO", "https")
SESSION_COOKIE_SECURE = True
CSRF_COOKIE_SECURE = True
