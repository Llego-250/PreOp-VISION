"""Integration tests verifying 100% contract alignment with frontend/src/api/schemas.ts.

Ensures every endpoint called by frontend/src/api/endpoints.ts returns exact
snake_case fields that camelize cleanly to pass frontend Zod schemas without mocking.
"""

from __future__ import annotations

import pytest
from django.core.management import call_command

from tests.conftest import auth_client


@pytest.mark.integration
@pytest.mark.django_db
class TestFrontendBackendContractIntegration:
    def test_meta_includes_content_set_version(self):
        from rest_framework.test import APIClient

        resp = APIClient().get("/api/v1/meta/")
        assert resp.status_code == 200
        data = resp.json()
        assert data["content_set_version"] == "2.1"
        assert data["max_note_length"] == 5000

    def test_full_seeded_frontend_api_contract_against_live_django(self):
        """Seed unified dataset and verify every endpoint in frontend/src/api/endpoints.ts."""
        from apps.accounts.models import User

        call_command("seed_preop_data")
        demo_user = User.objects.get(email="learner@example.org")
        client = auth_client(demo_user)

        # 1. Anatomy systems, structures, detail, tree, and glossary terms
        systems_resp = client.get("/api/v1/anatomy/systems/?page_size=100")
        assert systems_resp.status_code == 200
        sys_ids = [s["id"] for s in systems_resp.json()["results"]]
        assert {
            "cardiovascular",
            "respiratory",
            "digestive",
            "urinary",
            "nervous",
            "musculoskeletal",
        } <= set(sys_ids)

        # Synonym search returns hyphenated hepatic-portal-vein matching GLB manifest
        syn_resp = client.get("/api/v1/anatomy/structures/?search=portal+vein")
        assert syn_resp.status_code == 200
        assert "hepatic-portal-vein" in [s["id"] for s in syn_resp.json()["results"]]

        # Glossary terms endpoint for Learn page
        terms_resp = client.get("/api/v1/anatomy/terms/?structure=liver")
        assert terms_resp.status_code == 200
        terms = terms_resp.json()
        assert isinstance(terms, list)
        assert len(terms) >= 5
        assert {"term", "definition", "structure_id"} <= set(terms[0].keys())

        # 2. Default 3D model manifest: Open Anatomy 3D (the generated placeholder is retired)
        from apps.assets.open_anatomy import load_spec

        spec = load_spec()
        manifest_resp = client.get("/api/v1/models/open-anatomy-3d-male/manifest/")
        assert manifest_resp.status_code == 200
        manifest = manifest_resp.json()
        assert manifest["model_id"] == spec["model_id"]
        assert manifest["model_version"] == spec["model_version"]
        assert manifest["asset_uri"] == spec["asset_uri"]
        assert len(manifest["components"]) == len(spec["components"]) >= 20
        assert client.get("/api/v1/models/fullbody-ref/manifest/").status_code == 404

        # 3. Study profiles & detail with rich blocks, overview, layers, presets, surroundings, tours
        profiles_resp = client.get("/api/v1/study-profiles/?page_size=100")
        assert profiles_resp.status_code == 200
        profiles = profiles_resp.json()["results"]
        liver_summary = next(p for p in profiles if p["structure_id"] == "liver")
        for required_key in (
            "id",
            "structure_id",
            "structure_name",
            "system_id",
            "system_name",
            "title",
            "version",
            "content_version",
            "model_id",
            "model_version",
            "learner_level",
            "estimated_minutes",
            "section_count",
            "clinical_reviewer",
            "review_date",
        ):
            assert required_key in liver_summary, f"Missing summary key {required_key}"

        detail_resp = client.get(f"/api/v1/study-profiles/{liver_summary['id']}/")
        assert detail_resp.status_code == 200
        detail = detail_resp.json()
        assert len(detail["sections"]) == 13
        assert detail["sections"][0]["status"] == "approved"
        assert len(detail["sections"][0]["blocks"]) >= 1
        assert detail["sections"][4]["view_preset_id"] is not None
        assert len(detail["presets"]) >= 6
        assert all(
            isinstance(op, dict) and 0.1 <= op["opacity"] <= 1.0
            for preset in detail["presets"]
            for op in preset["opacity"]
        )
        assert len(detail["layers"]) >= 5
        assert len(detail["surroundings"]) >= 3
        assert len(detail["tour_ids"]) >= 1
        assert "functions" in detail["overview"]
        assert "location" in detail["overview"]

        # 4. Guided tours & learning resources
        tours_resp = client.get("/api/v1/tours/?structure=liver&page_size=100")
        assert tours_resp.status_code == 200
        tour_summary = tours_resp.json()["results"][0]
        assert "headline" in tour_summary
        assert "estimated_minutes" in tour_summary
        assert tour_summary["step_count"] == 8

        tour_detail = client.get(f"/api/v1/tours/{tour_summary['id']}/").json()
        assert len(tour_detail["steps"]) == 8
        assert len(tour_detail["presets"]) >= 1
        assert "view_preset_id" in tour_detail["steps"][0]

        resources_resp = client.get("/api/v1/learning-resources/?page_size=100")
        assert resources_resp.status_code == 200
        assert len(resources_resp.json()["results"]) >= 5

        # 5. /users/me/study-progress paginated shape + latest_profile_version + last_opened_at
        prog_resp = client.get("/api/v1/users/me/study-progress/?page_size=100")
        assert prog_resp.status_code == 200
        prog_body = prog_resp.json()
        assert {"count", "next", "previous", "results"} <= set(prog_body.keys())
        assert prog_body["count"] >= 2
        liver_prog = next(p for p in prog_body["results"] if p["structure_id"] == "liver")
        assert liver_prog["reviewed"] == 8
        assert liver_prog["total"] == 13
        assert liver_prog["percent"] == 62
        assert "latest_profile_version" in liver_prog
        assert "last_opened_at" in liver_prog

        # 6. /users/me/notes accepts & returns `text` (frontend) as well as `note_text` (backend)
        note_create = client.post(
            "/api/v1/users/me/notes/",
            {"structure_id": "liver", "text": "Frontend integration plain text note."},
            format="json",
        )
        assert note_create.status_code == 201
        created_note = note_create.json()
        assert created_note["text"] == "Frontend integration plain text note."
        assert created_note["note_text"] == "Frontend integration plain text note."

        note_patch = client.patch(
            f"/api/v1/users/me/notes/{created_note['id']}/",
            {"text": "Updated via frontend text field."},
            format="json",
        )
        assert note_patch.status_code == 200
        assert note_patch.json()["text"] == "Updated via frontend text field."

        # 7. /users/me/activity, /users/me/study-time, /users/me/recommendations
        act_resp = client.get("/api/v1/users/me/activity/?page_size=50")
        assert act_resp.status_code == 200
        assert act_resp.json()["count"] >= 1
        assert {"id", "kind", "title", "detail", "occurred_at", "target"} <= set(
            act_resp.json()["results"][0].keys()
        )

        # Marking a section reviewed appends an activity entry, and DELETE clears user's activity
        sec9 = detail["sections"][8]["id"]
        save_prog = client.put(
            f"/api/v1/users/me/study-progress/{liver_summary['id']}/",
            {
                "profile_version": liver_summary["version"],
                "reviewed_section_ids": [*liver_prog["reviewed_section_ids"], sec9],
            },
            format="json",
        )
        assert save_prog.status_code == 200
        assert save_prog.json()["reviewed"] == 9
        assert client.delete("/api/v1/users/me/activity/").status_code == 204
        assert client.get("/api/v1/users/me/activity/").json()["count"] == 0

        time_resp = client.get("/api/v1/users/me/study-time/?range=week")
        assert time_resp.status_code == 200
        time_body = time_resp.json()
        assert len(time_body["days"]) == 7
        assert time_body["total_minutes"] > 0

        rec_resp = client.get("/api/v1/users/me/recommendations/")
        assert rec_resp.status_code == 200
        recs = rec_resp.json()
        assert isinstance(recs, list)
        assert len(recs) >= 1
        assert {"id", "kind", "target_id", "structure_id", "title", "meta"} <= set(recs[0].keys())
