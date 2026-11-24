"""Normative constants, notices, and stable API error codes (SRS v2.0)."""
from __future__ import annotations

from django.db import models

# SRS AC-13 / FR-046 / 01-scope-boundary.md
EDUCATIONAL_USE_NOTICE = (
    "Educational anatomy study tool · Generic reference anatomy · "
    "Not for patient-specific planning"
)

# SRS FR-012 / §6.2 / TC-07
MISSING_CONTENT_FALLBACK = "Not provided in this content set"

# SRS FR-045 / TC-20
PII_NOTE_WARNING = (
    "Do not enter patient-identifiable information. Notes are private, plain-text "
    "educational study aids (maximum 5,000 characters)."
)

# SRS §2.4 / 05-capability-gating.md
TEXT_ONLY_UNAVAILABLE_REASON = "Not separately modelled in this asset"


class ContentState(models.TextChoices):
    """Canonical publication lifecycle states (06-state-machines.md 6a)."""

    DRAFT = "draft", "Draft"
    IN_REVIEW = "in_review", "In review"
    APPROVED = "approved", "Approved"
    PUBLISHED = "published", "Published"
    RETIRED = "retired", "Retired"


class ErrorCode:
    """Stable machine-readable API error codes (SRS §8.4, 07-sequences.md)."""

    # Generic / HTTP
    VALIDATION_ERROR = "VALIDATION_ERROR"
    AUTHENTICATION_REQUIRED = "AUTHENTICATION_REQUIRED"
    INVALID_CREDENTIALS = "INVALID_CREDENTIALS"
    PERMISSION_DENIED = "PERMISSION_DENIED"
    FORBIDDEN_RESOURCE = "FORBIDDEN_RESOURCE"
    NOT_FOUND = "NOT_FOUND"
    RATE_LIMITED = "RATE_LIMITED"
    CONFLICT = "CONFLICT"

    # Accounts & Auth
    ACCOUNT_LOCKED = "ACCOUNT_LOCKED"
    ACCOUNT_INACTIVE = "ACCOUNT_INACTIVE"
    ROLE_NOT_SELF_ASSIGNABLE = "ROLE_NOT_SELF_ASSIGNABLE"
    TERMS_REQUIRED = "TERMS_REQUIRED"
    INVALID_PASSWORD = "INVALID_PASSWORD"
    TOKEN_REVOKED = "TOKEN_REVOKED"

    # Content governance & lifecycle
    INVALID_STATE_TRANSITION = "INVALID_STATE_TRANSITION"
    IMMUTABLE_PUBLISHED_CONTENT = "IMMUTABLE_PUBLISHED_CONTENT"
    GOVERNANCE_METADATA_INCOMPLETE = "GOVERNANCE_METADATA_INCOMPLETE"
    PROFILE_NOT_PUBLISHED = "PROFILE_NOT_PUBLISHED"
    STRUCTURE_NOT_PUBLISHED = "STRUCTURE_NOT_PUBLISHED"
    TOUR_NOT_PUBLISHED = "TOUR_NOT_PUBLISHED"

    # 3D Model assets & manifests (ASSET-001..010)
    LICENSE_OR_PROVENANCE_MISSING = "LICENSE_OR_PROVENANCE_MISSING"
    MANIFEST_VALIDATION_FAILED = "MANIFEST_VALIDATION_FAILED"
    ASSET_NOT_VALIDATED = "ASSET_NOT_VALIDATED"
    MODEL_VERSION_MISMATCH = "MODEL_VERSION_MISMATCH"
    CAPABILITY_NOT_SUPPORTED = "CAPABILITY_NOT_SUPPORTED"

    # Study & Learning
    INVALID_SECTION_ID = "INVALID_SECTION_ID"
    PROFILE_VERSION_MISMATCH = "PROFILE_VERSION_MISMATCH"
    NOTE_TOO_LONG = "NOTE_TOO_LONG"
    HTML_NOT_ALLOWED = "HTML_NOT_ALLOWED"
    DUPLICATE_BOOKMARK = "DUPLICATE_BOOKMARK"
    SELF_RELATION_NOT_ALLOWED = "SELF_RELATION_NOT_ALLOWED"
    INVALID_OPACITY_VALUE = "INVALID_OPACITY_VALUE"
