"""Serializers for user-scoped progress, bookmarks, private notes, and educator recommendations."""

from __future__ import annotations

from rest_framework import serializers

from apps.accounts.models import User
from apps.common.constants import PII_NOTE_WARNING
from apps.learning.models import Bookmark, StudyNote, UserActivity
from apps.study.models import GuidedTour, OrganStudyProfile


class StudyProgressUpsertSerializer(serializers.Serializer):
    """Client payload for PUT /api/v1/users/me/study-progress/{profile_id}.

    Intentionally excludes user_id: user identity is always derived from request.user (§8.4).
    """

    profile_version = serializers.IntegerField(min_value=1, required=False, allow_null=True)
    reviewed_section_ids = serializers.ListField(
        child=serializers.CharField(),
        default=list,
    )


class BookmarkCreateSerializer(serializers.Serializer):
    structure_id = serializers.CharField(max_length=128)


class BookmarkSerializer(serializers.ModelSerializer):
    structure_id = serializers.CharField(source="structure.id", read_only=True)
    structure_name = serializers.CharField(source="structure.name", read_only=True)
    system_id = serializers.CharField(source="structure.system_id", read_only=True)
    system_name = serializers.CharField(source="structure.system.name", read_only=True)

    class Meta:
        model = Bookmark
        fields = [
            "id",
            "structure_id",
            "structure_name",
            "system_id",
            "system_name",
            "created_at",
        ]
        read_only_fields = fields


class StudyNoteCreateSerializer(serializers.Serializer):
    structure_id = serializers.CharField(max_length=128)
    note_text = serializers.CharField(required=False, allow_blank=True, trim_whitespace=False)
    text = serializers.CharField(required=False, allow_blank=True, trim_whitespace=False)

    def validate(self, attrs):
        raw = attrs.get("note_text") if "note_text" in attrs else attrs.get("text")
        if raw is None:
            raise serializers.ValidationError({"text": ["This field is required."]})
        attrs["resolved_text"] = raw
        return attrs


class StudyNoteUpdateSerializer(serializers.Serializer):
    note_text = serializers.CharField(required=False, allow_blank=True, trim_whitespace=False)
    text = serializers.CharField(required=False, allow_blank=True, trim_whitespace=False)

    def validate(self, attrs):
        raw = attrs.get("note_text") if "note_text" in attrs else attrs.get("text")
        if raw is None:
            raise serializers.ValidationError({"text": ["This field is required."]})
        attrs["resolved_text"] = raw
        return attrs


class StudyNoteSerializer(serializers.ModelSerializer):
    structure_id = serializers.CharField(source="structure.id", read_only=True)
    structure_name = serializers.CharField(source="structure.name", read_only=True)
    text = serializers.CharField(source="note_text", read_only=True)
    content_format = serializers.SerializerMethodField()
    pii_warning = serializers.SerializerMethodField()

    class Meta:
        model = StudyNote
        fields = [
            "id",
            "structure_id",
            "structure_name",
            "text",
            "note_text",
            "content_format",
            "pii_warning",
            "created_at",
            "updated_at",
        ]
        read_only_fields = fields

    def get_content_format(self, obj: StudyNote) -> str:
        return "plain_text"

    def get_pii_warning(self, obj: StudyNote) -> str:
        return PII_NOTE_WARNING


class UserActivitySerializer(serializers.ModelSerializer):
    target = serializers.SerializerMethodField()

    class Meta:
        model = UserActivity
        fields = ["id", "kind", "title", "detail", "occurred_at", "target"]
        read_only_fields = fields

    def get_target(self, obj: UserActivity) -> dict[str, str | None]:
        return {
            "type": obj.target_type,
            "id": obj.target_id,
            "section_id": obj.target_section_id,
        }


class EducatorRecommendationCreateSerializer(serializers.Serializer):
    learner_id = serializers.PrimaryKeyRelatedField(queryset=User.objects.all())
    study_profile_id = serializers.PrimaryKeyRelatedField(
        queryset=OrganStudyProfile.objects.all(),
        required=False,
        allow_null=True,
        default=None,
    )
    guided_tour_id = serializers.PrimaryKeyRelatedField(
        queryset=GuidedTour.objects.all(),
        required=False,
        allow_null=True,
        default=None,
    )
    note = serializers.CharField(max_length=500, required=False, allow_blank=True, default="")
