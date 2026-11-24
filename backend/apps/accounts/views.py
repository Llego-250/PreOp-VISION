"""API views for authentication, user profile, and system admin user management."""

from __future__ import annotations

from django.contrib.auth import logout as django_logout
from django.shortcuts import get_object_or_404
from drf_spectacular.utils import extend_schema
from rest_framework import generics, status
from rest_framework.permissions import AllowAny, IsAuthenticated
from rest_framework.request import Request
from rest_framework.response import Response
from rest_framework.views import APIView
from rest_framework_simplejwt.views import TokenRefreshView

from apps.accounts.models import User
from apps.accounts.permissions import IsSystemAdmin
from apps.accounts.serializers import (
    AdminUserListSerializer,
    AdminUserRoleUpdateSerializer,
    ChangePasswordSerializer,
    LoginSerializer,
    LogoutSerializer,
    RegisterSerializer,
    UserProfileSerializer,
)
from apps.accounts.services import (
    authenticate_user,
    change_user_password,
    delete_user_account,
    issue_jwt_tokens,
    register_user,
    replace_user_roles,
    revoke_refresh_token,
    unlock_user_account,
)


class RegisterView(APIView):
    """Self-service registration for Learner, Clinician, or Educator accounts (TC-01)."""

    permission_classes = [AllowAny]
    authentication_classes: list = []
    throttle_scope = "auth"

    @extend_schema(
        request=RegisterSerializer, responses={201: UserProfileSerializer}, tags=["Auth"]
    )
    def post(self, request: Request) -> Response:
        serializer = RegisterSerializer(data=request.data)
        serializer.is_valid(raise_exception=True)
        data = serializer.validated_data

        user = register_user(
            email=data["email"],
            password=data["password"],
            first_name=data["first_name"],
            last_name=data["last_name"],
            display_name=data.get("display_name", ""),
            institution=data.get("institution", ""),
            role_code=data.get("role", "learner"),
            terms_accepted=data["terms_accepted"],
        )
        tokens = issue_jwt_tokens(user)
        return Response(
            {
                "user": UserProfileSerializer(user).data,
                "tokens": tokens,
            },
            status=status.HTTP_201_CREATED,
        )


class LoginView(APIView):
    """Authenticate account and issue JWT tokens (TC-02 lockout enforced)."""

    permission_classes = [AllowAny]
    authentication_classes: list = []
    throttle_scope = "auth"

    @extend_schema(request=LoginSerializer, tags=["Auth"])
    def post(self, request: Request) -> Response:
        serializer = LoginSerializer(data=request.data)
        serializer.is_valid(raise_exception=True)
        data = serializer.validated_data

        user = authenticate_user(email=data["email"], password=data["password"])
        tokens = issue_jwt_tokens(user)
        return Response(
            {
                "user": UserProfileSerializer(user).data,
                "tokens": tokens,
            },
            status=status.HTTP_200_OK,
        )


class LogoutView(APIView):
    """Revoke refresh token and clear session state (SRS §11.2)."""

    permission_classes = [IsAuthenticated]

    @extend_schema(request=LogoutSerializer, tags=["Auth"])
    def post(self, request: Request) -> Response:
        serializer = LogoutSerializer(data=request.data)
        serializer.is_valid(raise_exception=True)
        raw_refresh = serializer.validated_data.get("refresh")
        if raw_refresh:
            revoke_refresh_token(raw_refresh)
        django_logout(request._request)
        return Response({"detail": "Signed out successfully."}, status=status.HTTP_200_OK)


class RefreshTokenView(TokenRefreshView):
    """Rotate refresh token and blacklist prior refresh token."""

    throttle_scope = "auth"


class CurrentUserProfileView(APIView):
    """Retrieve, update, or hard-delete the authenticated user's own account (SRS §8.4, §11.3)."""

    permission_classes = [IsAuthenticated]

    @extend_schema(responses={200: UserProfileSerializer}, tags=["Users"])
    def get(self, request: Request) -> Response:
        return Response(UserProfileSerializer(request.user).data)

    @extend_schema(
        request=UserProfileSerializer,
        responses={200: UserProfileSerializer},
        tags=["Users"],
    )
    def patch(self, request: Request) -> Response:
        serializer = UserProfileSerializer(request.user, data=request.data, partial=True)
        serializer.is_valid(raise_exception=True)
        serializer.save()
        return Response(serializer.data)

    @extend_schema(responses={204: None}, tags=["Users"])
    def delete(self, request: Request) -> Response:
        delete_user_account(request.user)
        return Response(status=status.HTTP_204_NO_CONTENT)


class ChangePasswordView(APIView):
    """Update authenticated user's password."""

    permission_classes = [IsAuthenticated]
    throttle_scope = "writes"

    @extend_schema(request=ChangePasswordSerializer, tags=["Users"])
    def post(self, request: Request) -> Response:
        serializer = ChangePasswordSerializer(data=request.data)
        serializer.is_valid(raise_exception=True)
        change_user_password(
            user=request.user,
            current_password=serializer.validated_data["current_password"],
            new_password=serializer.validated_data["new_password"],
        )
        return Response({"detail": "Password updated successfully."}, status=status.HTTP_200_OK)


class AdminUserListView(generics.ListAPIView):
    """List accounts (System Admin only — 08-screen-flow.md)."""

    permission_classes = [IsSystemAdmin]
    serializer_class = AdminUserListSerializer
    queryset = User.objects.prefetch_related("user_roles__role").order_by("-created_at")


class AdminUserRolesView(APIView):
    """Assign or update a user's roles (System Admin only)."""

    permission_classes = [IsSystemAdmin]
    throttle_scope = "writes"

    @extend_schema(
        request=AdminUserRoleUpdateSerializer,
        responses={200: AdminUserListSerializer},
        tags=["Admin - Users"],
    )
    def put(self, request: Request, user_id: str) -> Response:
        target = get_object_or_404(User, pk=user_id)
        serializer = AdminUserRoleUpdateSerializer(data=request.data)
        serializer.is_valid(raise_exception=True)
        replace_user_roles(
            target_user=target,
            role_codes=serializer.validated_data["roles"],
            actor=request.user,
        )
        from apps.governance.services import record_audit_event

        record_audit_event(
            actor=request.user,
            action="user.roles_updated",
            entity_type="user",
            entity_id=str(target.id),
            change_summary=f"Updated roles for {target.email} to {sorted(serializer.validated_data['roles'])}",
        )
        return Response(AdminUserListSerializer(target).data, status=status.HTTP_200_OK)


class AdminUserUnlockView(APIView):
    """Unlock a locked user account (System Admin only)."""

    permission_classes = [IsSystemAdmin]
    throttle_scope = "writes"

    @extend_schema(responses={200: AdminUserListSerializer}, tags=["Admin - Users"])
    def post(self, request: Request, user_id: str) -> Response:
        target = get_object_or_404(User, pk=user_id)
        unlock_user_account(target)
        from apps.governance.services import record_audit_event

        record_audit_event(
            actor=request.user,
            action="user.unlocked",
            entity_type="user",
            entity_id=str(target.id),
            change_summary=f"Unlocked account {target.email}",
        )
        return Response(AdminUserListSerializer(target).data, status=status.HTTP_200_OK)
