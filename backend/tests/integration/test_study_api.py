"""Integration tests for Study Profiles and Guided Tours APIs.

Traces to:
- SRS §8.3: GET /api/v1/study-profiles, /study-profiles/{id}, /tours?structure=, /tours/{id}
- Test Plan TC-07 (FR-012 empty sections return 'Not provided in this content set')
- Test Plan TC-14 (FR-036, FR-037 13 sections in fixed order)
- Test Plan TC-15 (FR-038, FR-039 mapped chips highlight in 3D, unmapped stay text-only)
- Test Plan TC-16 (FR-040 section view preset payload)
- Test Plan TC-17 (FR-041 8-step tour in order, no score)
- Test Plan TC-21 (FR-046, FR-047 surgical anatomy metadata + older model version disables 3D with reason while text stays readable)
- SRS AC-11 (non-admins get 403 on admin study endpoints)
"""

from __future__ import annotations

from datetime import date

import pytest

from apps.common.constants import ContentState
from tests.conftest import auth_client
from tests.unit.test_study import _setup_liver_and_model


@pytest.mark.integration
@pytest.mark.django_db
class TestStudyProfileAndTourAPI:
    @pytest.fixture
    def published_study_fixture(self, content_admin_user):
        from apps.study.constants import StudySectionType
        from apps.study.services import (
            add_tour_step,
            create_guided_tour,
            create_study_profile,
            create_view_preset,
            transition_guided_tour_state,
            transition_study_profile_state,
            upsert_study_section,
        )

        liver, portal_vein, unmapped_nerve, asset = _setup_liver_and_model(content_admin_user)

        preset = create_view_preset(
            actor=content_admin_user,
            name="Portal triad",
            model_asset=asset,
            camera={"position": [0.2, 0.95, 1.1], "target": [0.0, 0.9, 0.0]},
            visible_ids=["liver", "hepatic_portal_vein"],
            isolated_group="portal_triad_group",
            opacity_by_component={"liver": 40, "hepatic_portal_vein": 100},
        )

        profile = create_study_profile(
            actor=content_admin_user,
            structure=liver,
            model_asset=asset,
            learner_level="intermediate",
            estimated_study_minutes=60,
            references=[{"citation": "Gray's Anatomy, 42nd ed.", "accessed": "2026-11-12"}],
        )
        upsert_study_section(
            profile=profile,
            section_type=StudySectionType.OVERVIEW,
            body_text="The liver is the largest internal organ.",
            linked_structure_ids=["liver"],
            actor=content_admin_user,
        )
        upsert_study_section(
            profile=profile,
            section_type=StudySectionType.ARTERIAL_SUPPLY,
            body_text="Dual blood supply via proper hepatic artery and portal vein; accompanied by hepatic plexus.",
            linked_structure_ids=[portal_vein.id, unmapped_nerve.id],
            view_preset=preset,
            actor=content_admin_user,
        )
        upsert_study_section(
            profile=profile,
            section_type=StudySectionType.SURGICAL_ANATOMY_NOTES,
            body_text="Generic hepatocystic triangle landmarks and structures at risk (educational only).",
            linked_structure_ids=["liver", portal_vein.id],
            actor=content_admin_user,
        )
        # Note: other sections intentionally left blank to test FR-012 / TC-07!
        transition_study_profile_state(
            profile=profile,
            target_state=ContentState.IN_REVIEW,
            actor=content_admin_user,
            clinical_reviewer="Dr. Elena Rostova",
            review_date=date(2026, 11, 12),
        )
        transition_study_profile_state(
            profile=profile, target_state=ContentState.APPROVED, actor=content_admin_user
        )
        transition_study_profile_state(
            profile=profile, target_state=ContentState.PUBLISHED, actor=content_admin_user
        )

        # Draft profile on another organ / version MUST be excluded from learner listing (FR-047)
        draft_profile = create_study_profile(
            actor=content_admin_user,
            structure=portal_vein,
            model_asset=asset,
            learner_level="advanced",
        )

        # Published 8-step guided tour (TC-17)
        tour = create_guided_tour(
            actor=content_admin_user,
            profile=profile,
            title="Hepatobiliary Walkthrough",
            description="8-step orientation around the liver and portal triad.",
        )
        for i in range(1, 9):
            add_tour_step(
                tour=tour,
                order=i,
                title=f"Step {i}",
                text=f"Step {i} anatomical guidance.",
                target_ids=[portal_vein.id if i == 2 else "liver"],
                view_preset=preset if i == 2 else None,
                actor=content_admin_user,
            )
        transition_guided_tour_state(
            tour=tour,
            target_state=ContentState.IN_REVIEW,
            actor=content_admin_user,
            clinical_reviewer="Dr. Elena Rostova",
            review_date=date(2026, 11, 12),
        )
        transition_guided_tour_state(
            tour=tour, target_state=ContentState.APPROVED, actor=content_admin_user
        )
        transition_guided_tour_state(
            tour=tour, target_state=ContentState.PUBLISHED, actor=content_admin_user
        )

        return {
            "liver": liver,
            "portal_vein": portal_vein,
            "unmapped_nerve": unmapped_nerve,
            "asset": asset,
            "preset": preset,
            "profile": profile,
            "draft_profile": draft_profile,
            "tour": tour,
        }

    def test_tc14_tc07_tc15_tc16_study_profile_returns_13_ordered_sections_chips_and_presets(
        self, learner_user, published_study_fixture
    ):
        client = auth_client(learner_user)
        profile = published_study_fixture["profile"]
        draft_profile = published_study_fixture["draft_profile"]

        # List excludes draft profiles (FR-047)
        list_resp = client.get("/api/v1/study-profiles?model_id=abdomen_ref&model_version=3.2.0")
        assert list_resp.status_code == 200
        ids = [p["id"] for p in list_resp.json()["results"]]
        assert str(profile.id) in ids
        assert str(draft_profile.id) not in ids

        # Detail returns all 13 sections in fixed order (TC-14)
        detail = client.get(
            f"/api/v1/study-profiles/{profile.id}?model_id=abdomen_ref&model_version=3.2.0"
        )
        assert detail.status_code == 200
        data = detail.json()
        assert data["model_compatibility"]["is_compatible"] is True
        sections = data["sections"]
        assert len(sections) == 13
        assert [s["order"] for s in sections] == list(range(1, 14))
        assert sections[0]["section_type"] == "overview"
        assert sections[10]["section_type"] == "surgical_anatomy_notes"
        assert sections[12]["section_type"] == "references"

        # Empty section returns FR-012 fallback (TC-07)
        location_section = sections[1]
        assert location_section["is_provided"] is False
        assert location_section["body_text"] == "Not provided in this content set"

        # Arterial supply section resolves mapped vs unmapped structure chips (TC-15) & Portal triad preset (TC-16)
        arterial = sections[4]
        assert arterial["section_type"] == "arterial_supply"
        assert arterial["view_preset"]["name"] == "Portal triad"
        assert arterial["view_preset_enabled"] is True
        chips = {c["anatomy_id"]: c for c in arterial["linked_structures"]}
        assert chips["hepatic_portal_vein"]["mapped_3d"] is True
        assert chips["hepatic_plexus"]["mapped_3d"] is False
        assert (
            chips["hepatic_plexus"]["unavailable_reason"] == "Not separately modelled in this asset"
        )

        # Draft profile direct access returns 404
        assert client.get(f"/api/v1/study-profiles/{draft_profile.id}").status_code == 404

    def test_tc21_older_model_version_disables_3d_steps_with_reason_while_text_stays_readable(
        self, learner_user, published_study_fixture
    ):
        """FR-046, FR-047, TC-21: Surgical anatomy metadata + incompatible model version disables 3D with reason."""
        client = auth_client(learner_user)
        profile = published_study_fixture["profile"]
        tour = published_study_fixture["tour"]

        resp = client.get(
            f"/api/v1/study-profiles/{profile.id}?model_id=abdomen_ref&model_version=2.0.0"
        )
        assert resp.status_code == 200
        data = resp.json()
        assert data["model_compatibility"]["is_compatible"] is False
        assert "3.2.0" in data["model_compatibility"]["disabled_reason"]

        # Section 11 (Surgical anatomy notes) stays readable & carries clinical governance metadata + notice (FR-046, AC-13)
        surgical = data["sections"][10]
        assert "hepatocystic" in surgical["body_text"]
        assert surgical["governance_notice"]["clinical_reviewer"] == "Dr. Elena Rostova"
        assert surgical["governance_notice"]["review_date"] == "2026-11-12"
        assert surgical["governance_notice"]["content_version"] == 1
        assert (
            "Generic reference anatomy" in surgical["governance_notice"]["educational_use_notice"]
        )

        # View preset disabled due to model version mismatch
        arterial = data["sections"][4]
        assert arterial["view_preset_enabled"] is False
        assert arterial["view_preset_disabled_reason"] is not None

        # Tour steps also mark 3D incompatible with reason while step text stays readable
        tour_resp = client.get(f"/api/v1/tours/{tour.id}?model_id=abdomen_ref&model_version=2.0.0")
        assert tour_resp.status_code == 200
        t_data = tour_resp.json()
        assert len(t_data["steps"]) == 8
        assert t_data["steps"][0]["is_3d_compatible"] is False
        assert t_data["steps"][0]["disabled_reason"] is not None
        assert "Step 1 anatomical guidance" in t_data["steps"][0]["text"]

    def test_tc17_guided_tour_endpoint_returns_ordered_unscored_steps(
        self, learner_user, published_study_fixture
    ):
        client = auth_client(learner_user)
        tour = published_study_fixture["tour"]

        list_resp = client.get("/api/v1/tours?structure=liver")
        assert list_resp.status_code == 200
        assert [t["id"] for t in list_resp.json()["results"]] == [str(tour.id)]

        detail_resp = client.get(
            f"/api/v1/tours/{tour.id}?model_id=abdomen_ref&model_version=3.2.0"
        )
        assert detail_resp.status_code == 200
        data = detail_resp.json()
        assert len(data["steps"]) == 8
        assert [s["order"] for s in data["steps"]] == list(range(1, 9))
        assert data["steps"][1]["view_preset"]["name"] == "Portal triad"
        assert data["steps"][1]["is_3d_compatible"] is True
        assert "score" not in data

    def test_admin_study_endpoints_restricted_to_content_admin(
        self, learner_user, content_admin_user, published_study_fixture
    ):
        learner_client = auth_client(learner_user)
        assert (
            learner_client.post("/api/v1/admin/study-profiles/", {}, format="json").status_code
            == 403
        )
        assert learner_client.post("/api/v1/admin/tours/", {}, format="json").status_code == 403

        ca_client = auth_client(content_admin_user)
        assert ca_client.get("/api/v1/admin/study-profiles/").status_code == 200
