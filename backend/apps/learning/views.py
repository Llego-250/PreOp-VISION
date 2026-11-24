"""API views for /api/v1/users/me/* (progress, bookmarks, notes, dashboard) and Educator APIs."""

from __future__ import annotations

from drf_spectacular.utils import OpenApiParameter, extend_schema
from rest_framework import generics, status
from rest_framework.permissions import IsAuthenticated
from rest_framework.request import Request
from rest_framework.response import Response
from rest_framework.views import APIView

from apps.accounts.permissions import IsEducator
from apps.common.constants import PII_NOTE_WARNING
from apps.learning.models import Bookmark, StudyNote, UserActivity
from apps.learning.selectors import (
    get_educator_learners_coverage,
    get_user_dashboard_payload,
    get_user_recommendations_payload,
    get_user_study_progress_payload,
    get_user_study_time_payload,
    serialize_progress_record,
)
from apps.learning.serializers import (
    BookmarkCreateSerializer,
    BookmarkSerializer,
    EducatorRecommendationCreateSerializer,
    StudyNoteCreateSerializer,
    StudyNoteSerializer,
    StudyNoteUpdateSerializer,
    StudyProgressUpsertSerializer,
    UserActivitySerializer,
)
from apps.learning.services import (
    create_bookmark,
    create_study_note,
    delete_bookmark,
    delete_study_note,
    get_owned_note_or_forbid,
    update_study_note,
    upsert_study_progress,
)
from apps.study.models import EducatorRecommendation
from apps.study.services import create_educator_recommendation


class UserStudyProgressListView(APIView):
    """GET /api/v1/users/me/study-progress — authenticated user's coverage across organs (SRS §8.3)."""

    permission_classes = [IsAuthenticated]

    @extend_schema(tags=["Learning"])
    def get(self, request: Request) -> Response:
        return Response(get_user_study_progress_payload(request.user))


class UserStudyProgressUpsertView(APIView):
    """PUT /api/v1/users/me/study-progress/{profile_id} — record reviewed sections (FR-043, TC-18)."""

    permission_classes = [IsAuthenticated]
    throttle_scope = "writes"

    @extend_schema(request=StudyProgressUpsertSerializer, tags=["Learning"])
    def put(self, request: Request, profile_id: str) -> Response:
        serializer = StudyProgressUpsertSerializer(data=request.data)
        serializer.is_valid(raise_exception=True)
        data = serializer.validated_data
        progress = upsert_study_progress(
            user=request.user,
            profile_id=profile_id,
            reviewed_section_ids=data.get("reviewed_section_ids", []),
            profile_version=data.get("profile_version"),
        )
        return Response(serialize_progress_record(progress), status=status.HTTP_200_OK)


class UserBookmarkListCreateView(generics.ListCreateAPIView):
    """GET/POST /api/v1/users/me/bookmarks — manage current user's bookmarks (SRS §8.3, FR-044)."""

    permission_classes = [IsAuthenticated]
    serializer_class = BookmarkSerializer
    throttle_scope = "writes"

    def get_queryset(self):
        qs = Bookmark.objects.filter(user=self.request.user).select_related(
            "structure", "structure__system"
        )
        system = self.request.query_params.get("system")
        if system:
            qs = qs.filter(structure__system_id=system)
        return qs

    @extend_schema(
        request=BookmarkCreateSerializer,
        responses={201: BookmarkSerializer},
        tags=["Learning"],
    )
    def post(self, request: Request, *args, **kwargs) -> Response:
        serializer = BookmarkCreateSerializer(data=request.data)
        serializer.is_valid(raise_exception=True)
        bookmark = create_bookmark(
            user=request.user,
            structure_id=serializer.validated_data["structure_id"],
        )
        return Response(BookmarkSerializer(bookmark).data, status=status.HTTP_201_CREATED)

    @extend_schema(
        parameters=[OpenApiParameter("structure_id", str)],
        responses={204: None},
        tags=["Learning"],
    )
    def delete(self, request: Request) -> Response:
        structure_id = request.query_params.get("structure_id")
        if structure_id:
            Bookmark.objects.filter(user=request.user, structure_id=structure_id).delete()
        return Response(status=status.HTTP_204_NO_CONTENT)


class UserBookmarkDeleteView(APIView):
    """DELETE /api/v1/users/me/bookmarks/{bookmark_id} — user-scoped delete (403 on foreign owner)."""

    permission_classes = [IsAuthenticated]
    throttle_scope = "writes"

    @extend_schema(responses={204: None}, tags=["Learning"])
    def delete(self, request: Request, bookmark_id: str) -> Response:
        delete_bookmark(user=request.user, bookmark_id=bookmark_id)
        return Response(status=status.HTTP_204_NO_CONTENT)


class UserStudyNoteListCreateView(generics.ListCreateAPIView):
    """GET/POST /api/v1/users/me/notes — manage current user's private plain-text notes (FR-044/045)."""

    permission_classes = [IsAuthenticated]
    serializer_class = StudyNoteSerializer
    throttle_scope = "writes"

    def get_queryset(self):
        qs = StudyNote.objects.filter(user=self.request.user).select_related(
            "structure", "structure__system"
        )
        structure_id = self.request.query_params.get("structure")
        if structure_id:
            qs = qs.filter(structure_id=structure_id)
        return qs

    @extend_schema(
        request=StudyNoteCreateSerializer,
        responses={201: StudyNoteSerializer},
        tags=["Learning"],
    )
    def post(self, request: Request, *args, **kwargs) -> Response:
        serializer = StudyNoteCreateSerializer(data=request.data)
        serializer.is_valid(raise_exception=True)
        data = serializer.validated_data
        note = create_study_note(
            user=request.user,
            structure_id=data["structure_id"],
            note_text=data["resolved_text"],
        )
        return Response(StudyNoteSerializer(note).data, status=status.HTTP_201_CREATED)


class UserStudyNoteDetailView(APIView):
    """GET/PATCH/DELETE /api/v1/users/me/notes/{note_id} — strictly owner-scoped (403 on foreign user, TC-19)."""

    permission_classes = [IsAuthenticated]
    throttle_scope = "writes"

    @extend_schema(responses={200: StudyNoteSerializer}, tags=["Learning"])
    def get(self, request: Request, note_id: str) -> Response:
        note = get_owned_note_or_forbid(user=request.user, note_id=note_id)
        return Response(StudyNoteSerializer(note).data)

    @extend_schema(
        request=StudyNoteUpdateSerializer,
        responses={200: StudyNoteSerializer},
        tags=["Learning"],
    )
    def patch(self, request: Request, note_id: str) -> Response:
        serializer = StudyNoteUpdateSerializer(data=request.data)
        serializer.is_valid(raise_exception=True)
        note = update_study_note(
            user=request.user,
            note_id=note_id,
            note_text=serializer.validated_data["resolved_text"],
        )
        return Response(StudyNoteSerializer(note).data)

    @extend_schema(responses={204: None}, tags=["Learning"])
    def delete(self, request: Request, note_id: str) -> Response:
        delete_study_note(user=request.user, note_id=note_id)
        return Response(status=status.HTTP_204_NO_CONTENT)


class UserStudyNoteExportView(APIView):
    """GET /api/v1/users/me/notes/export — export authenticated user's own plain-text notes (Profile UI)."""

    permission_classes = [IsAuthenticated]

    @extend_schema(tags=["Learning"])
    def get(self, request: Request) -> Response:
        notes = StudyNote.objects.filter(user=request.user).select_related("structure")
        return Response(
            {
                "pii_warning": PII_NOTE_WARNING,
                "count": notes.count(),
                "notes": StudyNoteSerializer(notes, many=True).data,
            }
        )


class UserDashboardView(APIView):
    """GET /api/v1/users/me/dashboard — learner/clinician summary, recent organs, recommendations."""

    permission_classes = [IsAuthenticated]

    @extend_schema(tags=["Learning"])
    def get(self, request: Request) -> Response:
        return Response(get_user_dashboard_payload(request.user))


class UserActivityListDeleteView(generics.ListAPIView):
    """GET/DELETE /api/v1/users/me/activity — private study history feed."""

    permission_classes = [IsAuthenticated]
    serializer_class = UserActivitySerializer

    def get_queryset(self):
        return UserActivity.objects.filter(user=self.request.user).order_by("-occurred_at")

    @extend_schema(responses={204: None}, tags=["Learning"])
    def delete(self, request: Request) -> Response:
        UserActivity.objects.filter(user=request.user).delete()
        return Response(status=status.HTTP_204_NO_CONTENT)


class UserStudyTimeView(APIView):
    """GET /api/v1/users/me/study-time?range=week — last 7 days study duration."""

    permission_classes = [IsAuthenticated]

    @extend_schema(
        parameters=[OpenApiParameter("range", str, description="Time range (default: week)")],
        tags=["Learning"],
    )
    def get(self, request: Request) -> Response:
        days = 7 if request.query_params.get("range", "week") == "week" else 30
        return Response(get_user_study_time_payload(request.user, days_count=days))


class UserRecommendationsView(APIView):
    """GET /api/v1/users/me/recommendations — educator recommendations for current user."""

    permission_classes = [IsAuthenticated]

    @extend_schema(tags=["Learning"])
    def get(self, request: Request) -> Response:
        return Response(get_user_recommendations_payload(request.user))


# --- Educator Endpoints (SRS §3.1, 08-screen-flow.md) ---


class EducatorRecommendationListCreateView(APIView):
    permission_classes = [IsEducator]
    throttle_scope = "writes"

    @extend_schema(tags=["Educator"])
    def get(self, request: Request) -> Response:
        recs = EducatorRecommendation.objects.filter(educator=request.user).select_related(
            "learner", "study_profile__structure", "guided_tour"
        )
        return Response(
            {
                "results": [
                    {
                        "id": str(r.id),
                        "learner_id": str(r.learner_id),
                        "learner_email": r.learner.email,
                        "study_profile_id": str(r.study_profile_id) if r.study_profile_id else None,
                        "guided_tour_id": str(r.guided_tour_id) if r.guided_tour_id else None,
                        "note": r.note,
                        "created_at": r.created_at.isoformat(),
                    }
                    for r in recs
                ]
            }
        )

    @extend_schema(request=EducatorRecommendationCreateSerializer, tags=["Educator"])
    def post(self, request: Request) -> Response:
        serializer = EducatorRecommendationCreateSerializer(data=request.data)
        serializer.is_valid(raise_exception=True)
        data = serializer.validated_data
        rec = create_educator_recommendation(
            educator=request.user,
            learner=data["learner_id"],
            study_profile=data.get("study_profile_id"),
            guided_tour=data.get("guided_tour_id"),
            note=data.get("note", ""),
        )
        return Response(
            {
                "id": str(rec.id),
                "learner_id": str(rec.learner_id),
                "study_profile_id": str(rec.study_profile_id) if rec.study_profile_id else None,
                "guided_tour_id": str(rec.guided_tour_id) if rec.guided_tour_id else None,
                "note": rec.note,
            },
            status=status.HTTP_201_CREATED,
        )


class EducatorLearnerCoverageView(APIView):
    """GET /api/v1/educator/learners/coverage/ — coverage stats only; never exposes private notes."""

    permission_classes = [IsEducator]

    @extend_schema(tags=["Educator"])
    def get(self, request: Request) -> Response:
        return Response({"results": get_educator_learners_coverage(request.user)})
