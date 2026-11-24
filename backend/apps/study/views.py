"""API views for published study profiles, guided tours, and Content Admin study management."""

from __future__ import annotations

from django.shortcuts import get_object_or_404
from drf_spectacular.utils import OpenApiParameter, extend_schema
from rest_framework import generics, status
from rest_framework.request import Request
from rest_framework.response import Response
from rest_framework.views import APIView

from apps.accounts.permissions import CanAccessPublishedContent, IsContentAdmin
from apps.common.constants import ErrorCode
from apps.common.exceptions import DomainError
from apps.study.models import GuidedTour, OrganStudyProfile, ViewPreset
from apps.study.selectors import (
    build_guided_tour_detail,
    build_study_profile_detail,
    get_published_study_profile,
    get_published_tour,
    list_published_learning_resources,
    list_published_study_profiles,
    list_published_tours,
)
from apps.study.serializers import (
    AdminGuidedTourCreateSerializer,
    AdminLifecycleTransitionSerializer,
    AdminStudyProfileCreateSerializer,
    AdminStudySectionUpsertSerializer,
    AdminTourStepUpsertSerializer,
    GuidedTourListSerializer,
    LearningResourceSerializer,
    StudyProfileListSerializer,
    ViewPresetSerializer,
)
from apps.study.services import (
    add_tour_step,
    create_guided_tour,
    create_new_profile_version,
    create_study_profile,
    create_view_preset,
    transition_guided_tour_state,
    transition_study_profile_state,
    upsert_study_section,
)


class StudyProfileListView(generics.ListAPIView):
    """GET /api/v1/study-profiles — published organ study profiles compatible with model/version."""

    permission_classes = [CanAccessPublishedContent]
    serializer_class = StudyProfileListSerializer

    @extend_schema(
        parameters=[
            OpenApiParameter("model_id", str),
            OpenApiParameter("model_version", str),
            OpenApiParameter("structure", str),
            OpenApiParameter("system", str),
            OpenApiParameter("learner_level", str),
        ],
        tags=["Study"],
    )
    def get(self, request: Request, *args, **kwargs) -> Response:
        return super().get(request, *args, **kwargs)

    def get_queryset(self):
        params = self.request.query_params
        return list_published_study_profiles(
            model_id=params.get("model_id"),
            model_version=params.get("model_version"),
            structure_id=params.get("structure"),
            system_id=params.get("system"),
            learner_level=params.get("learner_level"),
        )


class StudyProfileDetailView(APIView):
    """GET /api/v1/study-profiles/{id} — 13 ordered sections, linked chips, view presets, review metadata."""

    permission_classes = [CanAccessPublishedContent]

    @extend_schema(
        parameters=[
            OpenApiParameter("model_id", str, description="Loaded 3D model ID"),
            OpenApiParameter("model_version", str, description="Loaded 3D model version"),
        ],
        tags=["Study"],
    )
    def get(self, request: Request, profile_id: str) -> Response:
        profile = get_published_study_profile(profile_id)
        if profile is None:
            raise DomainError(
                code=ErrorCode.NOT_FOUND,
                message="Published organ study profile not found.",
                status_code=status.HTTP_404_NOT_FOUND,
            )
        payload = build_study_profile_detail(
            profile=profile,
            loaded_model_id=request.query_params.get("model_id"),
            loaded_model_version=request.query_params.get("model_version"),
        )
        return Response(payload)


class GuidedTourListView(generics.ListAPIView):
    """GET /api/v1/tours?structure={id} — published guided tours for an organ (SRS §8.3)."""

    permission_classes = [CanAccessPublishedContent]
    serializer_class = GuidedTourListSerializer

    @extend_schema(
        parameters=[
            OpenApiParameter("structure", str, description="Organ anatomy ID"),
            OpenApiParameter("profile_id", str),
            OpenApiParameter("model_id", str),
            OpenApiParameter("model_version", str),
        ],
        tags=["Tours"],
    )
    def get(self, request: Request, *args, **kwargs) -> Response:
        return super().get(request, *args, **kwargs)

    def get_queryset(self):
        params = self.request.query_params
        return list_published_tours(
            structure_id=params.get("structure"),
            profile_id=params.get("profile_id"),
            model_id=params.get("model_id"),
            model_version=params.get("model_version"),
        )


class GuidedTourDetailView(APIView):
    """GET /api/v1/tours/{id} — ordered unscored tour steps with targets & camera presets."""

    permission_classes = [CanAccessPublishedContent]

    @extend_schema(
        parameters=[
            OpenApiParameter("model_id", str),
            OpenApiParameter("model_version", str),
        ],
        tags=["Tours"],
    )
    def get(self, request: Request, tour_id: str) -> Response:
        tour = get_published_tour(tour_id)
        if tour is None:
            raise DomainError(
                code=ErrorCode.NOT_FOUND,
                message="Published guided tour not found.",
                status_code=status.HTTP_404_NOT_FOUND,
            )
        payload = build_guided_tour_detail(
            tour=tour,
            loaded_model_id=request.query_params.get("model_id"),
            loaded_model_version=request.query_params.get("model_version"),
        )
        return Response(payload)


class LearningResourceListView(generics.ListAPIView):
    """GET /api/v1/learning-resources — curated guides, tours, and schematic presets."""

    permission_classes = [CanAccessPublishedContent]
    serializer_class = LearningResourceSerializer

    def get_queryset(self):
        return list_published_learning_resources()


# --- Content Admin Study Authoring & Publishing Endpoints (AC-11) ---


class AdminStudyProfileListCreateView(generics.ListCreateAPIView):
    permission_classes = [IsContentAdmin]
    serializer_class = StudyProfileListSerializer
    queryset = OrganStudyProfile.objects.select_related("structure", "model_asset").order_by(
        "structure_id", "-version"
    )
    throttle_scope = "writes"

    @extend_schema(request=AdminStudyProfileCreateSerializer, tags=["Admin - Study"])
    def post(self, request: Request, *args, **kwargs) -> Response:
        serializer = AdminStudyProfileCreateSerializer(data=request.data)
        serializer.is_valid(raise_exception=True)
        data = serializer.validated_data
        profile = create_study_profile(
            actor=request.user,
            structure=data["structure_id"],
            model_asset=data["model_asset_id"],
            learner_level=data["learner_level"],
            estimated_study_minutes=data["estimated_study_minutes"],
            references=data.get("references", []),
        )
        return Response(StudyProfileListSerializer(profile).data, status=status.HTTP_201_CREATED)


class AdminStudySectionUpsertView(APIView):
    permission_classes = [IsContentAdmin]
    throttle_scope = "writes"

    @extend_schema(request=AdminStudySectionUpsertSerializer, tags=["Admin - Study"])
    def put(self, request: Request, profile_id: str, section_type: str) -> Response:
        profile = get_object_or_404(OrganStudyProfile, pk=profile_id)
        serializer = AdminStudySectionUpsertSerializer(data=request.data)
        serializer.is_valid(raise_exception=True)
        data = serializer.validated_data
        section = upsert_study_section(
            profile=profile,
            section_type=section_type,
            body_text=data["body_text"],
            linked_structure_ids=data.get("linked_structure_ids", []),
            view_preset=data.get("view_preset_id"),
            references=data.get("references", []),
            actor=request.user,
        )
        return Response(
            {
                "id": str(section.id),
                "section_type": section.section_type,
                "order": section.order,
                "body_text": section.body_text,
                "linked_structure_ids": section.linked_structure_ids,
            }
        )


class AdminStudyProfileTransitionView(APIView):
    permission_classes = [IsContentAdmin]
    throttle_scope = "writes"

    @extend_schema(request=AdminLifecycleTransitionSerializer, tags=["Admin - Study"])
    def post(self, request: Request, profile_id: str) -> Response:
        profile = get_object_or_404(OrganStudyProfile, pk=profile_id)
        serializer = AdminLifecycleTransitionSerializer(data=request.data)
        serializer.is_valid(raise_exception=True)
        updated = transition_study_profile_state(
            profile=profile,
            actor=request.user,
            **serializer.validated_data,
        )
        return Response(StudyProfileListSerializer(updated).data)


class AdminStudyProfileNewVersionView(APIView):
    permission_classes = [IsContentAdmin]
    throttle_scope = "writes"

    @extend_schema(tags=["Admin - Study"])
    def post(self, request: Request, profile_id: str) -> Response:
        profile = get_object_or_404(OrganStudyProfile, pk=profile_id)
        cloned = create_new_profile_version(profile=profile, actor=request.user)
        return Response(StudyProfileListSerializer(cloned).data, status=status.HTTP_201_CREATED)


class AdminViewPresetListCreateView(generics.ListCreateAPIView):
    permission_classes = [IsContentAdmin]
    serializer_class = ViewPresetSerializer
    queryset = ViewPreset.objects.select_related("model_asset").order_by("name")
    throttle_scope = "writes"

    @extend_schema(request=ViewPresetSerializer, tags=["Admin - Study"])
    def post(self, request: Request, *args, **kwargs) -> Response:
        serializer = ViewPresetSerializer(data=request.data)
        serializer.is_valid(raise_exception=True)
        data = serializer.validated_data
        preset = create_view_preset(
            actor=request.user,
            name=data["name"],
            model_asset=data["model_asset"],
            camera=data["camera"],
            visible_ids=data.get("visible_ids", []),
            isolated_group=data.get("isolated_group", ""),
            opacity_by_component=data.get("opacity_by_component", {}),
        )
        return Response(ViewPresetSerializer(preset).data, status=status.HTTP_201_CREATED)


class AdminGuidedTourListCreateView(generics.ListCreateAPIView):
    permission_classes = [IsContentAdmin]
    serializer_class = GuidedTourListSerializer
    queryset = GuidedTour.objects.select_related("profile", "model_asset").order_by("title")
    throttle_scope = "writes"

    @extend_schema(request=AdminGuidedTourCreateSerializer, tags=["Admin - Study"])
    def post(self, request: Request, *args, **kwargs) -> Response:
        serializer = AdminGuidedTourCreateSerializer(data=request.data)
        serializer.is_valid(raise_exception=True)
        data = serializer.validated_data
        tour = create_guided_tour(
            actor=request.user,
            profile=data["profile_id"],
            title=data["title"],
            description=data.get("description", ""),
        )
        return Response(GuidedTourListSerializer(tour).data, status=status.HTTP_201_CREATED)


class AdminTourStepUpsertView(APIView):
    permission_classes = [IsContentAdmin]
    throttle_scope = "writes"

    @extend_schema(request=AdminTourStepUpsertSerializer, tags=["Admin - Study"])
    def post(self, request: Request, tour_id: str) -> Response:
        tour = get_object_or_404(GuidedTour, pk=tour_id)
        serializer = AdminTourStepUpsertSerializer(data=request.data)
        serializer.is_valid(raise_exception=True)
        data = serializer.validated_data
        step = add_tour_step(
            tour=tour,
            order=data["order"],
            title=data["title"],
            text=data["text"],
            target_ids=data.get("target_ids", []),
            view_preset=data.get("view_preset_id"),
            actor=request.user,
        )
        return Response(
            {"id": str(step.id), "order": step.order, "title": step.title},
            status=status.HTTP_201_CREATED,
        )


class AdminGuidedTourTransitionView(APIView):
    permission_classes = [IsContentAdmin]
    throttle_scope = "writes"

    @extend_schema(request=AdminLifecycleTransitionSerializer, tags=["Admin - Study"])
    def post(self, request: Request, tour_id: str) -> Response:
        tour = get_object_or_404(GuidedTour, pk=tour_id)
        serializer = AdminLifecycleTransitionSerializer(data=request.data)
        serializer.is_valid(raise_exception=True)
        updated = transition_guided_tour_state(
            tour=tour,
            actor=request.user,
            **serializer.validated_data,
        )
        return Response(GuidedTourListSerializer(updated).data)
