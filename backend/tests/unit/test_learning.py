"""Unit tests for apps.learning coverage calculation, note validation, and privacy rules.

Traces to:
- SRS §6.4 (profile_version tracking & newer version detection)
- SRS FR-043, TC-18 (8 / 13 = 62% coverage calculation)
- SRS FR-044, FR-045, §11.2, §11.3, TC-19, TC-20 (private plain-text notes <=5000 chars, hard-delete on account delete)
"""

from __future__ import annotations

import pytest

from apps.common.constants import ErrorCode
from apps.common.exceptions import DomainError


@pytest.mark.unit
def test_coverage_calculation_matches_tc18_rounding():
    """FR-043, TC-18: 8 of 13 sections reviewed yields 8 / 13 and 62%."""
    from apps.learning.selectors import calculate_coverage

    cov_zero = calculate_coverage(reviewed_count=0, total_sections=13)
    assert cov_zero == {"reviewed": 0, "total": 13, "percent": 0, "coverage_label": "0 / 13"}

    cov_eight = calculate_coverage(reviewed_count=8, total_sections=13)
    assert cov_eight == {"reviewed": 8, "total": 13, "percent": 62, "coverage_label": "8 / 13"}

    cov_full = calculate_coverage(reviewed_count=13, total_sections=13)
    assert cov_full == {"reviewed": 13, "total": 13, "percent": 100, "coverage_label": "13 / 13"}


@pytest.mark.unit
def test_note_text_validator_enforces_5000_char_limit_and_plain_text():
    """FR-045, §11.2, TC-20: Reject >5000 chars (NOTE_TOO_LONG) and HTML tags, allow medical inequalities."""
    from apps.learning.services import validate_plain_note_text

    # Plain text with medical comparison operators must pass
    clean = validate_plain_note_text(
        "Arterial pH < 7.35 or > 7.45; portal vein supplies ~75% flow."
    )
    assert "pH < 7.35" in clean

    # Exactly 5,000 characters is allowed
    exact_5000 = "a" * 5000
    assert len(validate_plain_note_text(exact_5000)) == 5000

    # 5,001 characters MUST fail with NOTE_TOO_LONG (TC-20)
    with pytest.raises(DomainError) as exc_len:
        validate_plain_note_text("a" * 5001)
    assert exc_len.value.code == ErrorCode.NOTE_TOO_LONG
    assert exc_len.value.status_code == 400

    # Untrusted HTML tags MUST be rejected (§11.2)
    with pytest.raises(DomainError) as exc_html:
        validate_plain_note_text("<script>alert('xss')</script> Check portal vein")
    assert exc_html.value.code == ErrorCode.HTML_NOT_ALLOWED
    assert exc_html.value.status_code == 400
