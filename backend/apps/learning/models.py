"""Per-user study progress, bookmarks, private plain-text notes, activity, and study time.

STRICT SCOPE COMPLIANCE (NFR-008, §2.2):
- No patient fields, no file/image attachments, no clinical diagnosis fields.
- All user-owned tables use CASCADE so private data is ALWAYS hard-deleted on account delete (§11.3).
"""

from __future__ import annotations

from django.conf import settings
from django.db import models
from django.utils import timezone

from apps.anatomy.models import AnatomyStructure
from apps.common.models import UUIDTimeStampedModel
from apps.study.models import OrganStudyProfile


class StudyProgress(UUIDTimeStampedModel):
    """Tracks a user's reviewed sections for a specific OrganStudyProfile version (§6.4, FR-043)."""

    user = models.ForeignKey(
        settings.AUTH_USER_MODEL,
        on_delete=models.CASCADE,
        related_name="study_progress",
    )
    profile = models.ForeignKey(
        OrganStudyProfile,
        on_delete=models.CASCADE,
        related_name="user_progress",
    )
    profile_version = models.PositiveIntegerField()
    reviewed_section_ids = models.JSONField(default=list, blank=True)
    last_opened = models.DateTimeField(default=timezone.now, db_index=True)

    class Meta:
        db_table = "learning_study_progress"
        ordering = ["-last_opened"]
        constraints = [
            models.UniqueConstraint(
                fields=["user", "profile"],
                name="uniq_user_profile_progress",
            ),
        ]

    def __str__(self) -> str:
        return f"{self.user_id} -> {self.profile_id} (v{self.profile_version})"


class Bookmark(UUIDTimeStampedModel):
    """Private user bookmark attached to an anatomical structure (FR-044)."""

    user = models.ForeignKey(
        settings.AUTH_USER_MODEL,
        on_delete=models.CASCADE,
        related_name="bookmarks",
    )
    structure = models.ForeignKey(
        AnatomyStructure,
        on_delete=models.CASCADE,
        related_name="bookmarks",
    )

    class Meta:
        db_table = "learning_bookmark"
        ordering = ["-created_at"]
        constraints = [
            models.UniqueConstraint(
                fields=["user", "structure"],
                name="uniq_user_structure_bookmark",
            ),
        ]

    def __str__(self) -> str:
        return f"Bookmark({self.user_id}, {self.structure_id})"


class StudyNote(UUIDTimeStampedModel):
    """Private plain-text revision note (<= 5,000 chars, never rendered as HTML, FR-044/045)."""

    user = models.ForeignKey(
        settings.AUTH_USER_MODEL,
        on_delete=models.CASCADE,
        related_name="study_notes",
    )
    structure = models.ForeignKey(
        AnatomyStructure,
        on_delete=models.CASCADE,
        related_name="study_notes",
    )
    note_text = models.TextField(max_length=5000)

    class Meta:
        db_table = "learning_study_note"
        ordering = ["-updated_at"]

    def __str__(self) -> str:
        # Never expose note_text in __str__ / logs (NFR-011, §11.2)
        return f"StudyNote(id={self.id}, structure={self.structure_id})"


class ActivityKind(models.TextChoices):
    STUDIED = "studied", "Studied"
    TOUR = "tour", "Guided tour"
    VIEWED = "viewed", "Viewed"
    SEARCHED = "searched", "Searched"
    COMPLETED_PROFILE = "completed_profile", "Completed profile"


class ActivityTargetType(models.TextChoices):
    STRUCTURE = "structure", "Structure"
    PROFILE_SECTION = "profile_section", "Profile section"
    TOUR = "tour", "Guided tour"
    SEARCH = "search", "Search"


class UserActivity(UUIDTimeStampedModel):
    """Private user study activity feed powering Bookmarks & History."""

    user = models.ForeignKey(
        settings.AUTH_USER_MODEL,
        on_delete=models.CASCADE,
        related_name="activities",
    )
    kind = models.CharField(max_length=32, choices=ActivityKind.choices)
    title = models.CharField(max_length=200)
    detail = models.CharField(max_length=255)
    occurred_at = models.DateTimeField(default=timezone.now, db_index=True)
    target_type = models.CharField(max_length=32, choices=ActivityTargetType.choices)
    target_id = models.CharField(max_length=128)
    target_section_id = models.CharField(max_length=128, null=True, blank=True)

    class Meta:
        db_table = "learning_user_activity"
        ordering = ["-occurred_at"]

    def __str__(self) -> str:
        return f"UserActivity({self.kind}, {self.target_type}:{self.target_id})"


class StudyTimeEntry(UUIDTimeStampedModel):
    """Daily non-clinical study duration aggregate backing Dashboard weekly chart."""

    user = models.ForeignKey(
        settings.AUTH_USER_MODEL,
        on_delete=models.CASCADE,
        related_name="study_time_entries",
    )
    date = models.DateField(db_index=True)
    minutes = models.PositiveIntegerField(default=0)
    organ_count = models.PositiveIntegerField(default=0)

    class Meta:
        db_table = "learning_study_time_entry"
        ordering = ["date"]
        constraints = [
            models.UniqueConstraint(
                fields=["user", "date"],
                name="uniq_user_study_time_date",
            ),
        ]

    def __str__(self) -> str:
        return f"StudyTime({self.user_id}, {self.date}, {self.minutes}m)"
