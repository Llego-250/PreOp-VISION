"""Unit tests for apps.governance lifecycle state machine, reviews, and audit events.

Traces to:
- 06-state-machines.md (6a Content lifecycle: Draft -> InReview -> Approved -> Published -> Retired)
- SRS §6.4, §11.1, §11.2, AC-11
"""

from __future__ import annotations

import pytest

from apps.common.constants import ContentState, ErrorCode
from apps.common.exceptions import DomainError


@pytest.mark.unit
def test_content_lifecycle_allows_only_valid_transitions():
    from apps.governance.services import validate_state_transition

    # Valid transitions per 06-state-machines.md 6a
    validate_state_transition(ContentState.DRAFT, ContentState.IN_REVIEW)
    validate_state_transition(ContentState.IN_REVIEW, ContentState.DRAFT)
    validate_state_transition(ContentState.IN_REVIEW, ContentState.APPROVED)
    validate_state_transition(ContentState.APPROVED, ContentState.PUBLISHED)
    validate_state_transition(ContentState.PUBLISHED, ContentState.RETIRED)

    # Disallowed transitions
    invalid_pairs = [
        (ContentState.DRAFT, ContentState.PUBLISHED),
        (ContentState.DRAFT, ContentState.APPROVED),
        (ContentState.IN_REVIEW, ContentState.PUBLISHED),
        (ContentState.PUBLISHED, ContentState.DRAFT),
        (ContentState.PUBLISHED, ContentState.IN_REVIEW),
        (ContentState.RETIRED, ContentState.DRAFT),
        (ContentState.RETIRED, ContentState.PUBLISHED),
    ]
    for current, target in invalid_pairs:
        with pytest.raises(DomainError) as exc_info:
            validate_state_transition(current, target)
        assert exc_info.value.code == ErrorCode.INVALID_STATE_TRANSITION
        assert exc_info.value.status_code == 409


@pytest.mark.unit
@pytest.mark.django_db
def test_record_audit_event_and_content_review(content_admin_user):
    from datetime import date

    from apps.governance.models import AuditEvent, ContentReview, ReviewDecision, ReviewKind
    from apps.governance.services import record_audit_event, record_content_review

    event = record_audit_event(
        actor=content_admin_user,
        action="study_profile.published",
        entity_type="organ_study_profile",
        entity_id="liver-v1",
        change_summary="Published Liver OrganStudyProfile v1",
    )
    assert AuditEvent.objects.filter(id=event.id).exists()
    assert event.actor == content_admin_user
    assert event.action == "study_profile.published"

    review = record_content_review(
        content_ref="organ_study_profile:liver-v1",
        entity_type="organ_study_profile",
        entity_id="liver-v1",
        reviewer=content_admin_user,
        reviewer_name="Dr. Clinical Reviewer",
        review_kind=ReviewKind.CLINICAL,
        review_date=date(2026, 11, 12),
        decision=ReviewDecision.APPROVED,
        notes="Terminology and relations verified against anatomical standards.",
    )
    assert ContentReview.objects.filter(id=review.id).exists()
    assert AuditEvent.objects.filter(action="content_review.recorded").count() == 1
