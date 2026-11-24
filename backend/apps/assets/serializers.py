"""Serializers for 3D ModelAsset registration, manifest upload, and admin inspection."""

from __future__ import annotations

from rest_framework import serializers

from apps.assets.models import ModelAsset


class ModelAssetSummarySerializer(serializers.ModelSerializer):
    class Meta:
        model = ModelAsset
        fields = [
            "id",
            "model_id",
            "model_version",
            "display_name",
            "anatomical_scope",
            "asset_uri",
            "published_format",
            "file_size",
            "checksum",
            "license_identifier",
            "is_fused_mesh",
            "manual_interaction_tested",
            "technical_review_status",
            "clinical_review_status",
            "publication_status",
            "created_at",
        ]
        read_only_fields = fields


class AdminModelCandidateCreateSerializer(serializers.Serializer):
    model_id = serializers.SlugField(max_length=128)
    model_version = serializers.CharField(max_length=64)
    display_name = serializers.CharField(max_length=200)
    anatomical_scope = serializers.CharField(max_length=64, default="full_body")
    asset_uri = serializers.CharField(max_length=500)
    source_name = serializers.CharField(max_length=200, allow_blank=True, default="")
    source_url = serializers.URLField(max_length=500, allow_blank=True, default="")
    source_version_or_commit = serializers.CharField(max_length=128, allow_blank=True, default="")
    creator = serializers.CharField(max_length=200, allow_blank=True, default="")
    acquisition_date = serializers.DateField(required=False, allow_null=True)
    original_format = serializers.CharField(max_length=32, allow_blank=True, default="")
    published_format = serializers.CharField(max_length=16, default="glb")
    file_size = serializers.IntegerField(min_value=1)
    size_exception_approved = serializers.BooleanField(default=False)
    checksum = serializers.CharField(max_length=128, allow_blank=True, default="")
    license_identifier = serializers.CharField(max_length=128, allow_blank=True, default="")
    license_url = serializers.URLField(max_length=500, allow_blank=True, default="")
    attribution_text = serializers.CharField(allow_blank=True, default="")
    modification_summary = serializers.CharField(required=False, allow_blank=True, default="")
    redistribution_notes = serializers.CharField(allow_blank=True, default="")
    units_and_scale = serializers.DictField(default=dict)
    coordinate_system = serializers.DictField(default=dict)
    default_camera = serializers.DictField(default=dict)
    bounds = serializers.DictField(default=dict)
    is_fused_mesh = serializers.BooleanField(default=False)


class AdminManifestUploadSerializer(serializers.Serializer):
    available_scene_nodes = serializers.ListField(
        child=serializers.CharField(),
        required=False,
        default=list,
    )
    available_mesh_ids = serializers.ListField(
        child=serializers.CharField(),
        required=False,
        default=list,
    )
    components = serializers.ListField(child=serializers.DictField(), default=list)
    visibility_groups = serializers.ListField(child=serializers.DictField(), default=list)


class AdminModelClinicalReviewSerializer(serializers.Serializer):
    reviewer_name = serializers.CharField(max_length=150)
    review_date = serializers.DateField()
    notes = serializers.CharField(required=False, allow_blank=True, default="")
