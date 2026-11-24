"""API views for published 3D model manifests and Content Admin asset intake."""

from __future__ import annotations

from django.shortcuts import get_object_or_404
from drf_spectacular.utils import OpenApiParameter, extend_schema
from rest_framework import generics, status
from rest_framework.request import Request
from rest_framework.response import Response
from rest_framework.views import APIView

from apps.accounts.permissions import CanAccessPublishedContent, IsContentAdmin
from apps.assets.models import ModelAsset
from apps.assets.selectors import (
    build_manifest_document,
    get_published_model_asset,
    resolve_mesh_to_anatomy,
)
from apps.assets.serializers import (
    AdminManifestUploadSerializer,
    AdminModelCandidateCreateSerializer,
    AdminModelClinicalReviewSerializer,
    ModelAssetSummarySerializer,
)
from apps.assets.services import (
    approve_model_clinical_review,
    attach_and_validate_manifest,
    mark_manual_interaction_tested,
    publish_model_asset,
    register_candidate_asset,
)
from apps.common.constants import ContentState, ErrorCode
from apps.common.exceptions import DomainError


class PublishedModelListView(generics.ListAPIView):
    """GET /api/v1/models — list published 3D reference models."""

    permission_classes = [CanAccessPublishedContent]
    serializer_class = ModelAssetSummarySerializer

    def get_queryset(self):
        return ModelAsset.objects.filter(publication_status=ContentState.PUBLISHED).order_by(
            "model_id", "-created_at"
        )


class ModelManifestView(APIView):
    """GET /api/v1/models/{id}/manifest — validated manifest and compatible CDN asset URL (SRS §8.3)."""

    permission_classes = [CanAccessPublishedContent]

    @extend_schema(
        parameters=[
            OpenApiParameter(
                "version", str, description="Exact immutable model_version (optional)"
            ),
        ],
        tags=["Models"],
    )
    def get(self, request: Request, model_id: str) -> Response:
        version = request.query_params.get("version")
        asset = get_published_model_asset(model_id=model_id, model_version=version)
        if asset is None:
            raise DomainError(
                code=ErrorCode.NOT_FOUND,
                message="Published model manifest not found.",
                status_code=status.HTTP_404_NOT_FOUND,
            )
        return Response(build_manifest_document(asset))


class ModelMeshResolveView(APIView):
    """GET /api/v1/models/{id}/resolve-mesh — strict manifest hit-test resolution (FR-023, FR-024, TC-09)."""

    permission_classes = [CanAccessPublishedContent]

    @extend_schema(
        parameters=[
            OpenApiParameter("version", str, description="Model version"),
            OpenApiParameter("mesh_id", str, description="Scene mesh ID"),
            OpenApiParameter("scene_node_id", str, description="Scene node ID"),
        ],
        tags=["Models"],
    )
    def get(self, request: Request, model_id: str) -> Response:
        asset = get_published_model_asset(
            model_id=model_id,
            model_version=request.query_params.get("version"),
        )
        if asset is None:
            raise DomainError(
                code=ErrorCode.NOT_FOUND,
                message="Published model not found.",
                status_code=status.HTTP_404_NOT_FOUND,
            )
        mesh_id = request.query_params.get("mesh_id")
        scene_node_id = request.query_params.get("scene_node_id")
        comp = resolve_mesh_to_anatomy(
            asset=asset,
            mesh_id=mesh_id,
            scene_node_id=scene_node_id,
        )
        if comp is None:
            return Response(
                {
                    "mapped": False,
                    "anatomy_id": None,
                    "model_id": asset.model_id,
                    "model_version": asset.model_version,
                }
            )
        return Response(
            {
                "mapped": True,
                "anatomy_id": comp.anatomy_id,
                "display_name": comp.anatomy.name,
                "model_id": asset.model_id,
                "model_version": asset.model_version,
                "capabilities": comp.effective_capabilities(),
            }
        )


# --- Content Admin Asset Intake & Publication Endpoints (AC-11) ---


class AdminModelAssetListCreateView(generics.ListCreateAPIView):
    permission_classes = [IsContentAdmin]
    serializer_class = ModelAssetSummarySerializer
    queryset = ModelAsset.objects.all().order_by("model_id", "-created_at")
    throttle_scope = "writes"

    @extend_schema(
        request=AdminModelCandidateCreateSerializer,
        responses={201: ModelAssetSummarySerializer},
        tags=["Admin - Models"],
    )
    def post(self, request: Request, *args, **kwargs) -> Response:
        serializer = AdminModelCandidateCreateSerializer(data=request.data)
        serializer.is_valid(raise_exception=True)
        asset = register_candidate_asset(actor=request.user, **serializer.validated_data)
        return Response(ModelAssetSummarySerializer(asset).data, status=status.HTTP_201_CREATED)


class AdminModelManifestUploadView(APIView):
    permission_classes = [IsContentAdmin]
    throttle_scope = "writes"

    @extend_schema(request=AdminManifestUploadSerializer, tags=["Admin - Models"])
    def post(self, request: Request, asset_id: str) -> Response:
        asset = get_object_or_404(ModelAsset, pk=asset_id)
        serializer = AdminManifestUploadSerializer(data=request.data)
        serializer.is_valid(raise_exception=True)
        updated = attach_and_validate_manifest(
            asset=asset,
            payload=serializer.validated_data,
            actor=request.user,
        )
        return Response(build_manifest_document(updated))


class AdminModelClinicalReviewView(APIView):
    permission_classes = [IsContentAdmin]
    throttle_scope = "writes"

    @extend_schema(request=AdminModelClinicalReviewSerializer, tags=["Admin - Models"])
    def post(self, request: Request, asset_id: str) -> Response:
        asset = get_object_or_404(ModelAsset, pk=asset_id)
        serializer = AdminModelClinicalReviewSerializer(data=request.data)
        serializer.is_valid(raise_exception=True)
        updated = approve_model_clinical_review(
            asset=asset,
            actor=request.user,
            **serializer.validated_data,
        )
        return Response(ModelAssetSummarySerializer(updated).data)


class AdminModelManualTestView(APIView):
    permission_classes = [IsContentAdmin]
    throttle_scope = "writes"

    @extend_schema(tags=["Admin - Models"])
    def post(self, request: Request, asset_id: str) -> Response:
        asset = get_object_or_404(ModelAsset, pk=asset_id)
        updated = mark_manual_interaction_tested(asset=asset, actor=request.user)
        return Response(ModelAssetSummarySerializer(updated).data)


class AdminModelPublishView(APIView):
    permission_classes = [IsContentAdmin]
    throttle_scope = "writes"

    @extend_schema(tags=["Admin - Models"])
    def post(self, request: Request, asset_id: str) -> Response:
        asset = get_object_or_404(ModelAsset, pk=asset_id)
        published = publish_model_asset(asset=asset, actor=request.user)
        return Response(ModelAssetSummarySerializer(published).data)
