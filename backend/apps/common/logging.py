"""Log redaction filter preventing secret/note/search leakage (SRS NFR-011, §11.2)."""

from __future__ import annotations

import logging
import re
from typing import Any

REDACTED = "[REDACTED]"

_SENSITIVE_KEYS = frozenset(
    {
        "password",
        "passwd",
        "secret",
        "token",
        "access_token",
        "refresh_token",
        "authorization",
        "note_text",
        "note",
        "search",
        "q",
    }
)

# Redact Authorization Bearer headers, JWTs, and sensitive key=value or key: value pairs
_REDACTION_PATTERNS = [
    re.compile(r"(Authorization\s*:\s*Bearer\s+)[^\s,;'\"]+", re.IGNORECASE),
    re.compile(r"(Bearer\s+)[A-Za-z0-9\-_]+\.[A-Za-z0-9\-_]+\.[A-Za-z0-9\-_]+", re.IGNORECASE),
    re.compile(r"\beyJ[A-Za-z0-9\-_]+\.[A-Za-z0-9\-_]+\.[A-Za-z0-9\-_]+\b"),
    re.compile(
        r"(\b(?:password|passwd|secret|token|access_token|refresh_token|note_text|search)\s*[=:]\s*)"
        r"(?:'[^']*'|\"[^\"]*\"|[^\s,&;]+)",
        re.IGNORECASE,
    ),
]


def redact_text(value: str) -> str:
    """Scrub sensitive fields and credentials from free-form log strings."""
    result = value
    for pattern in _REDACTION_PATTERNS:
        if pattern.groups >= 1:
            result = pattern.sub(rf"\1{REDACTED}", result)
        else:
            result = pattern.sub(REDACTED, result)
    return result


def _redact_args(args: Any) -> Any:
    if isinstance(args, dict):
        return {
            k: (REDACTED if str(k).lower() in _SENSITIVE_KEYS else _redact_value(v))
            for k, v in args.items()
        }
    if isinstance(args, tuple):
        return tuple(_redact_value(v) for v in args)
    return _redact_value(args)


def _redact_value(value: Any) -> Any:
    if isinstance(value, str):
        return redact_text(value)
    return value


class SensitiveDataFilter(logging.Filter):
    """Logging filter that strips passwords, tokens, note text, and search inputs."""

    def filter(self, record: logging.LogRecord) -> bool:
        if isinstance(record.msg, str):
            record.msg = redact_text(record.msg)
        if record.args:
            record.args = _redact_args(record.args)
        return True
