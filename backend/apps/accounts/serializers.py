"""Serializers for authentication, user profile, and system admin user management."""

from __future__ import annotations

from rest_framework import serializers

from apps.accounts.constants import RoleCode
from apps.accounts.models import User


class UserProfileSerializer(serializers.ModelSerializer):
    """Authenticated user profile representation (roles & status read-only)."""

    roles = serializers.SerializerMethodField()

    class Meta:
        model = User
        fields = [
            "id",
            "email",
            "first_name",
            "last_name",
            "display_name",
            "institution",
            "status",
            "roles",
            "learner_level_preference",
            "default_view_preference",
            "show_coverage_in_tree",
            "reduce_motion",
            "notify_content_updates",
            "created_at",
            "updated_at",
        ]
        read_only_fields = ["id", "email", "status", "roles", "created_at", "updated_at"]

    def get_roles(self, obj: User) -> list[str]:
        return sorted(obj.get_role_codes())


class RegisterSerializer(serializers.Serializer):
    email = serializers.EmailField()
    password = serializers.CharField(write_only=True, min_length=1)
    first_name = serializers.CharField(max_length=100)
    last_name = serializers.CharField(max_length=100)
    display_name = serializers.CharField(
        max_length=150, required=False, allow_blank=True, default=""
    )
    institution = serializers.CharField(
        max_length=200, required=False, allow_blank=True, default=""
    )
    role = serializers.ChoiceField(
        choices=RoleCode.choices,
        default=RoleCode.LEARNER,
        required=False,
    )
    terms_accepted = serializers.BooleanField()


class LoginSerializer(serializers.Serializer):
    email = serializers.EmailField()
    password = serializers.CharField(write_only=True)
    remember_me = serializers.BooleanField(required=False, default=False)


class LogoutSerializer(serializers.Serializer):
    refresh = serializers.CharField(write_only=True, required=False, allow_blank=True)


class ChangePasswordSerializer(serializers.Serializer):
    current_password = serializers.CharField(write_only=True)
    new_password = serializers.CharField(write_only=True)


class AdminUserRoleUpdateSerializer(serializers.Serializer):
    roles = serializers.ListField(
        child=serializers.ChoiceField(choices=RoleCode.choices),
        allow_empty=False,
    )


class AdminUserListSerializer(UserProfileSerializer):
    class Meta(UserProfileSerializer.Meta):
        fields = [
            *UserProfileSerializer.Meta.fields,
            "failed_login_attempts",
            "locked_until",
            "last_login",
        ]
        read_only_fields = fields
