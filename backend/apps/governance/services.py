"""Lifecycle state-machine enforcement, review recording, and audit trail services."""
from __future__ import annotations

from datetime import date

from django.db import transaction
from rest_framework import status

from apps.accounts.models import User
from apps.common.constants import ContentState, ErrorCode
from apps.common.exceptions import DomainError
from apps.governance.models import AuditEvent, ContentReview

# 06-state-machines.md 6a: Canonical allowed lifecycle transitions
ALLOWED_CONTENT_TRANSITIONS: dict[str, frozenset[str]] = {
    ContentState.DRAFT: frozenset({ContentState.IN_REVIEW}),
    ContentState.IN_REVIEW: frozenset({ContentState.DRAFT, ContentState.APPROVED}),
    ContentState.APPROVED: frozenset({ContentState.PUBLISHED}),
    ContentState.PUBLISHED: frozenset({ContentState.RETIRED}),
    ContentState.RETIRED: frozenset(),
}


def validate_state_transition(current_state: str, target_state: str) -> None:
    """Validate content lifecycle transition per 06-state-machines.md 6a."""
    allowed = ALLOWED_CONTENT_TRANSITIONS.get(current_state, frozenset())
    if target_state not in allowed:
        raise DomainError(
            code=ErrorCode.INVALID_STATE_TRANSITION,
            message=(
                f"Cannot transition content from '{current_state}' to '{target_state}'."
            ),
            status_code=status.HTTP_409_CONFLICT,
            details={
                "current_state": current_state,
                "target_state": target_state,
                "allowed_targets": sorted(allowed),
            },
        )


def ensure_mutable_draft(current_state: str, entity_label: str = "content") -> None:
    """Prevent in-place mutation of published or retired content (AGENTS.md, 03-data-model.md)."""
    if current_state in {ContentState.PUBLISHED, ContentState.RETIRED}:
        raise DomainError(
            code=ErrorCode.IMMUTABLE_PUBLISHED_CONTENT,
            message=(
                f"Published or retired {entity_label} cannot be mutated in place; "
                "create a new draft version instead."
            ),
            status_code=status.HTTP_409_CONFLICT,
            details={"current_state": current_state},
        )


def record_audit_event(
    *,
    actor: User | None,
    action: str,
    entity_type: str,
    entity_id: str,
    change_summary: str,
) -> AuditEvent:
    """Write an administrative AuditEvent."""
    return AuditEvent.objects.create(
        actor=actor,
        action=action,
        entity_type=entity_type,
        entity_id=str(entity_id),
        change_summary=change_summary,
    )


@transaction.atomic
def record_content_review(
    *,
    content_ref: str,
    entity_type: str,
    entity_id: str,
    reviewer: User | None,
    reviewer_name: str,
    review_kind: str,
    review_date: date,
    decision: str,
    notes: str = "",
) -> ContentReview:
    """Persist a ContentReview decision and log the corresponding AuditEvent."""
    review = ContentReview.objects.create(
        content_ref=content_ref,
        entity_type=entity_type,
        entity_id=str(entity_id),
        reviewer=reviewer,
        reviewer_name=reviewer_name,
        review_kind=review_kind,
        review_date=review_date,
        decision=decision,
        notes=notes,
    )
    record_audit_event(
        actor=reviewer,
        action="content_review.recorded",
        entity_type=entity_type,
        entity_id=str(entity_id),
        change_summary=(
            f"Recorded {review_kind} review ({decision}) by {reviewer_name} "
            f"for {content_ref}"
        ),
    )
    return review
