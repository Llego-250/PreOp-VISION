"""Unit tests for apps.accounts models, RBAC permissions, and auth services.

Traces to:
- SRS §3.1 (5 roles: learner, clinician, educator, content_admin, system_admin)
- SRS §11.1, §11.2, NFR-007 (UUID User, email auth, secure password hashing, RBAC)
- SRS D-01, FR-001 (guest access feature flag)
- Test Plan TC-01, TC-02, TC-03, AC-11
"""

from __future__ import annotations

from datetime import timedelta

import pytest
from django.utils import timezone


@pytest.mark.unit
@pytest.mark.django_db
def test_bootstrap_default_roles_and_permissions():
    from apps.accounts.constants import RoleCode
    from apps.accounts.models import Permission, Role
    from apps.accounts.services import ensure_default_roles

    ensure_default_roles()

    role_codes = set(Role.objects.values_list("code", flat=True))
    assert role_codes == {
        RoleCode.LEARNER,
        RoleCode.CLINICIAN,
        RoleCode.EDUCATOR,
        RoleCode.CONTENT_ADMIN,
        RoleCode.SYSTEM_ADMIN,
    }
    assert Permission.objects.count() >= 8


@pytest.mark.unit
@pytest.mark.django_db
def test_user_model_normalizes_email_and_checks_roles():
    from apps.accounts.constants import RoleCode
    from apps.accounts.services import assign_role, create_user, ensure_default_roles

    ensure_default_roles()
    user = create_user(
        email="Student.One@Hospital.ORG",
        password="StrongPassword!2026",
        first_name="Solide",
        last_name="Aze",
        role_code=RoleCode.LEARNER,
        terms_accepted=True,
    )

    assert user.email == "student.one@hospital.org"
    assert user.display_name == "Solide Aze"
    assert user.has_role(RoleCode.LEARNER) is True
    assert user.has_role(RoleCode.CONTENT_ADMIN) is False
    assert user.has_permission("anatomy.read") is True
    assert user.has_permission("content.publish") is False

    assign_role(user, RoleCode.CONTENT_ADMIN)
    assert user.has_role(RoleCode.CONTENT_ADMIN) is True
    assert user.has_permission("content.publish") is True


@pytest.mark.unit
@pytest.mark.django_db
def test_self_registration_rejects_privileged_admin_roles():
    from apps.accounts.constants import RoleCode
    from apps.accounts.services import ensure_default_roles, register_user
    from apps.common.constants import ErrorCode
    from apps.common.exceptions import DomainError

    ensure_default_roles()

    for forbidden_role in (RoleCode.CONTENT_ADMIN, RoleCode.SYSTEM_ADMIN):
        with pytest.raises(DomainError) as exc_info:
            register_user(
                email=f"{forbidden_role}@example.com",
                password="StrongPassword!2026",
                first_name="Admin",
                last_name="Attempt",
                role_code=forbidden_role,
                terms_accepted=True,
            )
        assert exc_info.value.code == ErrorCode.ROLE_NOT_SELF_ASSIGNABLE


@pytest.mark.unit
@pytest.mark.django_db
def test_account_locks_on_fifth_failed_login_and_recovers_after_expiry():
    """TC-02: Wrong password 5 times locks the account per lockout policy."""
    from apps.accounts.constants import RoleCode, UserStatus
    from apps.accounts.services import authenticate_user, create_user, ensure_default_roles
    from apps.common.constants import ErrorCode
    from apps.common.exceptions import DomainError

    ensure_default_roles()
    user = create_user(
        email="lockout@example.com",
        password="ValidPassword!2026",
        first_name="Lock",
        last_name="Tester",
        role_code=RoleCode.LEARNER,
        terms_accepted=True,
    )

    # First 4 wrong attempts -> INVALID_CREDENTIALS
    for attempt in range(1, 5):
        with pytest.raises(DomainError) as exc_info:
            authenticate_user(email="lockout@example.com", password="WrongPassword!123")
        assert exc_info.value.code == ErrorCode.INVALID_CREDENTIALS
        user.refresh_from_db()
        assert user.failed_login_attempts == attempt
        assert user.locked_until is None

    # 5th wrong attempt -> ACCOUNT_LOCKED
    with pytest.raises(DomainError) as exc_info:
        authenticate_user(email="lockout@example.com", password="WrongPassword!123")
    assert exc_info.value.code == ErrorCode.ACCOUNT_LOCKED
    assert exc_info.value.status_code == 423

    user.refresh_from_db()
    assert user.status == UserStatus.LOCKED
    assert user.locked_until is not None

    # Correct password is still blocked while locked
    with pytest.raises(DomainError) as exc_info:
        authenticate_user(email="lockout@example.com", password="ValidPassword!2026")
    assert exc_info.value.code == ErrorCode.ACCOUNT_LOCKED

    # After lockout expires, valid login succeeds and resets counters
    user.locked_until = timezone.now() - timedelta(seconds=1)
    user.save(update_fields=["locked_until"])

    authed = authenticate_user(email="lockout@example.com", password="ValidPassword!2026")
    assert authed.id == user.id
    authed.refresh_from_db()
    assert authed.failed_login_attempts == 0
    assert authed.locked_until is None
    assert authed.status == UserStatus.ACTIVE


@pytest.mark.unit
@pytest.mark.django_db
def test_guest_access_permission_respects_feature_flag(settings):
    """TC-03 / D-01 / FR-001: Guest access is blocked unless explicitly enabled."""
    from django.contrib.auth.models import AnonymousUser
    from rest_framework.test import APIRequestFactory

    from apps.accounts.permissions import CanAccessPublishedContent

    factory = APIRequestFactory()
    perm = CanAccessPublishedContent()

    req_get = factory.get("/api/v1/anatomy/systems")
    req_get.user = AnonymousUser()
    req_post = factory.post("/api/v1/anatomy/systems")
    req_post.user = AnonymousUser()

    settings.PREOP_ALLOW_GUEST_ACCESS = False
    assert perm.has_permission(req_get, None) is False

    settings.PREOP_ALLOW_GUEST_ACCESS = True
    assert perm.has_permission(req_get, None) is True
    assert perm.has_permission(req_post, None) is False
