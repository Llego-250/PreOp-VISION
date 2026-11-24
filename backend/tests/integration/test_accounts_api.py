"""Integration tests for authentication, profile, and RBAC API endpoints.

Traces to:
- Test Plan TC-01 (Sign up as learner with valid details)
- Test Plan TC-02 (Sign in wrong password 5 times -> lockout)
- Test Plan TC-03 / FR-001 (Authenticated access vs guest gate)
- SRS §11.2 (JWT refresh/revocation, profile scoping, password validation)
- SRS §3.1, AC-11 (RBAC enforcement on system-admin user management endpoints)
"""

from __future__ import annotations

import pytest
from rest_framework.test import APIClient


@pytest.mark.integration
@pytest.mark.django_db
class TestAuthAPI:
    def test_tc01_register_as_learner_succeeds(self):
        client = APIClient()
        resp = client.post(
            "/api/v1/auth/register/",
            {
                "email": "learner@hospital.org",
                "password": "AnatomyStudy!2026",
                "first_name": "Solide",
                "last_name": "Aze",
                "role": "learner",
                "terms_accepted": True,
            },
            format="json",
        )
        assert resp.status_code == 201
        body = resp.json()
        assert body["user"]["email"] == "learner@hospital.org"
        assert body["user"]["display_name"] == "Solide Aze"
        assert "learner" in body["user"]["roles"]
        assert "access" in body["tokens"]
        assert "refresh" in body["tokens"]

    def test_register_requires_terms_and_min_12_char_password(self):
        client = APIClient()

        resp_terms = client.post(
            "/api/v1/auth/register/",
            {
                "email": "noterms@hospital.org",
                "password": "AnatomyStudy!2026",
                "first_name": "No",
                "last_name": "Terms",
                "terms_accepted": False,
            },
            format="json",
        )
        assert resp_terms.status_code == 400
        assert resp_terms.json()["error"]["code"] == "TERMS_REQUIRED"

        resp_short = client.post(
            "/api/v1/auth/register/",
            {
                "email": "shortpw@hospital.org",
                "password": "Short1!",
                "first_name": "Short",
                "last_name": "Pass",
                "terms_accepted": True,
            },
            format="json",
        )
        assert resp_short.status_code == 400
        assert resp_short.json()["error"]["code"] == "VALIDATION_ERROR"

    def test_register_blocks_admin_role_self_assignment(self):
        client = APIClient()
        resp = client.post(
            "/api/v1/auth/register/",
            {
                "email": "hacker@hospital.org",
                "password": "AnatomyStudy!2026",
                "first_name": "Bad",
                "last_name": "Actor",
                "role": "system_admin",
                "terms_accepted": True,
            },
            format="json",
        )
        assert resp.status_code == 403
        assert resp.json()["error"]["code"] == "ROLE_NOT_SELF_ASSIGNABLE"

    def test_tc02_login_five_wrong_passwords_locks_account(self):
        client = APIClient()
        client.post(
            "/api/v1/auth/register/",
            {
                "email": "clinician@hospital.org",
                "password": "AnatomyStudy!2026",
                "first_name": "Dr",
                "last_name": "House",
                "role": "clinician",
                "terms_accepted": True,
            },
            format="json",
        )

        for _ in range(4):
            resp = client.post(
                "/api/v1/auth/login/",
                {"email": "clinician@hospital.org", "password": "WrongPassword!999"},
                format="json",
            )
            assert resp.status_code == 401
            assert resp.json()["error"]["code"] == "INVALID_CREDENTIALS"

        fifth = client.post(
            "/api/v1/auth/login/",
            {"email": "clinician@hospital.org", "password": "WrongPassword!999"},
            format="json",
        )
        assert fifth.status_code == 423
        assert fifth.json()["error"]["code"] == "ACCOUNT_LOCKED"

    def test_jwt_refresh_rotation_and_logout_revocation(self):
        client = APIClient()
        reg = client.post(
            "/api/v1/auth/register/",
            {
                "email": "session@hospital.org",
                "password": "AnatomyStudy!2026",
                "first_name": "Alex",
                "last_name": "Kim",
                "terms_accepted": True,
            },
            format="json",
        )
        access = reg.json()["tokens"]["access"]
        refresh = reg.json()["tokens"]["refresh"]

        # Refresh rotates token
        refreshed = client.post(
            "/api/v1/auth/token/refresh/",
            {"refresh": refresh},
            format="json",
        )
        assert refreshed.status_code == 200
        new_refresh = refreshed.json()["refresh"]
        new_access = refreshed.json()["access"]

        # Old refresh token is now blacklisted
        replay = client.post(
            "/api/v1/auth/token/refresh/",
            {"refresh": refresh},
            format="json",
        )
        assert replay.status_code == 401

        # Logout revokes current refresh token
        client.credentials(HTTP_AUTHORIZATION=f"Bearer {new_access}")
        logout_resp = client.post(
            "/api/v1/auth/logout/",
            {"refresh": new_refresh},
            format="json",
        )
        assert logout_resp.status_code == 200

        after_logout = client.post(
            "/api/v1/auth/token/refresh/",
            {"refresh": new_refresh},
            format="json",
        )
        assert after_logout.status_code == 401
        assert access != new_access


@pytest.mark.integration
@pytest.mark.django_db
class TestProfileAndAdminUserAPI:
    def test_profile_get_patch_and_password_change_scoped_to_self(self):
        client = APIClient()
        reg = client.post(
            "/api/v1/auth/register/",
            {
                "email": "me@hospital.org",
                "password": "AnatomyStudy!2026",
                "first_name": "Jane",
                "last_name": "Doe",
                "terms_accepted": True,
            },
            format="json",
        )
        token = reg.json()["tokens"]["access"]
        client.credentials(HTTP_AUTHORIZATION=f"Bearer {token}")

        me_resp = client.get("/api/v1/users/me/")
        assert me_resp.status_code == 200
        assert me_resp.json()["email"] == "me@hospital.org"

        # Attempt to escalate role via PATCH must be ignored/rejected (roles read-only)
        patch_resp = client.patch(
            "/api/v1/users/me/",
            {
                "institution": "General Teaching Hospital",
                "learner_level_preference": "advanced",
                "reduce_motion": True,
                "roles": ["system_admin"],
            },
            format="json",
        )
        assert patch_resp.status_code == 200
        data = patch_resp.json()
        assert data["institution"] == "General Teaching Hospital"
        assert data["learner_level_preference"] == "advanced"
        assert data["reduce_motion"] is True
        assert "system_admin" not in data["roles"]

        # Change password
        pw_resp = client.post(
            "/api/v1/users/me/change-password/",
            {
                "current_password": "AnatomyStudy!2026",
                "new_password": "NewAnatomyPass!2027",
            },
            format="json",
        )
        assert pw_resp.status_code == 200

        # Login with new password succeeds
        anon = APIClient()
        login_resp = anon.post(
            "/api/v1/auth/login/",
            {"email": "me@hospital.org", "password": "NewAnatomyPass!2027"},
            format="json",
        )
        assert login_resp.status_code == 200

    def test_admin_user_endpoints_restricted_to_system_admin_only(self):
        """AC-11 / 08-screen-flow.md: Only System Admin manages accounts and roles."""
        from apps.accounts.constants import RoleCode
        from apps.accounts.services import create_user, ensure_default_roles

        ensure_default_roles()
        learner = create_user(
            email="l@hospital.org",
            password="AnatomyStudy!2026",
            first_name="L",
            last_name="User",
            role_code=RoleCode.LEARNER,
            terms_accepted=True,
        )
        content_admin = create_user(
            email="ca@hospital.org",
            password="AnatomyStudy!2026",
            first_name="CA",
            last_name="User",
            role_code=RoleCode.CONTENT_ADMIN,
            terms_accepted=True,
        )
        sys_admin = create_user(
            email="sa@hospital.org",
            password="AnatomyStudy!2026",
            first_name="SA",
            last_name="User",
            role_code=RoleCode.SYSTEM_ADMIN,
            terms_accepted=True,
        )

        # Learner and Content Admin both get 403
        for non_sys in (learner, content_admin):
            client = APIClient()
            client.force_authenticate(user=non_sys)
            assert client.get("/api/v1/admin/users/").status_code == 403
            assert (
                client.put(
                    f"/api/v1/admin/users/{learner.id}/roles/",
                    {"roles": ["educator"]},
                    format="json",
                ).status_code
                == 403
            )

        # System Admin succeeds
        sa_client = APIClient()
        sa_client.force_authenticate(user=sys_admin)
        list_resp = sa_client.get("/api/v1/admin/users/")
        assert list_resp.status_code == 200
        assert list_resp.json()["count"] >= 3

        role_resp = sa_client.put(
            f"/api/v1/admin/users/{learner.id}/roles/",
            {"roles": ["learner", "educator"]},
            format="json",
        )
        assert role_resp.status_code == 200
        assert set(role_resp.json()["roles"]) == {"learner", "educator"}
