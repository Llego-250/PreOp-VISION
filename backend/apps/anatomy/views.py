"""API views for published anatomy catalogue and content-admin authoring endpoints."""

from __future__ import annotations

from django.db.models import Q
from django.shortcuts import get_object_or_404
from drf_spectacular.utils import OpenApiParameter, extend_schema
from rest_framework import generics, status
from rest_framework.request import Request
from rest_framework.response import Response
from rest_framework.views import APIView

from apps.accounts.permissions import CanAccessPublishedContent, IsContentAdmin
from apps.anatomy.models import AnatomyStructure, AnatomySystem, AnatomyTerm, StructureRelation
from apps.anatomy.selectors import (
    build_published_anatomy_tree,
    get_published_structure_by_id,
    get_published_systems,
    search_published_structures,
)
from apps.anatomy.serializers import (
    AdminRelationCreateSerializer,
    AdminStructureCreateSerializer,
    AdminStructureTransitionSerializer,
    AdminStructureUpdateSerializer,
    AnatomyStructureDetailSerializer,
    AnatomyStructureListSerializer,
    AnatomyStructureVersionSerializer,
    AnatomySystemSerializer,
    RelatedStructureOutSerializer,
)
from apps.anatomy.services import (
    add_structure_relation,
    create_new_structure_version,
    create_structure,
    create_system,
    transition_structure_state,
    transition_system_state,
    update_structure_draft,
)
from apps.common.constants import ContentState, ErrorCode
from apps.common.exceptions import DomainError


class AnatomySystemListView(generics.ListAPIView):
    """GET /api/v1/anatomy/systems — list published body systems (SRS §8.3)."""

    permission_classes = [CanAccessPublishedContent]
    serializer_class = AnatomySystemSerializer

    def get_queryset(self):
        return get_published_systems()


class AnatomyStructureListView(generics.ListAPIView):
    """GET /api/v1/anatomy/structures — filter published structures by system, parent, search (FR-006/007)."""

    permission_classes = [CanAccessPublishedContent]
    serializer_class = AnatomyStructureListSerializer

    @extend_schema(
        parameters=[
            OpenApiParameter("system", str, description="Filter by published system ID"),
            OpenApiParameter("parent", str, description="Filter by parent anatomy ID or 'root'"),
            OpenApiParameter("body_region", str, description="Filter by body region"),
            OpenApiParameter("structure_group", str, description="Filter by structure group"),
            OpenApiParameter(
                "search", str, description="Search by common name, synonym, or system"
            ),
        ],
        tags=["Anatomy"],
    )
    def get(self, request: Request, *args, **kwargs) -> Response:
        return super().get(request, *args, **kwargs)

    def get_queryset(self):
        params = self.request.query_params
        # FR-007: Normal endpoint ALWAYS restricts to published structures regardless of ?status=
        return search_published_structures(
            system=params.get("system"),
            parent=params.get("parent"),
            body_region=params.get("body_region"),
            structure_group=params.get("structure_group"),
            search=params.get("search"),
        )


class AnatomyStructureDetailView(APIView):
    """GET /api/v1/anatomy/structures/{id} — approved structure details & component mappings (SRS §8.3)."""

    permission_classes = [CanAccessPublishedContent]

    @extend_schema(responses={200: AnatomyStructureDetailSerializer}, tags=["Anatomy"])
    def get(self, request: Request, anatomy_id: str) -> Response:
        structure = get_published_structure_by_id(anatomy_id)
        if structure is None:
            raise DomainError(
                code=ErrorCode.NOT_FOUND,
                message="Published anatomical structure not found.",
                status_code=status.HTTP_404_NOT_FOUND,
            )
        serializer = AnatomyStructureDetailSerializer(structure, context={"request": request})
        return Response(serializer.data)


class AnatomyTreeView(APIView):
    """GET /api/v1/anatomy/tree — published system -> structure hierarchy (FR-008, FR-015)."""

    permission_classes = [CanAccessPublishedContent]

    @extend_schema(tags=["Anatomy"])
    def get(self, request: Request) -> Response:
        return Response({"systems": build_published_anatomy_tree()})


class AnatomyTermListView(APIView):
    """GET /api/v1/anatomy/terms?structure={id} — curated glossary terms for an organ and its parts."""

    permission_classes = [CanAccessPublishedContent]

    @extend_schema(
        parameters=[
            OpenApiParameter("structure", str, description="Filter by structure ID or parent")
        ],
        tags=["Anatomy"],
    )
    def get(self, request: Request) -> Response:
        qs = AnatomyTerm.objects.filter(
            structure__review_state=ContentState.PUBLISHED
        ).select_related("structure")
        structure_id = request.query_params.get("structure")
        if structure_id:
            qs = qs.filter(Q(structure_id=structure_id) | Q(structure__parent_id=structure_id))
        return Response(
            [
                {
                    "term": item.term,
                    "definition": item.definition,
                    "structure_id": item.structure_id,
                }
                for item in qs.order_by("term")
            ]
        )


# --- Content Admin Endpoints (AC-11: strictly IsContentAdmin) ---


class AdminAnatomySystemListCreateView(APIView):
    permission_classes = [IsContentAdmin]
    throttle_scope = "writes"

    @extend_schema(responses={200: AnatomySystemSerializer(many=True)}, tags=["Admin - Anatomy"])
    def get(self, request: Request) -> Response:
        qs = AnatomySystem.objects.all().order_by("display_order", "name")
        return Response({"results": AnatomySystemSerializer(qs, many=True).data})

    @extend_schema(
        request=AnatomySystemSerializer,
        responses={201: AnatomySystemSerializer},
        tags=["Admin - Anatomy"],
    )
    def post(self, request: Request) -> Response:
        serializer = AnatomySystemSerializer(data=request.data)
        serializer.is_valid(raise_exception=True)
        data = serializer.validated_data
        system = create_system(
            actor=request.user,
            system_id=data["id"],
            name=data["name"],
            description=data.get("description", ""),
            display_order=data.get("display_order", 0),
        )
        return Response(AnatomySystemSerializer(system).data, status=status.HTTP_201_CREATED)


class AdminAnatomySystemTransitionView(APIView):
    permission_classes = [IsContentAdmin]
    throttle_scope = "writes"

    @extend_schema(tags=["Admin - Anatomy"])
    def post(self, request: Request, system_id: str) -> Response:
        system = get_object_or_404(AnatomySystem, pk=system_id)
        target_state = request.data.get("target_state")
        if target_state not in ContentState.values:
            raise DomainError(
                code=ErrorCode.VALIDATION_ERROR,
                message="Invalid target_state.",
                status_code=status.HTTP_400_BAD_REQUEST,
            )
        updated = transition_system_state(
            system=system,
            target_state=target_state,
            actor=request.user,
        )
        return Response(AnatomySystemSerializer(updated).data)


class AdminAnatomyStructureListCreateView(generics.ListCreateAPIView):
    permission_classes = [IsContentAdmin]
    serializer_class = AnatomyStructureListSerializer
    queryset = AnatomyStructure.objects.select_related("system", "parent").order_by("id")
    throttle_scope = "writes"

    @extend_schema(
        request=AdminStructureCreateSerializer,
        responses={201: AnatomyStructureListSerializer},
        tags=["Admin - Anatomy"],
    )
    def post(self, request: Request, *args, **kwargs) -> Response:
        serializer = AdminStructureCreateSerializer(data=request.data)
        serializer.is_valid(raise_exception=True)
        data = serializer.validated_data
        structure = create_structure(
            actor=request.user,
            anatomy_id=data["id"],
            system=data["system"],
            parent=data.get("parent"),
            body_region=data.get("body_region", ""),
            structure_group=data.get("structure_group", ""),
            name=data["name"],
            slug=data["slug"],
            synonyms=data.get("synonyms", []),
            description=data.get("description", ""),
            location=data.get("location", ""),
            function=data.get("function", ""),
        )
        return Response(
            AnatomyStructureListSerializer(structure).data,
            status=status.HTTP_201_CREATED,
        )


class AdminAnatomyStructureDetailView(APIView):
    permission_classes = [IsContentAdmin]
    throttle_scope = "writes"

    @extend_schema(responses={200: AnatomyStructureDetailSerializer}, tags=["Admin - Anatomy"])
    def get(self, request: Request, anatomy_id: str) -> Response:
        structure = get_object_or_404(AnatomyStructure, pk=anatomy_id)
        return Response(
            AnatomyStructureDetailSerializer(structure, context={"request": request}).data
        )

    @extend_schema(
        request=AdminStructureUpdateSerializer,
        responses={200: AnatomyStructureListSerializer},
        tags=["Admin - Anatomy"],
    )
    def patch(self, request: Request, anatomy_id: str) -> Response:
        structure = get_object_or_404(AnatomyStructure, pk=anatomy_id)
        serializer = AdminStructureUpdateSerializer(data=request.data, partial=True)
        serializer.is_valid(raise_exception=True)
        updated = update_structure_draft(
            structure=structure,
            actor=request.user,
            updates=serializer.validated_data,
        )
        return Response(AnatomyStructureListSerializer(updated).data)


class AdminAnatomyStructureTransitionView(APIView):
    permission_classes = [IsContentAdmin]
    throttle_scope = "writes"

    @extend_schema(
        request=AdminStructureTransitionSerializer,
        responses={200: AnatomyStructureListSerializer},
        tags=["Admin - Anatomy"],
    )
    def post(self, request: Request, anatomy_id: str) -> Response:
        structure = get_object_or_404(AnatomyStructure, pk=anatomy_id)
        serializer = AdminStructureTransitionSerializer(data=request.data)
        serializer.is_valid(raise_exception=True)
        data = serializer.validated_data
        updated = transition_structure_state(
            structure=structure,
            target_state=data["target_state"],
            actor=request.user,
            clinical_reviewer=data.get("clinical_reviewer"),
            review_date=data.get("review_date"),
        )
        return Response(AnatomyStructureListSerializer(updated).data)


class AdminAnatomyStructureNewVersionView(APIView):
    permission_classes = [IsContentAdmin]
    throttle_scope = "writes"

    @extend_schema(
        request=AdminStructureUpdateSerializer,
        responses={201: AnatomyStructureVersionSerializer},
        tags=["Admin - Anatomy"],
    )
    def post(self, request: Request, anatomy_id: str) -> Response:
        structure = get_object_or_404(AnatomyStructure, pk=anatomy_id)
        serializer = AdminStructureUpdateSerializer(data=request.data, partial=True)
        serializer.is_valid(raise_exception=True)
        version_record = create_new_structure_version(
            structure=structure,
            actor=request.user,
            updates=serializer.validated_data,
        )
        return Response(
            AnatomyStructureVersionSerializer(version_record).data,
            status=status.HTTP_201_CREATED,
        )


class AdminStructureRelationView(APIView):
    permission_classes = [IsContentAdmin]
    throttle_scope = "writes"

    @extend_schema(
        request=AdminRelationCreateSerializer,
        responses={201: RelatedStructureOutSerializer},
        tags=["Admin - Anatomy"],
    )
    def post(self, request: Request) -> Response:
        serializer = AdminRelationCreateSerializer(data=request.data)
        serializer.is_valid(raise_exception=True)
        data = serializer.validated_data
        rel = add_structure_relation(
            source=data["source_id"],
            target=data["target_id"],
            relation_type=data["relation_type"],
            actor=request.user,
            notes=data.get("notes", ""),
        )
        return Response(RelatedStructureOutSerializer(rel).data, status=status.HTTP_201_CREATED)

    @extend_schema(responses={204: None}, tags=["Admin - Anatomy"])
    def delete(self, request: Request, relation_id: str) -> Response:
        rel = get_object_or_404(StructureRelation, pk=relation_id)
        rel.delete()
        return Response(status=status.HTTP_204_NO_CONTENT)
