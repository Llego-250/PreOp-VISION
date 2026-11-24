"""Role, permission, and user status definitions (SRS §3.1, §11.1)."""

from __future__ import annotations

from django.db import models


class RoleCode(models.TextChoices):
    LEARNER = "learner", "Learner / student"
    CLINICIAN = "clinician", "Clinician / professional"
    EDUCATOR = "educator", "Educator"
    CONTENT_ADMIN = "content_admin", "Content administrator"
    SYSTEM_ADMIN = "system_admin", "System administrator"


SELF_ASSIGNABLE_ROLES = frozenset(
    {
        RoleCode.LEARNER,
        RoleCode.CLINICIAN,
        RoleCode.EDUCATOR,
    }
)


class UserStatus(models.TextChoices):
    ACTIVE = "active", "Active"
    LOCKED = "locked", "Locked"
    SUSPENDED = "suspended", "Suspended"
    DEACTIVATED = "deactivated", "Deactivated"


class LearnerLevel(models.TextChoices):
    BEGINNER = "beginner", "Beginner"
    INTERMEDIATE = "intermediate", "Intermediate"
    ADVANCED = "advanced", "Advanced"


class PermissionCode:
    ANATOMY_READ = "anatomy.read"
    STUDY_READ = "study.read"
    STUDY_PROGRESS_WRITE = "study.progress.write"
    BOOKMARKS_WRITE = "bookmarks.write"
    NOTES_WRITE = "notes.write"
    EDUCATOR_RECOMMEND = "educator.recommend"
    EDUCATOR_COVERAGE_VIEW = "educator.coverage.view"
    CONTENT_AUTHOR = "content.author"
    CONTENT_REVIEW = "content.review"
    CONTENT_PUBLISH = "content.publish"
    ASSETS_MANAGE = "assets.manage"
    SYSTEM_USERS_MANAGE = "system.users.manage"
    SYSTEM_AUDIT_READ = "system.audit.read"


DEFAULT_PERMISSIONS: list[tuple[str, str]] = [
    (PermissionCode.ANATOMY_READ, "Browse approved anatomy catalogue and 3D manifests"),
    (PermissionCode.STUDY_READ, "Read published organ study profiles and guided tours"),
    (PermissionCode.STUDY_PROGRESS_WRITE, "Record own study progress"),
    (PermissionCode.BOOKMARKS_WRITE, "Manage own bookmarks"),
    (PermissionCode.NOTES_WRITE, "Manage own private plain-text study notes"),
    (PermissionCode.EDUCATOR_RECOMMEND, "Recommend study profiles or tours to learners"),
    (PermissionCode.EDUCATOR_COVERAGE_VIEW, "View linked learners' study coverage"),
    (PermissionCode.CONTENT_AUTHOR, "Create and edit draft anatomy, study profiles, and tours"),
    (PermissionCode.CONTENT_REVIEW, "Record clinical and technical content reviews"),
    (PermissionCode.CONTENT_PUBLISH, "Publish and retire reviewed content"),
    (PermissionCode.ASSETS_MANAGE, "Ingest, validate, and publish 3D model assets and manifests"),
    (PermissionCode.SYSTEM_USERS_MANAGE, "Manage user accounts, roles, and lockouts"),
    (PermissionCode.SYSTEM_AUDIT_READ, "Inspect administrative audit event history"),
]

_BASE_LEARNER_PERMS = [
    PermissionCode.ANATOMY_READ,
    PermissionCode.STUDY_READ,
    PermissionCode.STUDY_PROGRESS_WRITE,
    PermissionCode.BOOKMARKS_WRITE,
    PermissionCode.NOTES_WRITE,
]

DEFAULT_ROLE_PERMISSIONS: dict[str, list[str]] = {
    RoleCode.LEARNER: list(_BASE_LEARNER_PERMS),
    RoleCode.CLINICIAN: list(_BASE_LEARNER_PERMS),
    RoleCode.EDUCATOR: [
        *_BASE_LEARNER_PERMS,
        PermissionCode.EDUCATOR_RECOMMEND,
        PermissionCode.EDUCATOR_COVERAGE_VIEW,
    ],
    RoleCode.CONTENT_ADMIN: [
        *_BASE_LEARNER_PERMS,
        PermissionCode.CONTENT_AUTHOR,
        PermissionCode.CONTENT_REVIEW,
        PermissionCode.CONTENT_PUBLISH,
        PermissionCode.ASSETS_MANAGE,
        PermissionCode.SYSTEM_AUDIT_READ,
    ],
    RoleCode.SYSTEM_ADMIN: [
        *_BASE_LEARNER_PERMS,
        PermissionCode.SYSTEM_USERS_MANAGE,
        PermissionCode.SYSTEM_AUDIT_READ,
    ],
}
