"""Asset ingestion, validation, review, and immutable publication services (SRS §7.6, ASSET-001..010)."""

from __future__ import annotations

from datetime import date
from typing import Any

from django.db import transaction
from rest_framework import status

from apps.accounts.models import User
from apps.anatomy.models import AnatomyStructure
from apps.assets.models import (
    BOOLEAN_CAPABILITY_KEYS,
    Laterality,
    ModelAsset,
    ModelComponent,
    ReviewStatus,
    ValidationStatus,
    VisibilityGroup,
)
from apps.assets.validators import validate_manifest_payload, validate_provenance_and_license
from apps.common.constants import ContentState, ErrorCode
from apps.common.exceptions import DomainError
from apps.governance.models import ReviewDecision, ReviewKind
from apps.governance.services import (
    ensure_mutable_draft,
    record_audit_event,
    record_content_review,
)


@transaction.atomic
def register_candidate_asset(*, actor: User, **data: Any) -> ModelAsset:
    """Step 1-2 of §7.6 asset acceptance workflow: verify provenance & license before registering."""
    errors = validate_provenance_and_license(data)
    if errors:
        raise DomainError(
            code=ErrorCode.LICENSE_OR_PROVENANCE_MISSING,
            message="Asset rejected because mandatory license, provenance, or redistribution metadata is missing (ASSET-003).",
            status_code=status.HTTP_400_BAD_REQUEST,
            details={"errors": errors},
        )

    model_id = data["model_id"]
    model_version = data["model_version"]
    if ModelAsset.objects.filter(model_id=model_id, model_version=model_version).exists():
        raise DomainError(
            code=ErrorCode.CONFLICT,
            message=f"Model asset '{model_id}' version '{model_version}' already exists (versions are immutable).",
            status_code=status.HTTP_409_CONFLICT,
        )

    asset = ModelAsset.objects.create(
        model_id=model_id,
        model_version=model_version,
        display_name=data["display_name"],
        anatomical_scope=data.get("anatomical_scope", "full_body"),
        asset_uri=data["asset_uri"],
        source_name=data["source_name"],
        source_url=data["source_url"],
        source_version_or_commit=data["source_version_or_commit"],
        creator=data["creator"],
        acquisition_date=data["acquisition_date"],
        original_format=data["original_format"],
        published_format=data.get("published_format", "glb"),
        file_size=data["file_size"],
        size_exception_approved=bool(data.get("size_exception_approved", False)),
        checksum=data["checksum"],
        license_identifier=data["license_identifier"],
        license_url=data["license_url"],
        attribution_text=data["attribution_text"],
        modification_summary=data.get("modification_summary", ""),
        redistribution_notes=data["redistribution_notes"],
        units_and_scale=data.get("units_and_scale", {}),
        coordinate_system=data.get("coordinate_system", {}),
        default_camera=data.get("default_camera", {}),
        bounds=data.get("bounds", {}),
        is_fused_mesh=bool(data.get("is_fused_mesh", False)),
        publication_status=ContentState.DRAFT,
    )
    record_audit_event(
        actor=actor,
        action="model_asset.registered",
        entity_type="model_asset",
        entity_id=str(asset),
        change_summary=f"Registered candidate ModelAsset {asset} ({asset.license_identifier})",
    )
    return asset


@transaction.atomic
def attach_and_validate_manifest(
    *,
    asset: ModelAsset,
    payload: dict[str, Any],
    actor: User,
) -> ModelAsset:
    """Step 4-5 of §7.6: validate manifest mappings and persist components & visibility groups."""
    ensure_mutable_draft(asset.publication_status, entity_label="model asset")

    errors = validate_manifest_payload(asset=asset, payload=payload)
    if errors:
        asset.technical_review_status = ReviewStatus.REJECTED
        asset.save(update_fields=["technical_review_status", "updated_at"])
        raise DomainError(
            code=ErrorCode.MANIFEST_VALIDATION_FAILED,
            message="Model manifest failed automated validation (§7.3).",
            status_code=status.HTTP_400_BAD_REQUEST,
            details={"errors": errors},
        )

    asset.components.all().delete()
    asset.visibility_groups.all().delete()

    structures_by_id = {
        s.id: s
        for s in AnatomyStructure.objects.filter(
            id__in=[c["anatomy_id"] for c in payload.get("components", [])]
        )
    }

    for comp_data in payload.get("components", []):
        structure = structures_by_id[comp_data["anatomy_id"]]
        flags = comp_data.get("capability_flags") or {}
        normalized_flags = {
            **{k: bool(flags.get(k, False)) for k in BOOLEAN_CAPABILITY_KEYS},
            "layer_membership": list(flags.get("layer_membership", [])),
        }
        ModelComponent.objects.create(
            model_asset=asset,
            anatomy=structure,
            scene_node_ids=list(comp_data.get("scene_node_ids") or []),
            mesh_ids=list(comp_data.get("mesh_ids") or []),
            laterality=comp_data.get("laterality", Laterality.NOT_APPLICABLE),
            anatomical_system=comp_data.get("anatomical_system", structure.system_id),
            region=comp_data.get("region", structure.body_region),
            parent_anatomy_id=comp_data.get("parent_anatomy_id") or (structure.parent_id or ""),
            capability_flags=normalized_flags,
            validation_status=ValidationStatus.PASSED,
        )

    for group_data in payload.get("visibility_groups", []):
        VisibilityGroup.objects.create(
            model_asset=asset,
            name=group_data["name"].strip(),
            component_ids=list(group_data.get("component_ids") or []),
            dependency_rules=dict(group_data.get("dependency_rules") or {}),
        )

    asset.technical_review_status = ReviewStatus.APPROVED
    asset.publication_status = ContentState.IN_REVIEW
    asset.save(update_fields=["technical_review_status", "publication_status", "updated_at"])

    record_audit_event(
        actor=actor,
        action="model_asset.manifest_validated",
        entity_type="model_asset",
        entity_id=str(asset),
        change_summary=(
            f"Validated manifest for {asset}: "
            f"{asset.components.count()} components, {asset.visibility_groups.count()} visibility groups"
        ),
    )
    return asset


@transaction.atomic
def approve_model_clinical_review(
    *,
    asset: ModelAsset,
    actor: User,
    reviewer_name: str,
    review_date: date,
    notes: str = "",
) -> ModelAsset:
    """Record clinical review sign-off for a ModelAsset."""
    ensure_mutable_draft(asset.publication_status, entity_label="model asset")
    asset.clinical_review_status = ReviewStatus.APPROVED
    asset.clinical_reviewer = reviewer_name.strip()
    asset.clinical_review_date = review_date
    if asset.technical_review_status == ReviewStatus.APPROVED:
        asset.publication_status = ContentState.APPROVED
    asset.save(
        update_fields=[
            "clinical_review_status",
            "clinical_reviewer",
            "clinical_review_date",
            "publication_status",
            "updated_at",
        ]
    )
    record_content_review(
        content_ref=f"model_asset:{asset}",
        entity_type="model_asset",
        entity_id=str(asset),
        reviewer=actor,
        reviewer_name=reviewer_name,
        review_kind=ReviewKind.CLINICAL,
        review_date=review_date,
        decision=ReviewDecision.APPROVED,
        notes=notes,
    )
    return asset


@transaction.atomic
def mark_manual_interaction_tested(*, asset: ModelAsset, actor: User) -> ModelAsset:
    """Record completion of manual 3D interaction testing (ASSET-007)."""
    ensure_mutable_draft(asset.publication_status, entity_label="model asset")
    asset.manual_interaction_tested = True
    asset.save(update_fields=["manual_interaction_tested", "updated_at"])
    record_audit_event(
        actor=actor,
        action="model_asset.manual_tested",
        entity_type="model_asset",
        entity_id=str(asset),
        change_summary=f"Manual interaction testing passed for {asset}",
    )
    return asset


@transaction.atomic
def publish_model_asset(*, asset: ModelAsset, actor: User) -> ModelAsset:
    """Publish an immutable model version only after technical QA, clinical review, and manual testing pass."""
    ensure_mutable_draft(asset.publication_status, entity_label="model asset")

    missing_gates: list[str] = []
    if asset.technical_review_status != ReviewStatus.APPROVED:
        missing_gates.append("automated manifest validation (technical_review_status)")
    if asset.clinical_review_status != ReviewStatus.APPROVED:
        missing_gates.append("clinical review approval (clinical_review_status)")
    if not asset.is_fused_mesh and not asset.manual_interaction_tested:
        missing_gates.append("manual interaction testing (ASSET-007)")

    if missing_gates:
        raise DomainError(
            code=ErrorCode.ASSET_NOT_VALIDATED,
            message="Model asset cannot be published until all mandatory QA gates pass.",
            status_code=status.HTTP_409_CONFLICT,
            details={"missing_gates": missing_gates},
        )

    asset.publication_status = ContentState.PUBLISHED
    asset.save(update_fields=["publication_status", "updated_at"])
    record_audit_event(
        actor=actor,
        action="model_asset.published",
        entity_type="model_asset",
        entity_id=str(asset),
        change_summary=f"Published immutable ModelAsset {asset}",
    )
    return asset
