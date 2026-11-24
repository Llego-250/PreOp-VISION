"""Integration tests for Anatomy Catalogue and Admin Anatomy APIs.

Traces to:
- SRS §8.3: GET /api/v1/anatomy/systems, /structures, /structures/{id}
- Test Plan TC-03 (FR-001 guest blocked unless enabled)
- Test Plan TC-05 (FR-006 synonym search, FR-007 unpublished excluded)
- Test Plan TC-06 (FR-008 search & tree yield same immutable anatomy ID)
- Test Plan TC-07 (FR-012 missing content shows 'Not provided in this content set')
- SRS FR-010, FR-013, FR-015, AC-06, AC-11
"""

from __future__ import annotations

from datetime import date

import pytest
from rest_framework.test import APIClient

from apps.common.constants import ContentState
from tests.conftest import auth_client


@pytest.mark.integration
@pytest.mark.django_db
class TestAnatomyCatalogueAPI:
    @pytest.fixture
    def seeded_catalogue(self):
        from apps.anatomy.models import (
            AnatomyStructure,
            AnatomySystem,
            RelationType,
            StructureRelation,
        )

        digestive = AnatomySystem.objects.create(
            id="digestive",
            name="Digestive system",
            description="Organs involved in digestion.",
            display_order=1,
            publication_status=ContentState.PUBLISHED,
        )
        draft_system = AnatomySystem.objects.create(
            id="endocrine_draft",
            name="Endocrine draft",
            display_order=2,
            publication_status=ContentState.DRAFT,
        )
        liver = AnatomyStructure.objects.create(
            id="liver",
            system=digestive,
            body_region="abdomen",
            structure_group="hepatobiliary",
            name="Liver",
            slug="liver",
            synonyms=["hepar"],
            description="Largest internal organ and gland.",
            location="Right upper quadrant beneath diaphragm.",
            function="Metabolism, bile production, detoxification.",
            review_state=ContentState.PUBLISHED,
            version=2,
            clinical_reviewer="Dr. Elena Rostova",
            review_date=date(2026, 11, 12),
        )
        right_lobe = AnatomyStructure.objects.create(
            id="liver_right_lobe",
            parent=liver,
            system=digestive,
            body_region="abdomen",
            structure_group="hepatobiliary",
            name="Right lobe of liver",
            slug="liver-right-lobe",
            synonyms=["lobus hepatis dexter"],
            description="",  # Deliberately empty to verify FR-012 fallback!
            location="",
            function="",
            review_state=ContentState.PUBLISHED,
            version=1,
            clinical_reviewer="Dr. Elena Rostova",
            review_date=date(2026, 11, 12),
        )
        portal_vein = AnatomyStructure.objects.create(
            id="hepatic_portal_vein",
            system=digestive,
            body_region="abdomen",
            structure_group="portal_venous",
            name="Hepatic portal vein",
            slug="hepatic-portal-vein",
            synonyms=["portal vein", "vena portae"],
            description="Main venous inflow to the liver.",
            location="Posterior to the neck of the pancreas.",
            function="Delivers nutrient-rich venous blood to hepatic sinusoids.",
            review_state=ContentState.PUBLISHED,
            version=1,
            clinical_reviewer="Dr. Elena Rostova",
            review_date=date(2026, 11, 12),
        )
        draft_organ = AnatomyStructure.objects.create(
            id="secret_draft_organ",
            system=digestive,
            body_region="abdomen",
            name="Secret Draft Portal Organ",
            slug="secret-draft-portal-organ",
            synonyms=["portal vein"],
            review_state=ContentState.DRAFT,
            version=1,
        )
        StructureRelation.objects.create(
            source=portal_vein,
            target=liver,
            relation_type=RelationType.SUPPLIES,
        )
        StructureRelation.objects.create(
            source=liver,
            target=draft_organ,
            relation_type=RelationType.ADJACENT_TO,
        )
        return {
            "digestive": digestive,
            "draft_system": draft_system,
            "liver": liver,
            "right_lobe": right_lobe,
            "portal_vein": portal_vein,
            "draft_organ": draft_organ,
        }

    def test_tc03_guest_blocked_unless_explicitly_enabled(self, seeded_catalogue, settings):
        anon = APIClient()

        settings.PREOP_ALLOW_GUEST_ACCESS = False
        assert anon.get("/api/v1/anatomy/systems").status_code == 401
        assert anon.get("/api/v1/anatomy/structures").status_code == 401

        settings.PREOP_ALLOW_GUEST_ACCESS = True
        resp = anon.get("/api/v1/anatomy/systems")
        assert resp.status_code == 200
        ids = [item["id"] for item in resp.json()["results"]]
        assert ids == ["digestive"]  # draft_system excluded

    def test_tc05_search_by_synonym_and_exclude_unpublished(self, learner_user, seeded_catalogue):
        client = auth_client(learner_user)

        resp = client.get("/api/v1/anatomy/structures?search=portal+vein")
        assert resp.status_code == 200
        results = resp.json()["results"]
        assert [item["id"] for item in results] == ["hepatic_portal_vein"]

        # Trying to pass ?status=draft as learner MUST STILL exclude draft records (FR-007)
        sneaky = client.get("/api/v1/anatomy/structures?status=draft")
        assert sneaky.status_code == 200
        returned_ids = {item["id"] for item in sneaky.json()["results"]}
        assert "secret_draft_organ" not in returned_ids

    def test_tc06_tc07_detail_and_tree_share_anatomy_id_and_fr012_fallback(
        self, learner_user, seeded_catalogue
    ):
        client = auth_client(learner_user)

        # Detail for Liver includes review metadata, published relations only, and children
        liver_resp = client.get("/api/v1/anatomy/structures/liver")
        assert liver_resp.status_code == 200
        liver_data = liver_resp.json()
        assert liver_data["id"] == "liver"
        assert liver_data["version"] == 2
        assert liver_data["clinical_reviewer"] == "Dr. Elena Rostova"
        assert liver_data["review_date"] == "2026-11-12"
        # Draft related structure must NOT leak
        related_ids = [r["target_id"] for r in liver_data["related_structures"]]
        assert "secret_draft_organ" not in related_ids
        assert any(
            r["source_id"] == "hepatic_portal_vein" for r in liver_data["incoming_relations"]
        )

        # Tree returns the exact same immutable anatomy ID (TC-06 / FR-008)
        tree_resp = client.get("/api/v1/anatomy/tree")
        assert tree_resp.status_code == 200
        digestive_node = tree_resp.json()["systems"][0]
        liver_tree_node = next(n for n in digestive_node["structures"] if n["id"] == "liver")
        assert liver_tree_node["children"][0]["id"] == "liver_right_lobe"

        # Empty fields return FR-012 fallback string (TC-07)
        lobe_resp = client.get("/api/v1/anatomy/structures/liver_right_lobe")
        assert lobe_resp.status_code == 200
        lobe_data = lobe_resp.json()
        assert lobe_data["description"] == "Not provided in this content set"
        assert lobe_data["location"] == "Not provided in this content set"
        assert lobe_data["function"] == "Not provided in this content set"

        # Unpublished structure direct lookup returns 404 to learners
        assert client.get("/api/v1/anatomy/structures/secret_draft_organ").status_code == 404

    def test_admin_anatomy_endpoints_require_content_admin_and_enforce_immutability(
        self, learner_user, content_admin_user, seeded_catalogue
    ):
        # Learner gets 403 (AC-11)
        learner_client = auth_client(learner_user)
        assert (
            learner_client.post(
                "/api/v1/admin/anatomy/structures/",
                {"id": "stomach", "system": "digestive", "name": "Stomach", "slug": "stomach"},
                format="json",
            ).status_code
            == 403
        )

        # Content Admin can create, transition, and version; cannot mutate published in place
        ca_client = auth_client(content_admin_user)
        create_resp = ca_client.post(
            "/api/v1/admin/anatomy/structures/",
            {
                "id": "stomach",
                "system": "digestive",
                "body_region": "abdomen",
                "structure_group": "upper_gi",
                "name": "Stomach",
                "slug": "stomach",
                "synonyms": ["gaster"],
                "description": "J-shaped dilated segment of the GI tract.",
                "location": "Epigastrium and left hypochondrium.",
                "function": "Mechanical and chemical digestion.",
            },
            format="json",
        )
        assert create_resp.status_code == 201
        assert create_resp.json()["review_state"] == "draft"

        # Published 'liver' rejects direct PATCH (409 IMMUTABLE_PUBLISHED_CONTENT)
        patch_pub = ca_client.patch(
            "/api/v1/admin/anatomy/structures/liver/",
            {"description": "Overwrite attempt"},
            format="json",
        )
        assert patch_pub.status_code == 409
        assert patch_pub.json()["error"]["code"] == "IMMUTABLE_PUBLISHED_CONTENT"

        # Creating a new version draft succeeds cleanly
        new_ver = ca_client.post(
            "/api/v1/admin/anatomy/structures/liver/new-version/",
            {"description": "Updated liver text v3 draft"},
            format="json",
        )
        assert new_ver.status_code == 201
        assert new_ver.json()["version"] == 3
        assert new_ver.json()["review_state"] == "draft"
