"""User and explicit RBAC models matching SRS §11.1 and 03-data-model.md."""

from __future__ import annotations

from typing import Any

from django.contrib.auth.models import AbstractBaseUser, BaseUserManager, PermissionsMixin
from django.db import models
from django.utils import timezone

from apps.accounts.constants import LearnerLevel, RoleCode, UserStatus
from apps.common.models import TimeStampedModel, UUIDTimeStampedModel


class UserManager(BaseUserManager["User"]):
    """Custom manager using normalized lowercase email as unique identifier."""

    def normalize_email(self, email: str) -> str:
        return email.strip().lower()

    def create_user(
        self,
        email: str,
        password: str | None = None,
        **extra_fields: Any,
    ) -> User:
        if not email:
            raise ValueError("Email address is required.")
        normalized = self.normalize_email(email)
        first_name = extra_fields.get("first_name", "").strip()
        last_name = extra_fields.get("last_name", "").strip()
        if not extra_fields.get("display_name"):
            combined = f"{first_name} {last_name}".strip()
            extra_fields["display_name"] = combined or normalized.split("@")[0]
        user = self.model(email=normalized, **extra_fields)
        if password:
            user.set_password(password)
        else:
            user.set_unusable_password()
        user.save(using=self._db)
        return user

    def create_superuser(
        self,
        email: str,
        password: str,
        **extra_fields: Any,
    ) -> User:
        extra_fields.setdefault("is_staff", True)
        extra_fields.setdefault("is_superuser", True)
        extra_fields.setdefault("status", UserStatus.ACTIVE)
        extra_fields.setdefault("terms_accepted_at", timezone.now())
        return self.create_user(email=email, password=password, **extra_fields)


class User(AbstractBaseUser, PermissionsMixin, UUIDTimeStampedModel):
    """PreOp Vision account entity (SRS §11.1, NFR-008: no patient health fields)."""

    email = models.EmailField(unique=True, db_index=True)
    first_name = models.CharField(max_length=100, blank=True)
    last_name = models.CharField(max_length=100, blank=True)
    display_name = models.CharField(max_length=150)
    institution = models.CharField(max_length=200, blank=True)
    status = models.CharField(
        max_length=20,
        choices=UserStatus.choices,
        default=UserStatus.ACTIVE,
        db_index=True,
    )
    is_active = models.BooleanField(default=True)
    is_staff = models.BooleanField(default=False)

    # Security / lockout tracking (TC-02)
    failed_login_attempts = models.PositiveSmallIntegerField(default=0)
    locked_until = models.DateTimeField(null=True, blank=True)
    terms_accepted_at = models.DateTimeField(null=True, blank=True)

    # Non-clinical study workspace preferences (Profile & Settings screen)
    learner_level_preference = models.CharField(
        max_length=20,
        choices=LearnerLevel.choices,
        default=LearnerLevel.INTERMEDIATE,
    )
    default_view_preference = models.CharField(max_length=64, default="anterior_full_body")
    show_coverage_in_tree = models.BooleanField(default=True)
    reduce_motion = models.BooleanField(default=False)
    notify_content_updates = models.BooleanField(default=True)

    objects = UserManager()

    USERNAME_FIELD = "email"
    REQUIRED_FIELDS = ["display_name"]

    class Meta:
        db_table = "accounts_user"
        ordering = ["-created_at"]

    def __str__(self) -> str:
        return self.email

    @property
    def is_currently_locked(self) -> bool:
        return self.locked_until is not None and self.locked_until > timezone.now()

    def get_role_codes(self) -> set[str]:
        return set(self.user_roles.values_list("role__code", flat=True))

    def has_role(self, role_code: str) -> bool:
        return self.user_roles.filter(role__code=role_code).exists()

    def has_any_role(self, role_codes: set[str] | list[str] | tuple[str, ...]) -> bool:
        return self.user_roles.filter(role__code__in=role_codes).exists()

    def get_permission_codes(self) -> set[str]:
        return set(
            Permission.objects.filter(role_permissions__role__user_roles__user=self).values_list(
                "code", flat=True
            )
        )

    def has_permission(self, permission_code: str) -> bool:
        return Permission.objects.filter(
            code=permission_code,
            role_permissions__role__user_roles__user=self,
        ).exists()


class Role(TimeStampedModel):
    """Named application role (SRS §3.1)."""

    code = models.CharField(max_length=40, primary_key=True, choices=RoleCode.choices)
    name = models.CharField(max_length=100)
    description = models.TextField(blank=True)

    class Meta:
        db_table = "accounts_role"
        ordering = ["code"]

    def __str__(self) -> str:
        return self.code


class Permission(TimeStampedModel):
    """Fine-grained RBAC permission code (03-data-model.md)."""

    code = models.CharField(max_length=80, primary_key=True)
    description = models.CharField(max_length=255)

    class Meta:
        db_table = "accounts_permission"
        ordering = ["code"]

    def __str__(self) -> str:
        return self.code


class RolePermission(TimeStampedModel):
    """Join table granting a Permission to a Role."""

    role = models.ForeignKey(Role, on_delete=models.CASCADE, related_name="role_permissions")
    permission = models.ForeignKey(
        Permission,
        on_delete=models.CASCADE,
        related_name="role_permissions",
    )

    class Meta:
        db_table = "accounts_role_permission"
        constraints = [
            models.UniqueConstraint(fields=["role", "permission"], name="uniq_role_permission"),
        ]


class UserRole(TimeStampedModel):
    """Join table assigning a Role to a User."""

    user = models.ForeignKey(User, on_delete=models.CASCADE, related_name="user_roles")
    role = models.ForeignKey(Role, on_delete=models.CASCADE, related_name="user_roles")
    assigned_by = models.ForeignKey(
        User,
        on_delete=models.SET_NULL,
        null=True,
        blank=True,
        related_name="assigned_user_roles",
    )

    class Meta:
        db_table = "accounts_user_role"
        constraints = [
            models.UniqueConstraint(fields=["user", "role"], name="uniq_user_role"),
        ]


class EducatorLearnerLink(UUIDTimeStampedModel):
    """Explicit relationship permitting an Educator to view a learner's study coverage (§3.1)."""

    educator = models.ForeignKey(
        User,
        on_delete=models.CASCADE,
        related_name="mentored_learner_links",
    )
    learner = models.ForeignKey(
        User,
        on_delete=models.CASCADE,
        related_name="educator_links",
    )

    class Meta:
        db_table = "accounts_educator_learner_link"
        constraints = [
            models.UniqueConstraint(
                fields=["educator", "learner"],
                name="uniq_educator_learner",
            ),
        ]
