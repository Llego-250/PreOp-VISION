"""Admin API views for content reviews and administrative audit logs (AC-11)."""

from __future__ import annotations

from django_filters.rest_framework import DjangoFilterBackend
from drf_spectacular.utils import extend_schema
from rest_framework import generics, status
from rest_framework.request import Request
from rest_framework.response import Response

from apps.accounts.permissions import IsAnyAdmin, IsContentAdmin
from apps.governance.models import AuditEvent, ContentReview
from apps.governance.serializers import AuditEventSerializer, ContentReviewSerializer
from apps.governance.services import record_content_review


class AdminAuditEventListView(generics.ListAPIView):
    """Read-only paginated audit trail for Content Admins and System Admins."""

    permission_classes = [IsAnyAdmin]
    serializer_class = AuditEventSerializer
    queryset = AuditEvent.objects.select_related("actor").order_by("-timestamp")
    filter_backends = [DjangoFilterBackend]
    filterset_fields = ["action", "entity_type", "entity_id"]


class AdminContentReviewListCreateView(generics.ListCreateAPIView):
    """List reviews (any admin) or record a new review (Content Admin only)."""

    serializer_class = ContentReviewSerializer
    queryset = ContentReview.objects.select_related("reviewer").order_by(
        "-review_date", "-created_at"
    )
    filter_backends = [DjangoFilterBackend]
    filterset_fields = ["entity_type", "entity_id", "review_kind", "decision"]
    throttle_scope = "writes"

    def get_permissions(self):
        if self.request.method == "POST":
            return [IsContentAdmin()]
        return [IsAnyAdmin()]

    @extend_schema(
        request=ContentReviewSerializer,
        responses={201: ContentReviewSerializer},
        tags=["Admin - Governance"],
    )
    def post(self, request: Request, *args, **kwargs) -> Response:
        serializer = self.get_serializer(data=request.data)
        serializer.is_valid(raise_exception=True)
        data = serializer.validated_data
        review = record_content_review(
            content_ref=data["content_ref"],
            entity_type=data["entity_type"],
            entity_id=data["entity_id"],
            reviewer=request.user,
            reviewer_name=data["reviewer_name"],
            review_kind=data["review_kind"],
            review_date=data["review_date"],
            decision=data["decision"],
            notes=data.get("notes", ""),
        )
        return Response(
            self.get_serializer(review).data,
            status=status.HTTP_201_CREATED,
        )
