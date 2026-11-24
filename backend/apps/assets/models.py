"""3D ModelAsset, ModelComponent, and VisibilityGroup entities (SRS §7.2, §7.5, 03-data-model.md)."""

from __future__ import annotations

from typing import Any

from django.db import models

from apps.anatomy.models import AnatomyStructure
from apps.common.constants import TEXT_ONLY_UNAVAILABLE_REASON, ContentState
from apps.common.models import UUIDTimeStampedModel


class ReviewStatus(models.TextChoices):
    PENDING = "pending", "Pending"
    APPROVED = "approved", "Approved"
    REJECTED = "rejected", "Rejected"


class ValidationStatus(models.TextChoices):
    PENDING = "pending", "Pending"
    PASSED = "passed", "Passed"
    FAILED = "failed", "Failed"


class Laterality(models.TextChoices):
    LEFT = "left", "Left"
    RIGHT = "right", "Right"
    BILATERAL = "bilateral", "Bilateral"
    MIDLINE = "midline", "Midline"
    NOT_APPLICABLE = "not_applicable", "Not applicable"


BOOLEAN_CAPABILITY_KEYS = (
    "selectable",
    "highlightable",
    "hideable",
    "isolatable",
    "opacity_adjustable",
)


class ModelAsset(UUIDTimeStampedModel):
    """Curated, immutable-versioned 3D anatomical model record (SRS §7.5, ASSET-001..010).

    Note: Binary GLB/glTF files are hosted on S3-compatible object storage + CDN
    and referenced via `asset_uri`; Django NEVER serves GLB bytes through app workers.
    """

    model_id = models.SlugField(max_length=128, db_index=True)
    model_version = models.CharField(max_length=64, db_index=True)
    display_name = models.CharField(max_length=200)
    anatomical_scope = models.CharField(max_length=64, default="full_body")
    asset_uri = models.CharField(
        max_length=500,
        help_text="Approved CDN URL or static /models/ path (never streamed through Django).",
    )

    # Provenance (ASSET-001)
    source_name = models.CharField(max_length=200)
    source_url = models.URLField(max_length=500)
    source_version_or_commit = models.CharField(max_length=128)
    creator = models.CharField(max_length=200)
    acquisition_date = models.DateField()
    original_format = models.CharField(max_length=32)
    published_format = models.CharField(max_length=16, default="glb")
    file_size = models.BigIntegerField()
    size_exception_approved = models.BooleanField(default=False)
    checksum = models.CharField(max_length=128)

    # License & redistribution (ASSET-002, ASSET-003)
    license_identifier = models.CharField(max_length=128)
    license_url = models.URLField(max_length=500)
    attribution_text = models.TextField()
    modification_summary = models.TextField(blank=True)
    redistribution_notes = models.TextField()

    # Spatial manifest metadata (SRS §7.2)
    units_and_scale = models.JSONField(default=dict)
    coordinate_system = models.JSONField(default=dict)
    default_camera = models.JSONField(default=dict)
    bounds = models.JSONField(default=dict)

    # Segmentation & QA status (SRS §7.3, ASSET-007)
    is_fused_mesh = models.BooleanField(default=False)
    manual_interaction_tested = models.BooleanField(default=False)
    technical_review_status = models.CharField(
        max_length=20,
        choices=ReviewStatus.choices,
        default=ReviewStatus.PENDING,
        db_index=True,
    )
    clinical_review_status = models.CharField(
        max_length=20,
        choices=ReviewStatus.choices,
        default=ReviewStatus.PENDING,
        db_index=True,
    )
    clinical_reviewer = models.CharField(max_length=150, blank=True)
    clinical_review_date = models.DateField(null=True, blank=True)
    publication_status = models.CharField(
        max_length=20,
        choices=ContentState.choices,
        default=ContentState.DRAFT,
        db_index=True,
    )

    class Meta:
        db_table = "assets_model_asset"
        ordering = ["model_id", "-created_at"]
        constraints = [
            models.UniqueConstraint(
                fields=["model_id", "model_version"],
                name="uniq_model_id_version",
            ),
        ]

    def __str__(self) -> str:
        return f"{self.model_id}@{self.model_version}"


class ModelComponent(UUIDTimeStampedModel):
    """Semantic mapping from stable PreOp Vision anatomy ID to scene nodes/meshes (SRS §7.5)."""

    model_asset = models.ForeignKey(
        ModelAsset,
        on_delete=models.CASCADE,
        related_name="components",
    )
    anatomy = models.ForeignKey(
        AnatomyStructure,
        on_delete=models.PROTECT,
        related_name="model_components",
    )
    scene_node_ids = models.JSONField(default=list, blank=True)
    mesh_ids = models.JSONField(default=list, blank=True)
    laterality = models.CharField(
        max_length=20,
        choices=Laterality.choices,
        default=Laterality.NOT_APPLICABLE,
    )
    anatomical_system = models.CharField(max_length=100, blank=True)
    region = models.CharField(max_length=100, blank=True)
    parent_anatomy_id = models.CharField(max_length=128, blank=True)
    capability_flags = models.JSONField(default=dict)
    validation_status = models.CharField(
        max_length=20,
        choices=ValidationStatus.choices,
        default=ValidationStatus.PENDING,
        db_index=True,
    )

    class Meta:
        db_table = "assets_model_component"
        ordering = ["anatomy_id"]
        constraints = [
            models.UniqueConstraint(
                fields=["model_asset", "anatomy"],
                name="uniq_model_asset_anatomy",
            ),
        ]

    def __str__(self) -> str:
        return f"{self.model_asset} -> {self.anatomy_id}"

    def has_geometry_mapping(self) -> bool:
        return bool(self.scene_node_ids or self.mesh_ids)

    def effective_capabilities(self) -> dict[str, Any]:
        """Enforce manifest-only & ASSET-007/fused-mesh capability gating (05-capability-gating.md)."""
        raw = self.capability_flags or {}
        layers = list(raw.get("layer_membership", []))
        can_enable_3d = (
            not self.model_asset.is_fused_mesh
            and self.model_asset.manual_interaction_tested
            and self.validation_status == ValidationStatus.PASSED
            and self.has_geometry_mapping()
        )
        return {
            **{key: bool(raw.get(key, False)) and can_enable_3d for key in BOOLEAN_CAPABILITY_KEYS},
            "layer_membership": layers,
        }

    def capability_disabled_reasons(self) -> dict[str, str]:
        """Return explicit UI tooltip reasons for every unsupported 3D capability (FR-034, TC-13)."""
        effective = self.effective_capabilities()
        raw = self.capability_flags or {}
        reasons: dict[str, str] = {}
        for key in BOOLEAN_CAPABILITY_KEYS:
            if not effective[key]:
                if self.model_asset.is_fused_mesh:
                    reasons[key] = (
                        "Fused whole-body reference asset does not support individual component controls."
                    )
                elif not self.has_geometry_mapping():
                    reasons[key] = TEXT_ONLY_UNAVAILABLE_REASON
                elif (
                    self.validation_status != ValidationStatus.PASSED
                    or not self.model_asset.manual_interaction_tested
                ):
                    reasons[key] = (
                        "Component capability has not passed automated validation and manual interaction QA."
                    )
                elif not raw.get(key, False):
                    reasons[key] = (
                        f"Capability '{key}' is not declared in model manifest "
                        f"{self.model_asset.model_id} v{self.model_asset.model_version}."
                    )
        return reasons


class VisibilityGroup(UUIDTimeStampedModel):
    """Named layer/isolation group declared in the model manifest (SRS §7.2, FR-030)."""

    model_asset = models.ForeignKey(
        ModelAsset,
        on_delete=models.CASCADE,
        related_name="visibility_groups",
    )
    name = models.CharField(max_length=128)
    component_ids = models.JSONField(default=list)
    dependency_rules = models.JSONField(default=dict, blank=True)

    class Meta:
        db_table = "assets_visibility_group"
        ordering = ["name"]
        constraints = [
            models.UniqueConstraint(
                fields=["model_asset", "name"],
                name="uniq_model_visibility_group",
            ),
        ]

    def __str__(self) -> str:
        return f"{self.model_asset}:{self.name}"
