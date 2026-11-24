"""Unit and API tests for apps.common infrastructure.

Traces to:
- SRS §8.4 (stable error codes, pagination with max_page_size)
- SRS FR-012 (missing content fallback text)
- SRS FR-045 (PII warning text)
- SRS AC-13 (educational-use notice)
- SRS NFR-011 / §11.2 (never log passwords, tokens, note_text, or search input)
"""

from __future__ import annotations

import logging

import pytest
from rest_framework.exceptions import ValidationError
from rest_framework.test import APIClient, APIRequestFactory


@pytest.mark.unit
def test_common_constants_match_srs_normative_strings():
    from apps.common.constants import (
        EDUCATIONAL_USE_NOTICE,
        MISSING_CONTENT_FALLBACK,
        PII_NOTE_WARNING,
        ErrorCode,
    )

    assert MISSING_CONTENT_FALLBACK == "Not provided in this content set"
    assert "Generic reference anatomy" in EDUCATIONAL_USE_NOTICE
    assert "patient-specific" in EDUCATIONAL_USE_NOTICE.lower()
    assert "patient-identifiable" in PII_NOTE_WARNING.lower()
    assert ErrorCode.NOTE_TOO_LONG == "NOTE_TOO_LONG"
    assert ErrorCode.PROFILE_NOT_PUBLISHED == "PROFILE_NOT_PUBLISHED"
    assert ErrorCode.MODEL_VERSION_MISMATCH == "MODEL_VERSION_MISMATCH"
    assert ErrorCode.ACCOUNT_LOCKED == "ACCOUNT_LOCKED"
    assert ErrorCode.IMMUTABLE_PUBLISHED_CONTENT == "IMMUTABLE_PUBLISHED_CONTENT"


@pytest.mark.unit
def test_domain_exception_returns_stable_error_envelope():
    from apps.common.constants import ErrorCode
    from apps.common.exceptions import DomainError, custom_exception_handler

    exc = DomainError(
        code=ErrorCode.NOTE_TOO_LONG,
        message="Study notes cannot exceed 5,000 characters.",
        status_code=400,
        details={"max_length": 5000},
    )
    response = custom_exception_handler(exc, context={})

    assert response is not None
    assert response.status_code == 400
    assert response.data == {
        "error": {
            "code": "NOTE_TOO_LONG",
            "message": "Study notes cannot exceed 5,000 characters.",
            "details": {"max_length": 5000},
        }
    }


@pytest.mark.unit
def test_drf_validation_error_is_wrapped_in_stable_envelope():
    from apps.common.exceptions import custom_exception_handler

    exc = ValidationError({"email": ["Enter a valid email address."]})
    response = custom_exception_handler(exc, context={})

    assert response is not None
    assert response.status_code == 400
    assert response.data["error"]["code"] == "VALIDATION_ERROR"
    assert "email" in response.data["error"]["details"]


@pytest.mark.unit
def test_pagination_enforces_default_and_maximum_page_size():
    from apps.common.pagination import StandardPageNumberPagination

    paginator = StandardPageNumberPagination()
    factory = APIRequestFactory()

    assert paginator.page_size == 20
    assert paginator.max_page_size == 100

    # Requesting 500 items must be capped to max_page_size (100)
    req = factory.get("/api/v1/anatomy/structures?page_size=500")
    from rest_framework.request import Request

    drf_req = Request(req)
    assert paginator.get_page_size(drf_req) == 100


@pytest.mark.unit
def test_sensitive_data_log_filter_redacts_secrets_notes_and_search_input():
    """SRS NFR-011 & §11.2: Never log passwords, tokens, note text, or search input."""
    from apps.common.logging import SensitiveDataFilter

    log_filter = SensitiveDataFilter()

    record = logging.LogRecord(
        name="preop.test",
        level=logging.INFO,
        pathname=__file__,
        lineno=1,
        msg=(
            "Request failed password=SuperSecret123 token=eyJhbGciOiJIUzI1NiJ9.abc.def "
            "note_text='Patient John Doe' search=portal+vein Authorization: Bearer my-secret-jwt"
        ),
        args=(),
        exc_info=None,
    )

    assert log_filter.filter(record) is True
    rendered = record.getMessage()
    assert "SuperSecret123" not in rendered
    assert "eyJhbGciOiJIUzI1NiJ9" not in rendered
    assert "Patient John Doe" not in rendered
    assert "portal+vein" not in rendered
    assert "my-secret-jwt" not in rendered
    assert "[REDACTED]" in rendered


@pytest.mark.unit
def test_sensitive_data_log_filter_redacts_args_mapping():
    from apps.common.logging import SensitiveDataFilter

    log_filter = SensitiveDataFilter()
    record = logging.LogRecord(
        name="preop.test",
        level=logging.INFO,
        pathname=__file__,
        lineno=1,
        msg="payload=%(password)s note=%(note_text)s safe=%(action)s",
        args={"password": "MyPassword1234", "note_text": "Private study note", "action": "save"},
        exc_info=None,
    )
    assert log_filter.filter(record) is True
    rendered = record.getMessage()
    assert "MyPassword1234" not in rendered
    assert "Private study note" not in rendered
    assert "save" in rendered


@pytest.mark.integration
def test_health_and_workspace_meta_endpoints(db):
    client = APIClient()

    health_resp = client.get("/health/")
    assert health_resp.status_code == 200
    assert health_resp.json()["status"] == "ok"

    meta_resp = client.get("/api/v1/meta/")
    assert meta_resp.status_code == 200
    data = meta_resp.json()
    assert "Generic reference anatomy" in data["educational_use_notice"]
    assert data["missing_content_fallback"] == "Not provided in this content set"
    assert "patient-identifiable" in data["pii_note_warning"].lower()
    assert data["guest_access_enabled"] is False
    assert data["max_note_length"] == 5000
