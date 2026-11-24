"""3D ModelAsset, ModelComponent, and VisibilityGroup models (SRS §7.2, §7.5, 03-data-model.md)."""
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


CAPABILITY_KEYS = (
    "selectable",
    "highlightable",
    "hideable",
    "isolatable",
    "opacity_adjustable",
)


class ModelAsset(UUIDTimeStampedModel):
    """Curated, immutable-once-published 3D anatomy asset record (SRS §7.5, ASSET-001..010).

    3D binary assets (GLB/glTF) are hosted in S3-compatible object storage + CDN via asset_uri.
    Django NEVER streams GLB files through application workers (SRS §8.2, NFR-013).
    """

    model_id = models.SlugField(max_length=128, db_index=True)
    model_version = models.CharField(max_length=64, db_index=True)
    display_name = models.CharField(max_length=200)
    anatomical_scope = models.CharField(max_length=100)
    asset_uri = models.URLField(max_length=500)

    # Provenance & Licensing (ASSET-001, ASSET-002, ASSET-003)
    source_name = models.CharField(max_length=200)
    source_url = models.URLField(max_length=500)
    source_version_or_commit = models.CharField(max_length=128)
    creator = models.CharField(max_length=200)
    acquisition_date = models.DateField()
    original_format = models.CharField(max_length=32)
    published_format = models.CharField(max_length=32, default="glb")
    file_size = models.PositiveBigIntegerField(help_text="Published GLB/glTF file size in bytes.")
    size_exception_approved = models.BooleanField(default=False)
    checksum = models.CharField(max_length=128)
    license_identifier = models.CharField(max_length=128)
    license_url = models.URLField(max_length=500)
    attribution_text = models.TextField()
    modification_summary = models.TextField(blank=True)
    redistribution_notes = models.TextField()

    # Manifest spatial & camera metadata (SRS §7.2)
    units_and_scale = models.JSONField(default=dict)
    coordinate_system = models.JSONField(default=dict)
    default_camera = models.JSONField(default=dict)
    bounds = models.JSONField(default=dict)

    # Capability & QA gates (SRS §7.3, ASSET-007)
    is_fused_mesh = models.BooleanField(
        default=False,
        help_text="Fused meshes have no semantic submeshes; all component controls stay disabled.",
    )
    manual_interaction_tested = models.BooleanField(default=False)
    clinical_review_status = models.CharField(
        max_length=20,
        choices=ReviewStatus.choices,
        default=ReviewStatus.PENDING,
        db_index=True,
    )
    clinical_reviewer = models.CharField(max_length=150, blank=True)
    clinical_review_date = models.DateField(null=True, blank=True)
    technical_review_status = models.CharField(
        max_length=20,
        choices=ReviewStatus.choices,
        default=ReviewStatus.PENDING,
        db_index=True,
    )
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
                name="uniq_model_asset_id_version",
            ),
        ]

    def __str__(self) -> str:
        return f"{self.model_id}@{self.model_version} ({self.publication_status})"


class ModelComponent(UUIDTimeStampedModel):
    """Explicit manifest mapping from a PreOp Vision anatomy_id to scene nodes/meshes (SRS §7.5)."""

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
    anatomical_system = models.CharField(max_length=64, blank=True)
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
                name="uniq_model_component_anatomy",
            ),
        ]

    def __str__(self) -> str:
        return f"{self.model_asset.model_id}@{self.model_asset.model_version}:{self.anatomy_id}"

    @property
    def model_id(self) -> str:
        return self.model_asset.model_id

    @property
    def model_version(self) -> str:
        return self.model_asset.model_version

    def has_mapped_geometry(self) -> bool:
        return bool(self.scene_node_ids or self.mesh_ids)

    def effective_capabilities(self) -> dict[str, Any]:
        """Compute strictly gated runtime capabilities (FR-035, ASSET-007, 05-capability-gating.md)."""
        declared = self.capability_flags or {}
        can_advertise = (
            not self.model_asset.is_fused_mesh
            and self.has_mapped_geometry()
            and self.validation_status == ValidationStatus.PASSED
            and self.model_asset.manual_interaction_tested
        )
        result: dict[str, Any] = {
            key: bool(can_advertise and declared.get(key, False))
            for key in CAPABILITY_KEYS
        }
        result["layer_membership"] = list(declared.get("layer_membership", []))
        return result

    def disabled_reasons(self) -> dict[str, str]:
        """Return explicit user-facing reasons for every disabled 3D capability (FR-034, TC-13)."""
        caps = self.effective_capabilities()
        reasons: dict[str, str] = {}
        for key in CAPABILITY_KEYS:
            if caps[key]:
                continue
            if self.model_asset.is_fused_mesh:
                reasons[key] = (
                    "This whole-body model is a fused mesh without separate submeshes; "
                    "component controls are disabled."
                )
            elif not self.has_mapped_geometry():
                reasons[key] = TEXT_ONLY_UNAVAILABLE_REASON
            elif self.validation_status != ValidationStatus.PASSED or not self.model_asset.manual_interaction_tested:
                reasons[key] = "Mesh mapping has not completed automated validation and interaction QA."
            elif key == "isolatable":
                reasons[key] = "No valid isolation visibility group is declared for this structure."
            else:
                reasons[key] = f"The '{key}' control is not supported for this structure in this model version."
        return reasons


class VisibilityGroup(UUIDTimeStampedModel):
    """Named visibility and isolation group declared in a model manifest (SRS §7.2, FR-030)."""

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
                name="uniq_model_visibility_group_name",
            ),
        ]

    def __str__(self) -> str:
        return f"{self.model_asset.model_id}:{self.name}"
