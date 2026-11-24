"""Integration tests for governance review and audit log admin APIs.

Traces to:
- SRS §8.2, §11.1, §11.2, AC-11 (non-admins get 403 on admin endpoints)
"""

from __future__ import annotations

import pytest

from tests.conftest import auth_client


@pytest.mark.integration
@pytest.mark.django_db
class TestGovernanceAPI:
    def test_non_admins_get_403_on_reviews_and_audit_endpoints(
        self, learner_user, clinician_user, educator_user
    ):
        for user in (learner_user, clinician_user, educator_user):
            client = auth_client(user)
            assert client.get("/api/v1/admin/audit-events/").status_code == 403
            assert client.get("/api/v1/admin/reviews/").status_code == 403
            assert (
                client.post(
                    "/api/v1/admin/reviews/",
                    {
                        "content_ref": "anatomy_structure:liver:v1",
                        "entity_type": "anatomy_structure",
                        "entity_id": "liver",
                        "reviewer_name": "Unauthorized",
                        "review_kind": "clinical",
                        "review_date": "2026-11-12",
                        "decision": "approved",
                    },
                    format="json",
                ).status_code
                == 403
            )

    def test_content_admin_can_record_review_and_admins_can_read_audit_events(
        self, content_admin_user, system_admin_user
    ):
        ca_client = auth_client(content_admin_user)
        create_resp = ca_client.post(
            "/api/v1/admin/reviews/",
            {
                "content_ref": "anatomy_structure:liver:v1",
                "entity_type": "anatomy_structure",
                "entity_id": "liver",
                "reviewer_name": "Dr. Elena Rostova",
                "review_kind": "clinical",
                "review_date": "2026-11-12",
                "decision": "approved",
                "notes": "Verified anatomical landmarks and terminology.",
            },
            format="json",
        )
        assert create_resp.status_code == 201
        assert create_resp.json()["decision"] == "approved"

        # Audit event was automatically created and is readable by both admins
        for admin_user in (content_admin_user, system_admin_user):
            client = auth_client(admin_user)
            audit_resp = client.get("/api/v1/admin/audit-events/")
            assert audit_resp.status_code == 200
            results = audit_resp.json()["results"]
            assert any(e["action"] == "content_review.recorded" for e in results)
