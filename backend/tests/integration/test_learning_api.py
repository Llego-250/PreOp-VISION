"""Integration tests for /api/v1/users/me/* (progress, bookmarks, notes, dashboard) and Educator APIs.

Traces to:
- SRS §8.3, §8.4: PUT/GET study-progress, GET/POST/DELETE bookmarks, GET/POST/PATCH/DELETE notes
- SRS §6.4 (newer published profile version notification)
- SRS §11.3 (notes hard-deleted when user account is deleted)
- Test Plan TC-18 (FR-043: 8/13 -> 62% persisted across sessions)
- Test Plan TC-19 (FR-044, AC-10: User B requests User A's note -> 403, zero data leaked)
- Test Plan TC-20 (FR-045: 5,001-char note rejected with NOTE_TOO_LONG & PII warning)
- SRS §3.1 (Educator recommendations & learner coverage without exposing private notes)
"""

from __future__ import annotations

from datetime import date

import pytest

from apps.accounts.models import EducatorLearnerLink
from apps.common.constants import ContentState
from tests.conftest import auth_client
from tests.unit.test_study import _setup_liver_and_model


@pytest.mark.integration
@pytest.mark.django_db
class TestLearningAPI:
    @pytest.fixture
    def published_liver_profile(self, content_admin_user):
        from apps.study.services import (
            create_study_profile,
            transition_study_profile_state,
        )

        liver, portal_vein, _, asset = _setup_liver_and_model(content_admin_user)
        profile = create_study_profile(
            actor=content_admin_user,
            structure=liver,
            model_asset=asset,
            learner_level="intermediate",
            references=[{"citation": "Gray's Anatomy 42nd ed."}],
        )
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
        return liver, portal_vein, asset, profile

    def test_tc18_study_progress_persists_8_of_13_as_62_percent_and_detects_newer_version(
        self, learner_user, second_learner_user, content_admin_user, published_liver_profile
    ):
        from apps.study.services import create_new_profile_version, transition_study_profile_state

        _, _, _, profile_v1 = published_liver_profile
        section_ids = [str(s.id) for s in profile_v1.sections.order_by("order")[:8]]

        client_a = auth_client(learner_user)
        # Even if client tries to pass another user's ID in payload, server MUST ignore it & scope to request.user
        put_resp = client_a.put(
            f"/api/v1/users/me/study-progress/{profile_v1.id}",
            {
                "user_id": str(second_learner_user.id),
                "profile_version": 1,
                "reviewed_section_ids": section_ids,
            },
            format="json",
        )
        assert put_resp.status_code == 200
        body = put_resp.json()
        assert body["reviewed"] == 8
        assert body["total"] == 13
        assert body["percent"] == 62
        assert body["coverage_label"] == "8 / 13"
        assert body["newer_version_available"] is False

        # Second learner has zero progress (no cross-user contamination)
        client_b = auth_client(second_learner_user)
        b_prog = client_b.get("/api/v1/users/me/study-progress")
        assert b_prog.status_code == 200
        assert b_prog.json()["results"] == []

        # Invalid section ID rejected with INVALID_SECTION_ID
        bad_sec = client_a.put(
            f"/api/v1/users/me/study-progress/{profile_v1.id}",
            {"reviewed_section_ids": ["00000000-0000-0000-0000-000000000000"]},
            format="json",
        )
        assert bad_sec.status_code == 400
        assert bad_sec.json()["error"]["code"] == "INVALID_SECTION_ID"

        # Publish v2 of Liver profile -> learner's v1 progress flags newer_version_available (§6.4)
        profile_v2 = create_new_profile_version(profile=profile_v1, actor=content_admin_user)
        transition_study_profile_state(
            profile=profile_v2,
            target_state=ContentState.IN_REVIEW,
            actor=content_admin_user,
            clinical_reviewer="Dr. Elena Rostova",
            review_date=date(2026, 11, 20),
        )
        transition_study_profile_state(
            profile=profile_v2, target_state=ContentState.APPROVED, actor=content_admin_user
        )
        transition_study_profile_state(
            profile=profile_v2, target_state=ContentState.PUBLISHED, actor=content_admin_user
        )

        get_prog = client_a.get("/api/v1/users/me/study-progress")
        assert get_prog.status_code == 200
        record = get_prog.json()["results"][0]
        assert record["profile_version"] == 1
        assert record["newer_version_available"] is True
        assert record["latest_published_version"] == 2

    def test_tc19_tc20_private_notes_access_control_5000_char_limit_and_hard_delete_on_account_delete(
        self, learner_user, second_learner_user, published_liver_profile
    ):
        from apps.learning.models import StudyNote

        liver, _, _, _ = published_liver_profile
        client_a = auth_client(learner_user)
        client_b = auth_client(second_learner_user)

        # User A creates a private note
        create_resp = client_a.post(
            "/api/v1/users/me/notes",
            {
                "structure_id": liver.id,
                "note_text": "Review bare area relations and hepatocystic triangle before session.",
            },
            format="json",
        )
        assert create_resp.status_code == 201
        note_id = create_resp.json()["id"]
        assert "patient-identifiable" in create_resp.json()["pii_warning"].lower()

        # TC-19: User B requests User A's note directly -> 403 Forbidden, zero note data leaked
        for method in ("get", "patch", "delete"):
            kwargs = {"data": {"note_text": "hack"}, "format": "json"} if method == "patch" else {}
            resp = getattr(client_b, method)(f"/api/v1/users/me/notes/{note_id}", **kwargs)
            assert resp.status_code == 403
            assert resp.json()["error"]["code"] == "FORBIDDEN_RESOURCE"
            assert "hepatocystic" not in resp.content.decode()

        # User B's list endpoint also NEVER contains User A's note
        list_b = client_b.get("/api/v1/users/me/notes")
        assert list_b.status_code == 200
        assert list_b.json()["results"] == []

        # TC-20: 5,001-char note rejected with NOTE_TOO_LONG and PII warning
        too_long = client_a.post(
            "/api/v1/users/me/notes",
            {"structure_id": liver.id, "note_text": "x" * 5001},
            format="json",
        )
        assert too_long.status_code == 400
        assert too_long.json()["error"]["code"] == "NOTE_TOO_LONG"
        assert "pii_warning" in too_long.json()["error"]["details"]

        # User A updates own note cleanly
        patch_a = client_a.patch(
            f"/api/v1/users/me/notes/{note_id}",
            {"note_text": "Updated plain-text revision note."},
            format="json",
        )
        assert patch_a.status_code == 200
        assert patch_a.json()["note_text"] == "Updated plain-text revision note."

        # §11.3: Deleting User A's account MUST hard-delete all their StudyNotes
        assert StudyNote.objects.filter(id=note_id).exists()
        del_account = client_a.delete("/api/v1/users/me/")
        assert del_account.status_code == 204
        assert not StudyNote.objects.filter(id=note_id).exists()

    def test_bookmarks_crud_and_cross_user_protection(
        self, learner_user, second_learner_user, published_liver_profile
    ):
        liver, portal_vein, _, _ = published_liver_profile
        client_a = auth_client(learner_user)
        client_b = auth_client(second_learner_user)

        created = client_a.post(
            "/api/v1/users/me/bookmarks",
            {"structure_id": liver.id},
            format="json",
        )
        assert created.status_code == 201
        bm_id = created.json()["id"]

        # Listing only shows User A's bookmarks
        assert len(client_a.get("/api/v1/users/me/bookmarks").json()["results"]) == 1
        assert len(client_b.get("/api/v1/users/me/bookmarks").json()["results"]) == 0

        # User B cannot delete User A's bookmark (403)
        assert client_b.delete(f"/api/v1/users/me/bookmarks/{bm_id}").status_code == 403

        # User A can delete own bookmark
        assert client_a.delete(f"/api/v1/users/me/bookmarks/{bm_id}").status_code == 204
        assert len(client_a.get("/api/v1/users/me/bookmarks").json()["results"]) == 0

    def test_educator_can_recommend_and_view_coverage_without_seeing_private_notes(
        self, educator_user, learner_user, published_liver_profile
    ):
        """SRS §3.1, 08-screen-flow.md, FR-044: Educator sees learner coverage only, never notes."""
        liver, _, _, profile = published_liver_profile
        EducatorLearnerLink.objects.create(educator=educator_user, learner=learner_user)

        # Learner records progress and writes a private note
        learner_client = auth_client(learner_user)
        sec_ids = [str(s.id) for s in profile.sections.order_by("order")[:4]]
        learner_client.put(
            f"/api/v1/users/me/study-progress/{profile.id}",
            {"reviewed_section_ids": sec_ids},
            format="json",
        )
        learner_client.post(
            "/api/v1/users/me/notes",
            {"structure_id": liver.id, "note_text": "Top secret private study note"},
            format="json",
        )

        # Learner cannot call educator endpoints (403)
        assert learner_client.get("/api/v1/educator/learners/coverage/").status_code == 403

        # Educator can recommend the published profile and inspect coverage
        edu_client = auth_client(educator_user)
        rec = edu_client.post(
            "/api/v1/educator/recommendations/",
            {
                "learner_id": str(learner_user.id),
                "study_profile_id": str(profile.id),
                "note": "Review before hepatobiliary seminar.",
            },
            format="json",
        )
        assert rec.status_code == 201

        cov_resp = edu_client.get("/api/v1/educator/learners/coverage/")
        assert cov_resp.status_code == 200
        assert "Top secret private study note" not in cov_resp.content.decode()
        learners = cov_resp.json()["results"]
        assert len(learners) == 1
        assert learners[0]["learner_email"] == learner_user.email
        assert learners[0]["progress"][0]["reviewed"] == 4
        assert learners[0]["progress"][0]["total"] == 13

        # Learner's dashboard shows the educator recommendation and coverage summary
        dash = learner_client.get("/api/v1/users/me/dashboard")
        assert dash.status_code == 200
        dash_data = dash.json()
        assert dash_data["summary"]["organs_studied"] == 1
        assert len(dash_data["recommendations"]) == 1
