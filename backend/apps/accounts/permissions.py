"""Server-side RBAC and guest-access DRF permissions (SRS §3.1, D-01, AC-11)."""
from __future__ import annotations

from django.conf import settings
from rest_framework.permissions import SAFE_METHODS, BasePermission
from rest_framework.request import Request
from rest_framework.views import APIView

from apps.accounts.constants import RoleCode


class CanAccessPublishedContent(BasePermission):
    """Allow authenticated users; allow anonymous read-only ONLY if guest access is enabled."""

    def has_permission(self, request: Request, view: APIView | None) -> bool:
        user = getattr(request, "user", None)
        if user and user.is_authenticated:
            return True
        return bool(
            getattr(settings, "PREOP_ALLOW_GUEST_ACCESS", False)
            and request.method in SAFE_METHODS
        )


class HasRolePermission(BasePermission):
    """Base permission checking explicit RBAC roles server-side."""

    allowed_roles: tuple[str, ...] = ()

    def has_permission(self, request: Request, view: APIView | None) -> bool:
        user = getattr(request, "user", None)
        if not user or not user.is_authenticated:
            return False
        return user.has_any_role(self.allowed_roles)


class IsEducator(HasRolePermission):
    allowed_roles = (RoleCode.EDUCATOR,)


class IsContentAdmin(HasRolePermission):
    allowed_roles = (RoleCode.CONTENT_ADMIN,)


class IsSystemAdmin(HasRolePermission):
    allowed_roles = (RoleCode.SYSTEM_ADMIN,)


class IsAnyAdmin(HasRolePermission):
    allowed_roles = (RoleCode.CONTENT_ADMIN, RoleCode.SYSTEM_ADMIN)
