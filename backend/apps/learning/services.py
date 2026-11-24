"""Domain write services for user-scoped progress, bookmarks, and private plain-text notes."""

from __future__ import annotations

import re

from django.conf import settings
from django.db import transaction
from django.utils import timezone
from rest_framework import status

from apps.accounts.models import User
from apps.anatomy.models import AnatomyStructure
from apps.common.constants import PII_NOTE_WARNING, ContentState, ErrorCode
from apps.common.exceptions import DomainError
from apps.learning.models import (
    ActivityKind,
    ActivityTargetType,
    Bookmark,
    StudyNote,
    StudyProgress,
    UserActivity,
)
from apps.study.constants import SECTION_LABELS, TOTAL_STANDARD_SECTIONS
from apps.study.models import OrganStudyProfile

# Matches HTML/XML opening or closing tags like <script>, <b>, <img src=x>, </div>
# while intentionally allowing medical comparison expressions like "pH < 7.35"
_HTML_TAG_PATTERN = re.compile(r"</?[a-zA-Z][a-zA-Z0-9:-]*(?:\s[^<>]*)?/?>")


def validate_plain_note_text(raw_text: str) -> str:
    """Enforce FR-045 & §11.2: plain text only, no HTML tags, max 5,000 characters."""
    if raw_text is None:
        raise DomainError(
            code=ErrorCode.VALIDATION_ERROR,
            message="note_text is required.",
            status_code=status.HTTP_400_BAD_REQUEST,
        )
    cleaned = raw_text.replace("\x00", "")
    max_len = int(getattr(settings, "PREOP_MAX_NOTE_LENGTH", 5000))

    if len(cleaned) > max_len:
        raise DomainError(
            code=ErrorCode.NOTE_TOO_LONG,
            message=f"Study notes cannot exceed {max_len:,} characters (FR-045).",
            status_code=status.HTTP_400_BAD_REQUEST,
            details={
                "max_length": max_len,
                "actual_length": len(cleaned),
                "pii_warning": PII_NOTE_WARNING,
            },
        )
    if not cleaned.strip():
        raise DomainError(
            code=ErrorCode.VALIDATION_ERROR,
            message="Study note text cannot be empty.",
            status_code=status.HTTP_400_BAD_REQUEST,
        )
    if _HTML_TAG_PATTERN.search(cleaned):
        raise DomainError(
            code=ErrorCode.HTML_NOT_ALLOWED,
            message="Study notes must be plain text only; HTML markup is not allowed (§11.2).",
            status_code=status.HTTP_400_BAD_REQUEST,
            details={"pii_warning": PII_NOTE_WARNING},
        )
    return cleaned


@transaction.atomic
def upsert_study_progress(
    *,
    user: User,
    profile_id: str,
    reviewed_section_ids: list[str],
    profile_version: int | None = None,
) -> StudyProgress:
    """Record reviewed sections for request.user (07-sequences.md 7b, FR-043, TC-18).

    Validates:
    1. Profile exists and is published.
    2. Supplied profile_version matches the profile's immutable version.
    3. Every reviewed section ID belongs to this profile.
    """
    try:
        profile = OrganStudyProfile.objects.select_related("structure", "structure__system").get(
            pk=profile_id
        )
    except OrganStudyProfile.DoesNotExist as exc:
        raise DomainError(
            code=ErrorCode.NOT_FOUND,
            message="Organ study profile not found.",
            status_code=status.HTTP_404_NOT_FOUND,
        ) from exc

    if profile.state != ContentState.PUBLISHED:
        raise DomainError(
            code=ErrorCode.PROFILE_NOT_PUBLISHED,
            message="Study progress can only be recorded against a published study profile.",
            status_code=status.HTTP_400_BAD_REQUEST,
        )

    if profile_version is not None and profile_version != profile.version:
        raise DomainError(
            code=ErrorCode.PROFILE_VERSION_MISMATCH,
            message=(
                f"Supplied profile_version ({profile_version}) does not match "
                f"profile version ({profile.version})."
            ),
            status_code=status.HTTP_400_BAD_REQUEST,
        )

    valid_section_ids = {str(sid) for sid in profile.sections.values_list("id", flat=True)}
    unique_requested = list(dict.fromkeys(str(sid) for sid in reviewed_section_ids))
    invalid = [sid for sid in unique_requested if sid not in valid_section_ids]
    if invalid:
        raise DomainError(
            code=ErrorCode.INVALID_SECTION_ID,
            message="One or more section IDs do not belong to this study profile.",
            status_code=status.HTTP_400_BAD_REQUEST,
            details={"invalid_section_ids": invalid},
        )

    existing_progress = StudyProgress.objects.filter(user=user, profile=profile).first()
    previous_ids = set(existing_progress.reviewed_section_ids or []) if existing_progress else set()

    progress, _ = StudyProgress.objects.update_or_create(
        user=user,
        profile=profile,
        defaults={
            "profile_version": profile.version,
            "reviewed_section_ids": unique_requested,
            "last_opened": timezone.now(),
        },
    )

    newly_reviewed = [sid for sid in unique_requested if sid not in previous_ids]
    if newly_reviewed:
        first_added = profile.sections.filter(id=newly_reviewed[0]).first()
        if first_added is not None:
            completed = len(unique_requested) >= TOTAL_STANDARD_SECTIONS
            UserActivity.objects.create(
                user=user,
                kind=ActivityKind.COMPLETED_PROFILE if completed else ActivityKind.STUDIED,
                title=f"{profile.structure.name} · {SECTION_LABELS.get(first_added.section_type, first_added.section_type)}",
                detail="Studied · Completed profile" if completed else "Studied · Marked reviewed",
                target_type=ActivityTargetType.PROFILE_SECTION,
                target_id=str(profile.id),
                target_section_id=str(first_added.id),
            )
    return progress


@transaction.atomic
def create_bookmark(*, user: User, structure_id: str) -> Bookmark:
    """Create a private bookmark on a published structure for request.user."""
    try:
        structure = AnatomyStructure.objects.get(
            pk=structure_id,
            review_state=ContentState.PUBLISHED,
        )
    except AnatomyStructure.DoesNotExist as exc:
        raise DomainError(
            code=ErrorCode.STRUCTURE_NOT_PUBLISHED,
            message="Bookmarks can only be created for published anatomical structures.",
            status_code=status.HTTP_404_NOT_FOUND,
        ) from exc

    bookmark, _ = Bookmark.objects.get_or_create(user=user, structure=structure)
    return bookmark


@transaction.atomic
def delete_bookmark(*, user: User, bookmark_id: str) -> None:
    """Delete a user's own bookmark; return 403 without leaking data if owned by another user."""
    try:
        bookmark = Bookmark.objects.get(pk=bookmark_id)
    except Bookmark.DoesNotExist as exc:
        raise DomainError(
            code=ErrorCode.NOT_FOUND,
            message="Bookmark not found.",
            status_code=status.HTTP_404_NOT_FOUND,
        ) from exc

    if bookmark.user_id != user.id:
        raise DomainError(
            code=ErrorCode.FORBIDDEN_RESOURCE,
            message="You do not have permission to access this resource.",
            status_code=status.HTTP_403_FORBIDDEN,
        )
    bookmark.delete()


@transaction.atomic
def create_study_note(*, user: User, structure_id: str, note_text: str) -> StudyNote:
    """Create a private plain-text note for request.user on a published structure (FR-044/045)."""
    cleaned = validate_plain_note_text(note_text)
    try:
        structure = AnatomyStructure.objects.get(
            pk=structure_id,
            review_state=ContentState.PUBLISHED,
        )
    except AnatomyStructure.DoesNotExist as exc:
        raise DomainError(
            code=ErrorCode.STRUCTURE_NOT_PUBLISHED,
            message="Study notes can only be attached to published anatomical structures.",
            status_code=status.HTTP_404_NOT_FOUND,
        ) from exc

    return StudyNote.objects.create(user=user, structure=structure, note_text=cleaned)


def get_owned_note_or_forbid(*, user: User, note_id: str) -> StudyNote:
    """Fetch a private note strictly owned by request.user; return 403 with zero data leak on foreign owner (TC-19)."""
    try:
        note = StudyNote.objects.select_related("structure", "structure__system").get(pk=note_id)
    except StudyNote.DoesNotExist as exc:
        raise DomainError(
            code=ErrorCode.NOT_FOUND,
            message="Study note not found.",
            status_code=status.HTTP_404_NOT_FOUND,
        ) from exc

    if note.user_id != user.id:
        raise DomainError(
            code=ErrorCode.FORBIDDEN_RESOURCE,
            message="You do not have permission to access this resource.",
            status_code=status.HTTP_403_FORBIDDEN,
        )
    return note


@transaction.atomic
def update_study_note(*, user: User, note_id: str, note_text: str) -> StudyNote:
    note = get_owned_note_or_forbid(user=user, note_id=note_id)
    note.note_text = validate_plain_note_text(note_text)
    note.save(update_fields=["note_text", "updated_at"])
    return note


@transaction.atomic
def delete_study_note(*, user: User, note_id: str) -> None:
    note = get_owned_note_or_forbid(user=user, note_id=note_id)
    note.delete()
