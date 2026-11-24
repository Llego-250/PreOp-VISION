"""Open Anatomy 3D registration command (SRS §7.4–7.6, ASSET-001…010, FR-035)."""
from __future__ import annotations

import pytest
from django.core.management import call_command
from django.core.management.base import CommandError
from rest_framework.test import APIClient

from apps.assets.open_anatomy import DATA_FILE, REPO_ROOT, glb_node_names
from apps.assets.models import ModelAsset
from apps.common.constants import ContentState

import json

SPEC = json.loads(DATA_FILE.read_text())
GLB = REPO_ROOT / "frontend" / "public" / SPEC["asset_uri"].lstrip("/")

pytestmark = [
    pytest.mark.django_db,
    pytest.mark.skipif(not GLB.exists(), reason="derived GLB not built (npm run model:open-anatomy)"),
]


def test_mapping_only_references_nodes_present_in_the_glb():
    nodes = glb_node_names(GLB)
    assert {c["node"] for c in SPEC["components"]} <= nodes
    # Every group member is a mapped component; anatomy IDs never come from mesh names.
    mapped = {c["anatomy_id"] for c in SPEC["components"]}
    for group in SPEC["visibility_groups"]:
        assert set(group["component_ids"]) <= mapped


def test_seed_publishes_the_reference_model_and_command_is_idempotent():
    call_command("seed_preop_data")
    asset = ModelAsset.objects.get(model_id=SPEC["model_id"], model_version=SPEC["model_version"])
    assert asset.publication_status == ContentState.PUBLISHED
    assert asset.components.count() == len(SPEC["components"])
    assert asset.checksum == SPEC["checksum"]
    call_command("register_open_anatomy_model")  # already published: no new version, no error
    assert ModelAsset.objects.filter(model_id=SPEC["model_id"]).count() == 1


def test_dev_publish_is_refused_without_debug(settings):
    settings.DEBUG = False
    call_command("seed_preop_data")
    with pytest.raises(CommandError):
        call_command("register_open_anatomy_model", "--dev-publish")


def test_dev_publish_serves_the_manifest(settings):
    settings.DEBUG = True
    call_command("seed_preop_data")
    call_command("register_open_anatomy_model", "--dev-publish")
    call_command("register_open_anatomy_model", "--dev-publish")  # idempotent

    client = APIClient()
    login = client.post("/api/v1/auth/login/", {"email": "learner@example.org", "password": "preop-demo-2026"}, format="json")
    client.credentials(HTTP_AUTHORIZATION=f"Bearer {login.json()['tokens']['access']}")
    response = client.get(f"/api/v1/models/{SPEC['model_id']}/manifest/")

    assert response.status_code == 200
    body = response.json()
    assert body["model_version"] == SPEC["model_version"]
    assert body["asset_uri"] == SPEC["asset_uri"]
    assert len(body["components"]) == len(SPEC["components"])
    liver = next(c for c in body["components"] if c["anatomy_id"] == "liver")
    assert liver["scene_node_ids"] == ["liver"]
    assert liver["capabilities"]["selectable"] is True
    assert "Open Anatomy 3D" in body["license_and_provenance"]["source_name"]
