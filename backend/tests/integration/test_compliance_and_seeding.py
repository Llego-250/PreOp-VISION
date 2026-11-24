"""Compliance, OpenAPI schema, end-to-end admin workflow, and seed command tests.

Traces to:
- Test Plan TC-24 / SRS §2.2 / AC-01 (no surgical practice, scoring, DICOM, or patient data features)
- SRS §8.4 (valid OpenAPI 3.0 documentation published)
- Test Plan §4 & SRS AC-02, AC-07 (seed command idempotency, >=20 mapped structures, 13-section Liver profile, 8-step tour, fused-mesh asset)
- Full HTTP coverage of admin asset, anatomy, and study authoring endpoints
"""

from __future__ import annotations

import pytest
from django.apps import apps
from django.core.management import call_command
from django.urls import URLPattern, URLResolver, get_resolver
from rest_framework.test import APIClient

from tests.conftest import auth_client


def _collect_all_url_patterns(patterns, prefix: str = "") -> list[str]:
    collected: list[str] = []
    for entry in patterns:
        if isinstance(entry, URLPattern):
            collected.append(f"{prefix}{entry.pattern}")
        elif isinstance(entry, URLResolver):
            collected.extend(
                _collect_all_url_patterns(entry.url_patterns, f"{prefix}{entry.pattern}")
            )
    return collected


@pytest.mark.unit
def test_tc24_ac01_no_out_of_scope_routes_or_model_fields_exist():
    """TC-24 / AC-01 / SRS §2.2: Confirm zero surgical simulation, scoring, DICOM, or patient features exist."""
    forbidden_terms = (
        "surgical_practice",
        "rehearsal",
        "simulation",
        "simulate",
        "dicom",
        "patient",
        "mri",
        "ct_scan",
        "ultrasound",
        "diagnosis",
        "haptic",
        "instrument",
        "cautery",
        "suture",
        "bleeding",
        "passing_score",
        "quiz_score",
    )

    all_routes = _collect_all_url_patterns(get_resolver().url_patterns)
    for route in all_routes:
        lower_route = route.lower()
        for term in forbidden_terms:
            assert term not in lower_route, f"Forbidden out-of-scope route detected: {route}"

    local_labels = {"common", "accounts", "governance", "anatomy", "assets", "study", "learning"}
    for model in apps.get_models():
        if model._meta.app_label not in local_labels:
            continue
        model_name = model._meta.model_name.lower()
        for term in forbidden_terms:
            assert term not in model_name, f"Forbidden out-of-scope model detected: {model}"
        for field in model._meta.get_fields():
            fname = field.name.lower()
            for term in forbidden_terms:
                assert term not in fname, (
                    f"Forbidden out-of-scope field {model.__name__}.{field.name}"
                )


@pytest.mark.integration
@pytest.mark.django_db
def test_openapi_schema_endpoint_publishes_all_srs_v1_paths():
    """SRS §8.4: OpenAPI documentation is served and includes all required API contract routes."""
    client = APIClient()
    resp = client.get("/api/v1/schema/", HTTP_ACCEPT="application/json")
    assert resp.status_code == 200
    schema = resp.json()
    assert schema["openapi"].startswith("3.")
    paths = set(schema["paths"].keys())

    expected_prefixes = (
        "/api/v1/anatomy/systems",
        "/api/v1/anatomy/structures",
        "/api/v1/study-profiles",
        "/api/v1/tours",
        "/api/v1/users/me/study-progress",
        "/api/v1/users/me/bookmarks",
        "/api/v1/users/me/notes",
    )
    for prefix in expected_prefixes:
        assert any(p.startswith(prefix) for p in paths), f"Missing OpenAPI path for {prefix}"


def liver_profile_model_is(asset) -> bool:
    from apps.common.constants import ContentState
    from apps.study.models import OrganStudyProfile

    profile = OrganStudyProfile.objects.get(structure_id="liver", state=ContentState.PUBLISHED)
    return profile.model_asset_id == asset.pk


@pytest.mark.integration
@pytest.mark.django_db
def test_seed_preop_data_command_is_idempotent_and_meets_test_plan_section_4():
    """Test Plan §4 & SRS AC-02 / AC-07: Seed data satisfies all testing & acceptance baselines."""
    from apps.accounts.models import User
    from apps.anatomy.models import AnatomyStructure
    from apps.assets.models import ModelAsset
    from apps.common.constants import ContentState
    from apps.study.models import GuidedTour, OrganStudyProfile

    call_command("seed_preop_data")
    # Running twice MUST be idempotent without duplicating records
    call_command("seed_preop_data")

    assert User.objects.filter(email="learner@preop.local").exists()
    assert User.objects.filter(email="learner.progress@preop.local").exists()
    assert User.objects.filter(email="clinician@preop.local").exists()
    assert User.objects.filter(email="educator@preop.local").exists()
    assert User.objects.filter(email="content.admin@preop.local").exists()
    assert User.objects.filter(email="system.admin@preop.local").exists()

    # AC-02: At least 20 approved published structures + draft & retired negative-test records
    assert AnatomyStructure.objects.filter(review_state=ContentState.PUBLISHED).count() >= 20
    assert AnatomyStructure.objects.filter(review_state=ContentState.DRAFT).exists()
    assert AnatomyStructure.objects.filter(review_state=ContentState.RETIRED).exists()

    # Open Anatomy 3D reference model (AC-02: >= 20 mapped structures) + fused-mesh negative-test asset.
    # The generated placeholder (fullbody-ref) is no longer seeded.
    reference = ModelAsset.objects.get(model_id="open-anatomy-3d-male", publication_status=ContentState.PUBLISHED)
    assert reference.components.count() >= 20
    assert not ModelAsset.objects.filter(model_id="fullbody-ref", publication_status=ContentState.PUBLISHED).exists()
    assert liver_profile_model_is(reference)

    fused = ModelAsset.objects.get(model_id="fused_body_ref", publication_status=ContentState.PUBLISHED)
    assert fused.is_fused_mesh is True

    # Full 13-section Liver study profile + empty-section profile + 8-step tour
    liver_profile = OrganStudyProfile.objects.get(
        structure_id="liver", state=ContentState.PUBLISHED
    )
    assert liver_profile.sections.exclude(body_text="").count() == 13

    kidney_profile = OrganStudyProfile.objects.get(
        structure_id="kidney-right", state=ContentState.PUBLISHED
    )
    assert kidney_profile.sections.filter(body_text="").exists()

    tour = GuidedTour.objects.get(profile=liver_profile, state=ContentState.PUBLISHED)
    assert tour.steps.count() == 8

    # Verify seeded learner with progress sees 8 / 13 = 62% on API
    prog_learner = User.objects.get(email="learner.progress@preop.local")
    client = auth_client(prog_learner)
    prog_resp = client.get("/api/v1/users/me/study-progress")
    assert prog_resp.status_code == 200
    liver_prog = next(r for r in prog_resp.json()["results"] if r["structure_id"] == "liver")
    assert liver_prog["reviewed"] == 8
    assert liver_prog["total"] == 13
    assert liver_prog["percent"] == 62

    # Verify note export endpoint works for seeded learner
    export_resp = client.get("/api/v1/users/me/notes/export")
    assert export_resp.status_code == 200
    assert export_resp.json()["count"] >= 1


@pytest.mark.integration
@pytest.mark.django_db
def test_seed_preop_data_upgrades_legacy_colliding_structure_slugs():
    """Re-seeding an older database with underscore structure IDs upgrades cleanly without slug collisions."""
    from apps.anatomy.models import AnatomyStructure, AnatomySystem
    from apps.common.constants import ContentState

    digestive = AnatomySystem.objects.create(
        id="digestive",
        name="Digestive",
        display_order=1,
        publication_status=ContentState.PUBLISHED,
    )
    AnatomyStructure.objects.create(
        id="hepatic_lymph_nodes",
        system=digestive,
        name="Hepatic lymph nodes",
        slug="hepatic-lymph-nodes",
        review_state=ContentState.DRAFT,
    )

    call_command("seed_preop_data")

    legacy = AnatomyStructure.objects.get(id="hepatic_lymph_nodes")
    assert legacy.review_state == ContentState.RETIRED
    assert legacy.slug == "legacy-hepatic_lymph_nodes"
    assert AnatomyStructure.objects.filter(
        id="hepatic-lymph-nodes", slug="hepatic-lymph-nodes"
    ).exists()


@pytest.mark.integration
@pytest.mark.django_db
def test_end_to_end_admin_http_authoring_pipeline(
    content_admin_user, system_admin_user, learner_user
):
    """End-to-end HTTP test across anatomy, assets, presets, study profiles, tours, and user unlock."""
    ca = auth_client(content_admin_user)
    sa = auth_client(system_admin_user)

    # 1. Create and publish system + two structures + relation
    sys_resp = ca.post(
        "/api/v1/admin/anatomy/systems/",
        {"id": "respiratory", "name": "Respiratory system", "display_order": 3},
        format="json",
    )
    assert sys_resp.status_code == 201
    for state in ("in_review", "approved", "published"):
        assert (
            ca.post(
                "/api/v1/admin/anatomy/systems/respiratory/transition/",
                {"target_state": state},
                format="json",
            ).status_code
            == 200
        )

    for sid, name in (("right_lung", "Right lung"), ("trachea", "Trachea")):
        assert (
            ca.post(
                "/api/v1/admin/anatomy/structures/",
                {
                    "id": sid,
                    "system": "respiratory",
                    "body_region": "thorax",
                    "name": name,
                    "slug": sid.replace("_", "-"),
                    "description": f"Approved educational summary of {name}.",
                    "location": "Thoracic cavity.",
                    "function": "Gas exchange and airway conduction.",
                },
                format="json",
            ).status_code
            == 201
        )
        assert (
            ca.post(
                f"/api/v1/admin/anatomy/structures/{sid}/transition/",
                {
                    "target_state": "in_review",
                    "clinical_reviewer": "Dr. Clinical Lead",
                    "review_date": "2026-11-15",
                },
                format="json",
            ).status_code
            == 200
        )
        assert (
            ca.post(
                f"/api/v1/admin/anatomy/structures/{sid}/transition/",
                {"target_state": "approved"},
                format="json",
            ).status_code
            == 200
        )
        assert (
            ca.post(
                f"/api/v1/admin/anatomy/structures/{sid}/transition/",
                {"target_state": "published"},
                format="json",
            ).status_code
            == 200
        )

    rel_resp = ca.post(
        "/api/v1/admin/anatomy/relations/",
        {"source_id": "trachea", "target_id": "right_lung", "relation_type": "supplies"},
        format="json",
    )
    assert rel_resp.status_code == 201

    # 2. Register candidate model, attach manifest, clinical review, manual test, publish
    model_resp = ca.post(
        "/api/v1/admin/models/",
        {
            "model_id": "thorax_ref",
            "model_version": "1.0.0",
            "display_name": "Thorax Model v1.0",
            "anatomical_scope": "regional",
            "asset_uri": "https://cdn.preopvision.example/models/thorax_ref/1.0.0/model.glb",
            "source_name": "Z-Anatomy",
            "source_url": "https://github.com/Z-Anatomy/Models-of-human-anatomy",
            "source_version_or_commit": "v1.0",
            "creator": "Z-Anatomy",
            "acquisition_date": "2026-11-01",
            "original_format": "blend",
            "published_format": "glb",
            "file_size": 15000000,
            "checksum": "sha256:thorax123",
            "license_identifier": "CC-BY-SA-4.0",
            "license_url": "https://creativecommons.org/licenses/by-sa/4.0/",
            "attribution_text": "Z-Anatomy CC BY-SA 4.0",
            "redistribution_notes": "CC BY-SA 4.0",
            "units_and_scale": {"unit": "meter", "scale_factor": 1.0},
            "coordinate_system": {
                "up": "+Y",
                "forward": "+Z",
                "anatomical_orientation": "anterior",
            },
            "default_camera": {
                "position": [0, 1.2, 2],
                "target": [0, 1.2, 0],
                "fov": 45,
                "near": 0.05,
                "far": 100,
            },
            "bounds": {"min": [-0.3, 0.9, -0.2], "max": [0.3, 1.5, 0.2]},
        },
        format="json",
    )
    assert model_resp.status_code == 201
    asset_id = model_resp.json()["id"]

    assert (
        ca.post(
            f"/api/v1/admin/models/{asset_id}/manifest/",
            {
                "components": [
                    {
                        "anatomy_id": "right_lung",
                        "scene_node_ids": ["node_rlung"],
                        "mesh_ids": ["mesh_rlung"],
                        "capability_flags": {
                            "selectable": True,
                            "highlightable": True,
                            "hideable": True,
                            "isolatable": True,
                            "opacity_adjustable": True,
                        },
                    }
                ],
                "visibility_groups": [{"name": "pulmonary_group", "component_ids": ["right_lung"]}],
            },
            format="json",
        ).status_code
        == 200
    )
    assert (
        ca.post(
            f"/api/v1/admin/models/{asset_id}/clinical-review/",
            {"reviewer_name": "Dr. Clinical Lead", "review_date": "2026-11-15"},
            format="json",
        ).status_code
        == 200
    )
    assert ca.post(f"/api/v1/admin/models/{asset_id}/manual-test/").status_code == 200
    assert ca.post(f"/api/v1/admin/models/{asset_id}/publish/").status_code == 200

    # 3. Create view preset, study profile, section, guided tour, and publish both
    preset_resp = ca.post(
        "/api/v1/admin/view-presets/",
        {
            "name": "Right lung anterior",
            "model_asset": asset_id,
            "camera": {"position": [0.1, 1.2, 1.5], "target": [0, 1.2, 0]},
            "visible_ids": ["right_lung"],
            "isolated_group": "pulmonary_group",
            "opacity_by_component": {"right_lung": 100},
        },
        format="json",
    )
    assert preset_resp.status_code == 201
    preset_id = preset_resp.json()["id"]

    prof_resp = ca.post(
        "/api/v1/admin/study-profiles/",
        {
            "structure_id": "right_lung",
            "model_asset_id": asset_id,
            "learner_level": "beginner",
            "estimated_study_minutes": 35,
            "references": [{"citation": "Gray's Anatomy 42nd ed."}],
        },
        format="json",
    )
    assert prof_resp.status_code == 201
    prof_id = prof_resp.json()["id"]

    assert (
        ca.put(
            f"/api/v1/admin/study-profiles/{prof_id}/sections/overview/",
            {
                "body_text": "Three-lobed organ occupying the right hemithorax.",
                "linked_structure_ids": ["right_lung", "trachea"],
                "view_preset_id": preset_id,
            },
            format="json",
        ).status_code
        == 200
    )
    for state in ("in_review", "approved", "published"):
        payload = (
            {
                "target_state": state,
                "clinical_reviewer": "Dr. Clinical Lead",
                "review_date": "2026-11-15",
            }
            if state == "in_review"
            else {"target_state": state}
        )
        assert (
            ca.post(
                f"/api/v1/admin/study-profiles/{prof_id}/transition/",
                payload,
                format="json",
            ).status_code
            == 200
        )

    # New version clone works via HTTP
    assert ca.post(f"/api/v1/admin/study-profiles/{prof_id}/new-version/").status_code == 201

    tour_resp = ca.post(
        "/api/v1/admin/tours/",
        {"profile_id": prof_id, "title": "Right Lung Orientation"},
        format="json",
    )
    assert tour_resp.status_code == 201
    tour_id = tour_resp.json()["id"]
    assert (
        ca.post(
            f"/api/v1/admin/tours/{tour_id}/steps/",
            {
                "order": 1,
                "title": "Apex and lobes",
                "text": "Locate the superior, middle, and inferior lobes.",
                "target_ids": ["right_lung"],
                "view_preset_id": preset_id,
            },
            format="json",
        ).status_code
        == 201
    )
    for state in ("in_review", "approved", "published"):
        payload = (
            {
                "target_state": state,
                "clinical_reviewer": "Dr. Clinical Lead",
                "review_date": "2026-11-15",
            }
            if state == "in_review"
            else {"target_state": state}
        )
        assert (
            ca.post(
                f"/api/v1/admin/tours/{tour_id}/transition/", payload, format="json"
            ).status_code
            == 200
        )

    # 4. System Admin unlock endpoint works and records an AuditEvent
    unlock_resp = sa.post(f"/api/v1/admin/users/{learner_user.id}/unlock/")
    assert unlock_resp.status_code == 200
    assert any(
        e["action"] == "user.unlocked"
        for e in sa.get("/api/v1/admin/audit-events/").json()["results"]
    )
