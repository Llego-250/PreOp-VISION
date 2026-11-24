"""Domain exceptions and unified DRF error response formatting (SRS §8.4)."""

from __future__ import annotations

from typing import Any

from rest_framework import status
from rest_framework.exceptions import (
    AuthenticationFailed,
    NotAuthenticated,
    NotFound,
    PermissionDenied,
    Throttled,
    ValidationError,
)
from rest_framework.response import Response
from rest_framework.views import exception_handler as drf_exception_handler

from apps.common.constants import ErrorCode


class DomainError(Exception):
    """Typed domain exception translated to a stable JSON error envelope."""

    def __init__(
        self,
        code: str,
        message: str,
        status_code: int = status.HTTP_400_BAD_REQUEST,
        details: dict[str, Any] | list[Any] | None = None,
    ) -> None:
        super().__init__(message)
        self.code = code
        self.message = message
        self.status_code = status_code
        self.details = details or {}


def _extract_error_code(exc: Exception, response_status: int) -> str:
    if isinstance(exc, NotAuthenticated):
        return ErrorCode.AUTHENTICATION_REQUIRED
    if isinstance(exc, AuthenticationFailed):
        return ErrorCode.INVALID_CREDENTIALS
    if isinstance(exc, PermissionDenied):
        return ErrorCode.PERMISSION_DENIED
    if isinstance(exc, NotFound):
        return ErrorCode.NOT_FOUND
    if isinstance(exc, Throttled):
        return ErrorCode.RATE_LIMITED
    if isinstance(exc, ValidationError):
        return ErrorCode.VALIDATION_ERROR
    if response_status == status.HTTP_404_NOT_FOUND:
        return ErrorCode.NOT_FOUND
    if response_status == status.HTTP_403_FORBIDDEN:
        return ErrorCode.PERMISSION_DENIED
    if response_status == status.HTTP_401_UNAUTHORIZED:
        return ErrorCode.AUTHENTICATION_REQUIRED
    return ErrorCode.VALIDATION_ERROR


def custom_exception_handler(exc: Exception, context: dict[str, Any]) -> Response | None:
    """Return consistent JSON error payloads with stable error codes."""
    if isinstance(exc, DomainError):
        payload: dict[str, Any] = {
            "error": {
                "code": exc.code,
                "message": exc.message,
                "details": exc.details,
            }
        }
        return Response(payload, status=exc.status_code)

    response = drf_exception_handler(exc, context)
    if response is None:
        return None

    code = _extract_error_code(exc, response.status_code)
    data = response.data

    if isinstance(data, dict) and "detail" in data and len(data) == 1:
        message = str(data["detail"])
        details: Any = {}
    elif isinstance(data, list):
        message = str(data[0]) if data else "Request validation failed."
        details = {"non_field_errors": data}
    elif isinstance(data, dict):
        message = "Request validation failed."
        details = data
    else:
        message = str(data)
        details = {}

    response.data = {
        "error": {
            "code": code,
            "message": message,
            "details": details,
        }
    }
    return response
