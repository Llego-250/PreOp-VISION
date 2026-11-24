"""Serializers for published study profiles, guided tours, and Content Admin study authoring."""

from __future__ import annotations

from rest_framework import serializers

from apps.accounts.constants import LearnerLevel
from apps.anatomy.models import AnatomyStructure
from apps.assets.models import ModelAsset
from apps.common.constants import ContentState
from apps.study.models import GuidedTour, OrganStudyProfile, ViewPreset


class StudyProfileListSerializer(serializers.ModelSerializer):
    structure_id = serializers.CharField(source="structure.id", read_only=True)
    structure_name = serializers.CharField(source="structure.name", read_only=True)
    system_id = serializers.CharField(source="structure.system_id", read_only=True)
    model_id = serializers.CharField(source="model_asset.model_id", read_only=True)
    model_version = serializers.CharField(source="model_asset.model_version", read_only=True)

    class Meta:
        model = OrganStudyProfile
        fields = [
            "id",
            "structure_id",
            "structure_name",
            "system_id",
            "model_id",
            "model_version",
            "version",
            "state",
            "learner_level",
            "estimated_study_minutes",
            "clinical_reviewer",
            "review_date",
            "educational_use_notice",
        ]
        read_only_fields = fields


class GuidedTourListSerializer(serializers.ModelSerializer):
    profile_id = serializers.UUIDField(source="profile.id", read_only=True)
    structure_id = serializers.CharField(source="profile.structure_id", read_only=True)
    model_id = serializers.CharField(source="model_asset.model_id", read_only=True)
    model_version = serializers.CharField(source="model_asset.model_version", read_only=True)
    step_count = serializers.SerializerMethodField()

    class Meta:
        model = GuidedTour
        fields = [
            "id",
            "profile_id",
            "structure_id",
            "title",
            "description",
            "version",
            "state",
            "model_id",
            "model_version",
            "clinical_reviewer",
            "review_date",
            "step_count",
        ]
        read_only_fields = fields

    def get_step_count(self, obj: GuidedTour) -> int:
        return obj.steps.count()


class ViewPresetSerializer(serializers.ModelSerializer):
    model_id = serializers.CharField(source="model_asset.model_id", read_only=True)
    model_version = serializers.CharField(source="model_asset.model_version", read_only=True)

    class Meta:
        model = ViewPreset
        fields = [
            "id",
            "name",
            "model_asset",
            "model_id",
            "model_version",
            "camera",
            "visible_ids",
            "isolated_group",
            "opacity_by_component",
        ]
        read_only_fields = ["id", "model_id", "model_version"]


class AdminStudyProfileCreateSerializer(serializers.Serializer):
    structure_id = serializers.PrimaryKeyRelatedField(queryset=AnatomyStructure.objects.all())
    model_asset_id = serializers.PrimaryKeyRelatedField(queryset=ModelAsset.objects.all())
    learner_level = serializers.ChoiceField(
        choices=LearnerLevel.choices,
        default=LearnerLevel.INTERMEDIATE,
    )
    estimated_study_minutes = serializers.IntegerField(min_value=1, default=30)
    references = serializers.ListField(child=serializers.DictField(), required=False, default=list)


class AdminStudySectionUpsertSerializer(serializers.Serializer):
    body_text = serializers.CharField(allow_blank=True)
    linked_structure_ids = serializers.ListField(
        child=serializers.CharField(),
        required=False,
        default=list,
    )
    view_preset_id = serializers.PrimaryKeyRelatedField(
        queryset=ViewPreset.objects.all(),
        required=False,
        allow_null=True,
        default=None,
    )
    references = serializers.ListField(child=serializers.DictField(), required=False, default=list)


class AdminLifecycleTransitionSerializer(serializers.Serializer):
    target_state = serializers.ChoiceField(choices=ContentState.choices)
    clinical_reviewer = serializers.CharField(max_length=150, required=False, allow_blank=True)
    review_date = serializers.DateField(required=False, allow_null=True)


class AdminGuidedTourCreateSerializer(serializers.Serializer):
    profile_id = serializers.PrimaryKeyRelatedField(queryset=OrganStudyProfile.objects.all())
    title = serializers.CharField(max_length=200)
    description = serializers.CharField(required=False, allow_blank=True, default="")


class AdminTourStepUpsertSerializer(serializers.Serializer):
    order = serializers.IntegerField(min_value=1)
    title = serializers.CharField(max_length=200)
    text = serializers.CharField()
    target_ids = serializers.ListField(child=serializers.CharField(), required=False, default=list)
    view_preset_id = serializers.PrimaryKeyRelatedField(
        queryset=ViewPreset.objects.all(),
        required=False,
        allow_null=True,
        default=None,
    )
