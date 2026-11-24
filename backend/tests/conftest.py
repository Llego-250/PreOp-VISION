"""Shared pytest fixtures for PreOp Vision backend test suite."""

from __future__ import annotations

import pytest
from rest_framework.test import APIClient

from apps.accounts.constants import RoleCode
from apps.accounts.services import create_user, ensure_default_roles


@pytest.fixture
def roles_seeded(db):
    ensure_default_roles()


@pytest.fixture
def learner_user(roles_seeded):
    return create_user(
        email="learner@preop.test",
        password="AnatomyStudy!2026",
        first_name="Alex",
        last_name="Learner",
        role_code=RoleCode.LEARNER,
        terms_accepted=True,
    )


@pytest.fixture
def second_learner_user(roles_seeded):
    return create_user(
        email="learner2@preop.test",
        password="AnatomyStudy!2026",
        first_name="Sam",
        last_name="Student",
        role_code=RoleCode.LEARNER,
        terms_accepted=True,
    )


@pytest.fixture
def clinician_user(roles_seeded):
    return create_user(
        email="clinician@preop.test",
        password="AnatomyStudy!2026",
        first_name="Dr",
        last_name="Clinician",
        role_code=RoleCode.CLINICIAN,
        terms_accepted=True,
    )


@pytest.fixture
def educator_user(roles_seeded):
    return create_user(
        email="educator@preop.test",
        password="AnatomyStudy!2026",
        first_name="Prof",
        last_name="Educator",
        role_code=RoleCode.EDUCATOR,
        terms_accepted=True,
    )


@pytest.fixture
def content_admin_user(roles_seeded):
    return create_user(
        email="content.admin@preop.test",
        password="AnatomyStudy!2026",
        first_name="Content",
        last_name="Admin",
        role_code=RoleCode.CONTENT_ADMIN,
        terms_accepted=True,
    )


@pytest.fixture
def system_admin_user(roles_seeded):
    return create_user(
        email="system.admin@preop.test",
        password="AnatomyStudy!2026",
        first_name="System",
        last_name="Admin",
        role_code=RoleCode.SYSTEM_ADMIN,
        terms_accepted=True,
    )


def auth_client(user) -> APIClient:
    client = APIClient()
    client.force_authenticate(user=user)
    return client
