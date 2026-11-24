"""Health check and workspace metadata endpoints (SRS AC-13, FR-012, FR-045, D-01)."""

from __future__ import annotations

from django.conf import settings
from drf_spectacular.utils import extend_schema
from rest_framework.permissions import AllowAny
from rest_framework.request import Request
from rest_framework.response import Response
from rest_framework.views import APIView

from apps.common.constants import (
    EDUCATIONAL_USE_NOTICE,
    MISSING_CONTENT_FALLBACK,
    PII_NOTE_WARNING,
)


class HealthCheckView(APIView):
    """Lightweight liveness probe for stateless API instances (NFR-013)."""

    permission_classes = [AllowAny]
    authentication_classes: list = []

    @extend_schema(summary="Service health check", tags=["System"])
    def get(self, request: Request) -> Response:
        return Response({"status": "ok", "service": "preop-vision-backend"})


class WorkspaceMetaView(APIView):
    """Public workspace notices and feature configuration (AC-13, FR-012, D-01)."""

    permission_classes = [AllowAny]
    authentication_classes: list = []

    @extend_schema(summary="Workspace notices and configuration", tags=["System"])
    def get(self, request: Request) -> Response:
        return Response(
            {
                "product": "PreOp Vision",
                "educational_use_notice": EDUCATIONAL_USE_NOTICE,
                "missing_content_fallback": MISSING_CONTENT_FALLBACK,
                "pii_note_warning": PII_NOTE_WARNING,
                "guest_access_enabled": bool(settings.PREOP_ALLOW_GUEST_ACCESS),
                "max_note_length": int(settings.PREOP_MAX_NOTE_LENGTH),
                "content_set_version": "2.1",
            }
        )
