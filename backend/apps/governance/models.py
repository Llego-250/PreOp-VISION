"""ContentReview and AuditEvent entities (SRS §11.1, §11.2, 03-data-model.md)."""

from __future__ import annotations

from django.conf import settings
from django.db import models

from apps.common.models import UUIDTimeStampedModel


class ReviewKind(models.TextChoices):
    CLINICAL = "clinical", "Clinical review"
    TECHNICAL = "technical", "Technical QA review"


class ReviewDecision(models.TextChoices):
    APPROVED = "approved", "Approved"
    CHANGES_REQUESTED = "changes_requested", "Changes requested"
    REJECTED = "rejected", "Rejected"


class ContentReview(UUIDTimeStampedModel):
    """Auditable clinical or technical review sign-off record."""

    content_ref = models.CharField(max_length=255, db_index=True)
    entity_type = models.CharField(max_length=64, db_index=True)
    entity_id = models.CharField(max_length=128, db_index=True)
    reviewer = models.ForeignKey(
        settings.AUTH_USER_MODEL,
        on_delete=models.SET_NULL,
        null=True,
        blank=True,
        related_name="content_reviews",
    )
    reviewer_name = models.CharField(max_length=150)
    review_kind = models.CharField(
        max_length=20,
        choices=ReviewKind.choices,
        default=ReviewKind.CLINICAL,
    )
    review_date = models.DateField()
    decision = models.CharField(max_length=32, choices=ReviewDecision.choices)
    notes = models.TextField(blank=True)

    class Meta:
        db_table = "governance_content_review"
        ordering = ["-review_date", "-created_at"]

    def __str__(self) -> str:
        return f"{self.content_ref} ({self.decision})"


class AuditEvent(UUIDTimeStampedModel):
    """Immutable administrative audit trail (SRS §11.1, §11.2, 06-state-machines.md).

    Must never store passwords, tokens, note text, or search queries.
    """

    actor = models.ForeignKey(
        settings.AUTH_USER_MODEL,
        on_delete=models.SET_NULL,
        null=True,
        blank=True,
        related_name="audit_events",
    )
    action = models.CharField(max_length=120, db_index=True)
    entity_type = models.CharField(max_length=64, db_index=True)
    entity_id = models.CharField(max_length=128, db_index=True)
    timestamp = models.DateTimeField(auto_now_add=True, db_index=True)
    change_summary = models.TextField()

    class Meta:
        db_table = "governance_audit_event"
        ordering = ["-timestamp"]

    def __str__(self) -> str:
        return f"{self.action} on {self.entity_type}:{self.entity_id}"
