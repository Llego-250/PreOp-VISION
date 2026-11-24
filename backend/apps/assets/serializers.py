"""Serializers for 3D ModelAsset metadata and admin intake workflow."""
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
        read_only_fields = [
            "id",
            "technical_review_status",
            "clinical_review_status",
            "publication_status",
            "created_at",
        ]


class AdminModelCandidateCreateSerializer(serializers.Serializer):
    model_id = serializers.SlugField(max_length=128)
    model_version = serializers.CharField(max_length=64)
    display_name = serializers.CharField(max_length=200)
    anatomical_scope = serializers.CharField(max_length=100)
    asset_uri = serializers.URLField(max_length=500)
    source_name = serializers.CharField(max_length=200, allow_blank=True, default="")
    source_url = serializers.URLField(max_length=500, allow_blank=True, default="")
    source_version_or_commit = serializers.CharField(max_length=128, allow_blank=True, default="")
    creator = serializers.CharField(max_length=200, allow_blank=True, default="")
    acquisition_date = serializers.DateField(required=False, allow_null=True)
    original_format = serializers.CharField(max_length=32, allow_blank=True, default="")
    published_format = serializers.CharField(max_length=32, default="glb")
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


class AdminClinicalReviewApproveSerializer(serializers.Serializer):
    reviewer_name = serializers.CharField(max_length=150)
    review_date = serializers.DateField()
    notes = serializers.CharField(required=False, allow_blank=True, default="")
