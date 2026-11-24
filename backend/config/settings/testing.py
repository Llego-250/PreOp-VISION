"""Testing settings for PreOp Vision backend.

Uses PostgreSQL when POSTGRES_DB is set (e.g. CI / local PostgreSQL test server),
otherwise falls back to fast in-memory SQLite for unit/integration TDD speed.
"""

import os

from .base import *  # noqa: F401, F403

DEBUG = False
SECRET_KEY = "test-only-secret-key-never-used-in-production"
ALLOWED_HOSTS = ["localhost", "127.0.0.1", "testserver"]

if not os.environ.get("POSTGRES_DB"):
    DATABASES = {
        "default": {
            "ENGINE": "django.db.backends.sqlite3",
            "NAME": ":memory:",
        }
    }

# Fast password hashing during test execution while preserving validators
PASSWORD_HASHERS = [
    "django.contrib.auth.hashers.MD5PasswordHasher",
]

SESSION_COOKIE_SECURE = False
CSRF_COOKIE_SECURE = False

# Relax throttling in automated tests unless a specific test overrides rates
REST_FRAMEWORK["DEFAULT_THROTTLE_RATES"] = {  # noqa: F405
    "auth": "1000/minute",
    "writes": "1000/minute",
}

MIDDLEWARE = [m for m in MIDDLEWARE if "whitenoise" not in m.lower()]  # noqa: F405
