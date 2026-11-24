"""Serializers for published anatomy catalogue and content-admin authoring APIs."""

from __future__ import annotations

from typing import Any

from rest_framework import serializers

from apps.anatomy.models import (
    AnatomyStructure,
    AnatomyStructureVersion,
    AnatomySystem,
    RelationType,
    StructureRelation,
)
from apps.common.constants import (
    EDUCATIONAL_USE_NOTICE,
    MISSING_CONTENT_FALLBACK,
    ContentState,
)


def _with_fr012_fallback(value: str) -> str:
    return value.strip() if value and value.strip() else MISSING_CONTENT_FALLBACK


class AnatomySystemSerializer(serializers.ModelSerializer):
    published_structure_count = serializers.IntegerField(read_only=True, default=0)

    class Meta:
        model = AnatomySystem
        fields = [
            "id",
            "name",
            "description",
            "display_order",
            "publication_status",
            "published_structure_count",
        ]
        read_only_fields = ["publication_status", "published_structure_count"]


class AnatomyStructureListSerializer(serializers.ModelSerializer):
    system_id = serializers.CharField(source="system.id", read_only=True)
    system_name = serializers.CharField(source="system.name", read_only=True)
    parent_id = serializers.CharField(source="parent.id", read_only=True, default=None)
    has_published_study_profile = serializers.SerializerMethodField()

    class Meta:
        model = AnatomyStructure
        fields = [
            "id",
            "name",
            "slug",
            "system_id",
            "system_name",
            "parent_id",
            "body_region",
            "structure_group",
            "synonyms",
            "review_state",
            "version",
            "clinical_reviewer",
            "review_date",
            "has_published_study_profile",
        ]

    def get_has_published_study_profile(self, obj: AnatomyStructure) -> bool:
        if hasattr(obj, "study_profiles"):
            return obj.study_profiles.filter(state=ContentState.PUBLISHED).exists()
        return False


class RelatedStructureOutSerializer(serializers.ModelSerializer):
    target_id = serializers.CharField(source="target.id", read_only=True)
    target_name = serializers.CharField(source="target.name", read_only=True)

    class Meta:
        model = StructureRelation
        fields = ["id", "relation_type", "target_id", "target_name", "notes"]


class RelatedStructureInSerializer(serializers.ModelSerializer):
    source_id = serializers.CharField(source="source.id", read_only=True)
    source_name = serializers.CharField(source="source.name", read_only=True)

    class Meta:
        model = StructureRelation
        fields = ["id", "relation_type", "source_id", "source_name", "notes"]


class ChildStructureSummarySerializer(serializers.ModelSerializer):
    class Meta:
        model = AnatomyStructure
        fields = ["id", "name", "slug", "body_region", "structure_group", "version"]


class AnatomyStructureDetailSerializer(AnatomyStructureListSerializer):
    description = serializers.SerializerMethodField()
    location = serializers.SerializerMethodField()
    function = serializers.SerializerMethodField()
    related_structures = serializers.SerializerMethodField()
    incoming_relations = serializers.SerializerMethodField()
    children = serializers.SerializerMethodField()
    model_components = serializers.SerializerMethodField()
    educational_use_notice = serializers.SerializerMethodField()

    class Meta(AnatomyStructureListSerializer.Meta):
        fields = [
            *AnatomyStructureListSerializer.Meta.fields,
            "description",
            "location",
            "function",
            "related_structures",
            "incoming_relations",
            "children",
            "model_components",
            "educational_use_notice",
        ]

    def get_description(self, obj: AnatomyStructure) -> str:
        return _with_fr012_fallback(obj.description)

    def get_location(self, obj: AnatomyStructure) -> str:
        return _with_fr012_fallback(obj.location)

    def get_function(self, obj: AnatomyStructure) -> str:
        return _with_fr012_fallback(obj.function)

    def get_related_structures(self, obj: AnatomyStructure) -> list[dict[str, Any]]:
        relations = getattr(
            obj,
            "published_outgoing_relations",
            obj.outgoing_relations.filter(
                target__review_state=ContentState.PUBLISHED
            ).select_related("target"),
        )
        return RelatedStructureOutSerializer(relations, many=True).data

    def get_incoming_relations(self, obj: AnatomyStructure) -> list[dict[str, Any]]:
        relations = getattr(
            obj,
            "published_incoming_relations",
            obj.incoming_relations.filter(
                source__review_state=ContentState.PUBLISHED
            ).select_related("source"),
        )
        return RelatedStructureInSerializer(relations, many=True).data

    def get_children(self, obj: AnatomyStructure) -> list[dict[str, Any]]:
        children = getattr(
            obj,
            "published_children",
            obj.children.filter(review_state=ContentState.PUBLISHED).order_by("name"),
        )
        return ChildStructureSummarySerializer(children, many=True).data

    def get_model_components(self, obj: AnatomyStructure) -> list[dict[str, Any]]:
        """Return validated component mappings from published 3D model manifests if assets app is active."""
        if not hasattr(obj, "model_components"):
            return []
        request = self.context.get("request")
        model_id = request.query_params.get("model_id") if request else None
        model_version = request.query_params.get("model_version") if request else None

        qs = obj.model_components.filter(
            model_asset__publication_status=ContentState.PUBLISHED,
        ).select_related("model_asset")
        if model_id:
            qs = qs.filter(model_asset__model_id=model_id)
        if model_version:
            qs = qs.filter(model_asset__model_version=model_version)

        results: list[dict[str, Any]] = []
        for comp in qs:
            results.append(
                {
                    "model_id": comp.model_asset.model_id,
                    "model_version": comp.model_asset.model_version,
                    "anatomy_id": comp.anatomy_id,
                    "scene_node_ids": comp.scene_node_ids,
                    "mesh_ids": comp.mesh_ids,
                    "laterality": comp.laterality,
                    "capability_flags": comp.effective_capabilities(),
                    "validation_status": comp.validation_status,
                }
            )
        return results

    def get_educational_use_notice(self, obj: AnatomyStructure) -> str:
        return EDUCATIONAL_USE_NOTICE


class AdminStructureCreateSerializer(serializers.Serializer):
    id = serializers.SlugField(max_length=128)
    system = serializers.PrimaryKeyRelatedField(queryset=AnatomySystem.objects.all())
    parent = serializers.PrimaryKeyRelatedField(
        queryset=AnatomyStructure.objects.all(),
        required=False,
        allow_null=True,
    )
    body_region = serializers.CharField(
        max_length=100, required=False, allow_blank=True, default=""
    )
    structure_group = serializers.CharField(
        max_length=100, required=False, allow_blank=True, default=""
    )
    name = serializers.CharField(max_length=200)
    slug = serializers.SlugField(max_length=200)
    synonyms = serializers.ListField(
        child=serializers.CharField(max_length=150),
        required=False,
        default=list,
    )
    description = serializers.CharField(required=False, allow_blank=True, default="")
    location = serializers.CharField(required=False, allow_blank=True, default="")
    function = serializers.CharField(required=False, allow_blank=True, default="")


class AdminStructureUpdateSerializer(serializers.Serializer):
    system = serializers.PrimaryKeyRelatedField(
        queryset=AnatomySystem.objects.all(), required=False
    )
    parent = serializers.PrimaryKeyRelatedField(
        queryset=AnatomyStructure.objects.all(),
        required=False,
        allow_null=True,
    )
    body_region = serializers.CharField(max_length=100, required=False, allow_blank=True)
    structure_group = serializers.CharField(max_length=100, required=False, allow_blank=True)
    name = serializers.CharField(max_length=200, required=False)
    slug = serializers.SlugField(max_length=200, required=False)
    synonyms = serializers.ListField(
        child=serializers.CharField(max_length=150),
        required=False,
    )
    description = serializers.CharField(required=False, allow_blank=True)
    location = serializers.CharField(required=False, allow_blank=True)
    function = serializers.CharField(required=False, allow_blank=True)


class AdminStructureTransitionSerializer(serializers.Serializer):
    target_state = serializers.ChoiceField(choices=ContentState.choices)
    clinical_reviewer = serializers.CharField(max_length=150, required=False, allow_blank=True)
    review_date = serializers.DateField(required=False, allow_null=True)


class AnatomyStructureVersionSerializer(serializers.ModelSerializer):
    structure_id = serializers.CharField(source="structure.id", read_only=True)

    class Meta:
        model = AnatomyStructureVersion
        fields = [
            "id",
            "structure_id",
            "version",
            "name",
            "synonyms",
            "description",
            "location",
            "function",
            "review_state",
            "clinical_reviewer",
            "review_date",
            "created_at",
        ]
        read_only_fields = fields


class AdminRelationCreateSerializer(serializers.Serializer):
    source_id = serializers.PrimaryKeyRelatedField(queryset=AnatomyStructure.objects.all())
    target_id = serializers.PrimaryKeyRelatedField(queryset=AnatomyStructure.objects.all())
    relation_type = serializers.ChoiceField(choices=RelationType.choices)
    notes = serializers.CharField(required=False, allow_blank=True, default="")
