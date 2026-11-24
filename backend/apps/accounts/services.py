"""Domain services for user accounts, authentication, lockout, and RBAC."""

from __future__ import annotations

from collections.abc import Iterable
from datetime import timedelta

from django.conf import settings
from django.contrib.auth.password_validation import validate_password
from django.core.exceptions import ValidationError as DjangoValidationError
from django.db import transaction
from django.utils import timezone
from rest_framework import status
from rest_framework_simplejwt.exceptions import TokenError
from rest_framework_simplejwt.tokens import RefreshToken

from apps.accounts.constants import (
    DEFAULT_PERMISSIONS,
    DEFAULT_ROLE_PERMISSIONS,
    SELF_ASSIGNABLE_ROLES,
    RoleCode,
    UserStatus,
)
from apps.accounts.models import Permission, Role, RolePermission, User, UserRole
from apps.common.constants import ErrorCode
from apps.common.exceptions import DomainError


def ensure_default_roles() -> None:
    """Idempotently seed the five canonical SRS §3.1 roles and their permissions."""
    role_labels = dict(RoleCode.choices)
    roles: dict[str, Role] = {}
    for code, label in role_labels.items():
        role, _ = Role.objects.get_or_create(
            code=code,
            defaults={"name": label, "description": f"PreOp Vision {label} role"},
        )
        roles[code] = role

    perms: dict[str, Permission] = {}
    for perm_code, desc in DEFAULT_PERMISSIONS:
        perm, _ = Permission.objects.get_or_create(
            code=perm_code,
            defaults={"description": desc},
        )
        perms[perm_code] = perm

    for role_code, perm_codes in DEFAULT_ROLE_PERMISSIONS.items():
        role = roles[role_code]
        for perm_code in perm_codes:
            RolePermission.objects.get_or_create(role=role, permission=perms[perm_code])


@transaction.atomic
def assign_role(user: User, role_code: str, assigned_by: User | None = None) -> UserRole:
    """Assign a valid RBAC role to a user."""
    ensure_default_roles()
    try:
        role = Role.objects.get(code=role_code)
    except Role.DoesNotExist as exc:
        raise DomainError(
            code=ErrorCode.VALIDATION_ERROR,
            message=f"Unknown role '{role_code}'.",
            status_code=status.HTTP_400_BAD_REQUEST,
        ) from exc
    user_role, _ = UserRole.objects.get_or_create(
        user=user,
        role=role,
        defaults={"assigned_by": assigned_by},
    )
    return user_role


@transaction.atomic
def replace_user_roles(
    *,
    target_user: User,
    role_codes: Iterable[str],
    actor: User,
) -> User:
    """Replace a user's roles (System Admin operation)."""
    ensure_default_roles()
    unique_codes = list(dict.fromkeys(role_codes))
    if not unique_codes:
        raise DomainError(
            code=ErrorCode.VALIDATION_ERROR,
            message="A user must have at least one role.",
            status_code=status.HTTP_400_BAD_REQUEST,
        )
    valid_codes = set(Role.objects.values_list("code", flat=True))
    unknown = [code for code in unique_codes if code not in valid_codes]
    if unknown:
        raise DomainError(
            code=ErrorCode.VALIDATION_ERROR,
            message=f"Unknown role(s): {', '.join(unknown)}.",
            status_code=status.HTTP_400_BAD_REQUEST,
        )
    UserRole.objects.filter(user=target_user).exclude(role_id__in=unique_codes).delete()
    for code in unique_codes:
        UserRole.objects.get_or_create(
            user=target_user,
            role_id=code,
            defaults={"assigned_by": actor},
        )
    return target_user


@transaction.atomic
def create_user(
    *,
    email: str,
    password: str,
    first_name: str = "",
    last_name: str = "",
    display_name: str = "",
    institution: str = "",
    role_code: str = RoleCode.LEARNER,
    terms_accepted: bool = False,
) -> User:
    """Internal/admin user creation helper supporting any valid role."""
    ensure_default_roles()
    normalized = User.objects.normalize_email(email)
    if User.objects.filter(email=normalized).exists():
        raise DomainError(
            code=ErrorCode.CONFLICT,
            message="An account with this email address already exists.",
            status_code=status.HTTP_409_CONFLICT,
        )
    user = User.objects.create_user(
        email=normalized,
        password=password,
        first_name=first_name.strip(),
        last_name=last_name.strip(),
        display_name=display_name.strip(),
        institution=institution.strip(),
        terms_accepted_at=timezone.now() if terms_accepted else None,
    )
    assign_role(user, role_code)
    return user


@transaction.atomic
def register_user(
    *,
    email: str,
    password: str,
    first_name: str,
    last_name: str,
    role_code: str = RoleCode.LEARNER,
    display_name: str = "",
    institution: str = "",
    terms_accepted: bool = False,
) -> User:
    """Self-service registration (TC-01). Blocks admin role self-assignment."""
    if not terms_accepted:
        raise DomainError(
            code=ErrorCode.TERMS_REQUIRED,
            message="You must acknowledge the educational-use terms and privacy notice.",
            status_code=status.HTTP_400_BAD_REQUEST,
        )
    if role_code not in SELF_ASSIGNABLE_ROLES:
        raise DomainError(
            code=ErrorCode.ROLE_NOT_SELF_ASSIGNABLE,
            message="Administrative roles cannot be self-assigned during registration.",
            status_code=status.HTTP_403_FORBIDDEN,
        )

    probe_user = User(
        email=User.objects.normalize_email(email),
        first_name=first_name,
        last_name=last_name,
        display_name=display_name or f"{first_name} {last_name}".strip(),
    )
    try:
        validate_password(password, user=probe_user)
    except DjangoValidationError as exc:
        raise DomainError(
            code=ErrorCode.VALIDATION_ERROR,
            message="Password does not meet security requirements.",
            status_code=status.HTTP_400_BAD_REQUEST,
            details={"password": list(exc.messages)},
        ) from exc

    return create_user(
        email=email,
        password=password,
        first_name=first_name,
        last_name=last_name,
        display_name=display_name,
        institution=institution,
        role_code=role_code,
        terms_accepted=True,
    )


def issue_jwt_tokens(user: User) -> dict[str, str]:
    """Mint JWT access & refresh pair for an authenticated user."""
    refresh = RefreshToken.for_user(user)
    return {
        "access": str(refresh.access_token),
        "refresh": str(refresh),
    }


def revoke_refresh_token(raw_refresh: str) -> None:
    """Blacklist a refresh token on sign-out (SRS §11.2)."""
    try:
        token = RefreshToken(raw_refresh)
        token.blacklist()
    except TokenError as exc:
        raise DomainError(
            code=ErrorCode.TOKEN_REVOKED,
            message="Refresh token is invalid or already revoked.",
            status_code=status.HTTP_400_BAD_REQUEST,
        ) from exc


def authenticate_user(*, email: str, password: str) -> User:
    """Authenticate by email/password enforcing the 5-attempt lockout policy (TC-02)."""
    normalized = User.objects.normalize_email(email)
    now = timezone.now()

    with transaction.atomic():
        try:
            user = User.objects.select_for_update().get(email=normalized)
        except User.DoesNotExist as exc:
            raise DomainError(
                code=ErrorCode.INVALID_CREDENTIALS,
                message="Invalid email or password.",
                status_code=status.HTTP_401_UNAUTHORIZED,
            ) from exc

        if user.status in {UserStatus.SUSPENDED, UserStatus.DEACTIVATED} or not user.is_active:
            raise DomainError(
                code=ErrorCode.ACCOUNT_INACTIVE,
                message="This account is not active.",
                status_code=status.HTTP_403_FORBIDDEN,
            )

        if user.locked_until and user.locked_until > now:
            retry_seconds = int((user.locked_until - now).total_seconds())
            raise DomainError(
                code=ErrorCode.ACCOUNT_LOCKED,
                message="Account temporarily locked due to repeated failed sign-in attempts.",
                status_code=status.HTTP_423_LOCKED,
                details={"retry_after_seconds": max(retry_seconds, 1)},
            )

        password_valid = user.check_password(password)
        if not password_valid:
            max_attempts = int(getattr(settings, "PREOP_MAX_FAILED_LOGIN_ATTEMPTS", 5))
            lockout_minutes = int(getattr(settings, "PREOP_LOCKOUT_DURATION_MINUTES", 15))
            user.failed_login_attempts += 1
            locked_now = user.failed_login_attempts >= max_attempts
            if locked_now:
                user.locked_until = now + timedelta(minutes=lockout_minutes)
                user.status = UserStatus.LOCKED
                user.save(
                    update_fields=["failed_login_attempts", "locked_until", "status", "updated_at"]
                )
            else:
                user.save(update_fields=["failed_login_attempts", "updated_at"])
        else:
            locked_now = False
            user.failed_login_attempts = 0
            user.locked_until = None
            user.status = UserStatus.ACTIVE
            user.last_login = now
            user.save(
                update_fields=[
                    "failed_login_attempts",
                    "locked_until",
                    "status",
                    "last_login",
                    "updated_at",
                ]
            )

    if not password_valid:
        if locked_now:
            lockout_minutes = int(getattr(settings, "PREOP_LOCKOUT_DURATION_MINUTES", 15))
            raise DomainError(
                code=ErrorCode.ACCOUNT_LOCKED,
                message="Account temporarily locked due to repeated failed sign-in attempts.",
                status_code=status.HTTP_423_LOCKED,
                details={"retry_after_seconds": lockout_minutes * 60},
            )
        raise DomainError(
            code=ErrorCode.INVALID_CREDENTIALS,
            message="Invalid email or password.",
            status_code=status.HTTP_401_UNAUTHORIZED,
        )

    return user


@transaction.atomic
def unlock_user_account(user: User) -> User:
    """Clear lockout state on a user account (System Admin action)."""
    user.failed_login_attempts = 0
    user.locked_until = None
    if user.status == UserStatus.LOCKED:
        user.status = UserStatus.ACTIVE
    user.save(update_fields=["failed_login_attempts", "locked_until", "status", "updated_at"])
    return user


@transaction.atomic
def change_user_password(*, user: User, current_password: str, new_password: str) -> None:
    """Change authenticated user's password after verifying current credentials."""
    if not user.check_password(current_password):
        raise DomainError(
            code=ErrorCode.INVALID_PASSWORD,
            message="Current password is incorrect.",
            status_code=status.HTTP_400_BAD_REQUEST,
        )
    try:
        validate_password(new_password, user=user)
    except DjangoValidationError as exc:
        raise DomainError(
            code=ErrorCode.VALIDATION_ERROR,
            message="New password does not meet security requirements.",
            status_code=status.HTTP_400_BAD_REQUEST,
            details={"new_password": list(exc.messages)},
        ) from exc

    user.set_password(new_password)
    user.save(update_fields=["password", "updated_at"])


@transaction.atomic
def delete_user_account(user: User) -> None:
    """Hard-delete account and cascading private records including all study notes (SRS §11.3)."""
    user.delete()
