"""Integration tests for Model Manifest and Admin Asset Intake APIs.

Traces to:
- SRS §8.3: GET /api/v1/models/{id}/manifest
- SRS §7.2, §7.4 (ASSET-001..010), §8.2 (CDN URI, never stream GLB through Django)
- Test Plan TC-09 (FR-024 unmapped mesh assigns NO anatomy ID)
- Test Plan TC-13 (FR-034, FR-035 text-only structure exposes disabled capabilities + reasons)
- SRS AC-11 (non-admins get 403 on admin asset endpoints)
"""

from __future__ import annotations

from datetime import date

import pytest

from apps.anatomy.models import AnatomyStructure, AnatomySystem
from apps.common.constants import ContentState
from tests.conftest import auth_client


@pytest.mark.integration
@pytest.mark.django_db
class TestModelManifestAPI:
    @pytest.fixture
    def published_model(self, content_admin_user):
        from apps.assets.services import (
            approve_model_clinical_review,
            attach_and_validate_manifest,
            mark_manual_interaction_tested,
            publish_model_asset,
            register_candidate_asset,
        )

        digestive = AnatomySystem.objects.create(
            id="digestive",
            name="Digestive system",
            display_order=1,
            publication_status=ContentState.PUBLISHED,
        )
        AnatomyStructure.objects.create(
            id="liver",
            system=digestive,
            body_region="abdomen",
            name="Liver",
            slug="liver",
            review_state=ContentState.PUBLISHED,
        )
        AnatomyStructure.objects.create(
            id="ligamentum_teres",
            system=digestive,
            body_region="abdomen",
            name="Ligamentum teres hepatis",
            slug="ligamentum-teres",
            review_state=ContentState.PUBLISHED,
        )

        asset = register_candidate_asset(
            actor=content_admin_user,
            model_id="full_body_ref",
            model_version="3.2.0",
            display_name="Full-Body Reference Model v3.2",
            anatomical_scope="full_body",
            asset_uri="https://cdn.preopvision.example/models/full_body_ref/3.2.0/model.glb",
            source_name="Z-Anatomy",
            source_url="https://github.com/Z-Anatomy/Models-of-human-anatomy",
            source_version_or_commit="v3.2",
            creator="Z-Anatomy",
            acquisition_date=date(2026, 11, 1),
            original_format="blend",
            published_format="glb",
            file_size=40_000_000,
            checksum="sha256:abcdef0123456789",
            license_identifier="CC-BY-SA-4.0",
            license_url="https://creativecommons.org/licenses/by-sa/4.0/",
            attribution_text="Z-Anatomy CC BY-SA 4.0",
            modification_summary="Optimized GLB",
            redistribution_notes="CC BY-SA 4.0",
            units_and_scale={"unit": "meter", "scale_factor": 1.0},
            coordinate_system={
                "up": "+Y",
                "forward": "+Z",
                "anatomical_orientation": "anterior_facing",
            },
            default_camera={
                "position": [0.0, 1.0, 2.8],
                "target": [0.0, 0.9, 0.0],
                "fov": 45,
                "near": 0.05,
                "far": 100.0,
            },
            bounds={"min": [-0.5, 0.0, -0.3], "max": [0.5, 1.8, 0.3]},
        )
        attach_and_validate_manifest(
            asset=asset,
            actor=content_admin_user,
            payload={
                "available_scene_nodes": ["node_liver_01"],
                "available_mesh_ids": ["mesh_liver_01", "mesh_liver_02"],
                "components": [
                    {
                        "anatomy_id": "liver",
                        "scene_node_ids": ["node_liver_01"],
                        "mesh_ids": ["mesh_liver_01", "mesh_liver_02"],
                        "laterality": "right",
                        "anatomical_system": "digestive",
                        "region": "abdomen",
                        "capability_flags": {
                            "selectable": True,
                            "highlightable": True,
                            "hideable": True,
                            "isolatable": True,
                            "opacity_adjustable": True,
                        },
                    },
                    {
                        # Text-only structure explicitly declaring all 3D controls false (TC-13)
                        "anatomy_id": "ligamentum_teres",
                        "scene_node_ids": [],
                        "mesh_ids": [],
                        "laterality": "midline",
                        "anatomical_system": "digestive",
                        "region": "abdomen",
                        "capability_flags": {
                            "selectable": False,
                            "highlightable": False,
                            "hideable": False,
                            "isolatable": False,
                            "opacity_adjustable": False,
                        },
                    },
                ],
                "visibility_groups": [
                    {
                        "name": "digestive_organs",
                        "component_ids": ["liver"],
                        "dependency_rules": {},
                    }
                ],
            },
        )
        approve_model_clinical_review(
            asset=asset,
            actor=content_admin_user,
            reviewer_name="Dr. Elena Rostova",
            review_date=date(2026, 11, 12),
        )
        mark_manual_interaction_tested(asset=asset, actor=content_admin_user)
        return publish_model_asset(asset=asset, actor=content_admin_user)

    def test_get_manifest_returns_srs_7_2_contract_and_capability_reasons(
        self, learner_user, published_model
    ):
        """SRS §7.2, §8.3, TC-13: Manifest exposes exact CDN asset_uri, components, and disabled reasons."""
        client = auth_client(learner_user)
        resp = client.get("/api/v1/models/full_body_ref/manifest")
        assert resp.status_code == 200
        data = resp.json()

        assert data["model_id"] == "full_body_ref"
        assert data["model_version"] == "3.2.0"
        assert data["asset_uri"].startswith("https://cdn.preopvision.example/")
        assert "units_and_scale" in data
        assert "coordinate_system" in data
        assert "default_camera" in data
        assert "bounds" in data
        assert "license_and_provenance" in data
        assert data["review_status"]["publication_status"] == "published"

        by_id = {c["anatomy_id"]: c for c in data["components"]}
        assert by_id["liver"]["capabilities"]["hideable"] is True
        assert by_id["liver"]["capabilities"]["isolatable"] is True
        assert by_id["liver"]["mesh_ids"] == ["mesh_liver_01", "mesh_liver_02"]

        # TC-13: text-only structure has hideable=False with explicit human-readable reason
        lig = by_id["ligamentum_teres"]
        assert lig["capabilities"]["hideable"] is False
        assert lig["capabilities"]["selectable"] is False
        assert "hideable" in lig["disabled_reasons"]

        # Structure detail endpoint also returns the validated component mapping
        detail_resp = client.get(
            "/api/v1/anatomy/structures/liver?model_id=full_body_ref&model_version=3.2.0"
        )
        assert detail_resp.status_code == 200
        assert len(detail_resp.json()["model_components"]) == 1
        assert detail_resp.json()["model_components"][0]["model_version"] == "3.2.0"

    def test_tc09_unmapped_mesh_resolution_never_assigns_anatomy_id(
        self, learner_user, published_model
    ):
        """FR-023, FR-024, TC-09: Unmapped mesh resolves to None, never guessed from mesh name."""
        client = auth_client(learner_user)

        mapped = client.get(
            "/api/v1/models/full_body_ref/resolve-mesh?version=3.2.0&mesh_id=mesh_liver_02"
        )
        assert mapped.status_code == 200
        assert mapped.json()["mapped"] is True
        assert mapped.json()["anatomy_id"] == "liver"

        # Even if the mesh name contains "liver", unmapped mesh MUST NOT resolve to liver!
        unmapped = client.get(
            "/api/v1/models/full_body_ref/resolve-mesh?version=3.2.0&mesh_id=liver_unmapped_mesh"
        )
        assert unmapped.status_code == 200
        assert unmapped.json()["mapped"] is False
        assert unmapped.json()["anatomy_id"] is None

    def test_admin_asset_intake_blocks_non_admins(self, learner_user, content_admin_user):
        """AC-11: Learners receive 403 on admin asset intake endpoints."""
        learner_client = auth_client(learner_user)
        assert learner_client.get("/api/v1/admin/models/").status_code == 403
        assert learner_client.post("/api/v1/admin/models/", {}, format="json").status_code == 403

        ca_client = auth_client(content_admin_user)
        assert ca_client.get("/api/v1/admin/models/").status_code == 200
