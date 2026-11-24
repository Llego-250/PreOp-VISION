"""Asset acceptance workflow services (SRS §7.4-7.6, ASSET-001..010, 07-sequences.md 7d)."""
from __future__ import annotations

from datetime import date
from typing import Any

from django.db import transaction
from rest_framework import status

from apps.accounts.models import User
from apps.assets.models import (
    CAPABILITY_KEYS,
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
def register_candidate_asset(*, actor: User, **kwargs: Any) -> ModelAsset:
    """Steps 1-2 of §7.6: Discover & review terms; reject if license/provenance missing (ASSET-003)."""
    provenance_errors = validate_provenance_and_license(kwargs)
    if provenance_errors:
        raise DomainError(
            code=ErrorCode.LICENSE_OR_PROVENANCE_MISSING,
            message="Asset rejected because license, provenance, or redistribution permissions are incomplete.",
            status_code=status.HTTP_400_BAD_REQUEST,
            details={"errors": provenance_errors},
        )

    model_id = kwargs["model_id"]
    model_version = kwargs["model_version"]
    if ModelAsset.objects.filter(model_id=model_id, model_version=model_version).exists():
        raise DomainError(
            code=ErrorCode.CONFLICT,
            message=f"Model asset '{model_id}@{model_version}' already exists.",
            status_code=status.HTTP_409_CONFLICT,
        )

    asset = ModelAsset.objects.create(
        **kwargs,
        technical_review_status=ReviewStatus.PENDING,
        clinical_review_status=ReviewStatus.PENDING,
        publication_status=ContentState.DRAFT,
    )
    record_audit_event(
        actor=actor,
        action="model_asset.registered",
        entity_type="model_asset",
        entity_id=f"{asset.model_id}@{asset.model_version}",
        change_summary=f"Registered candidate ModelAsset {asset.model_id}@{asset.model_version} ({asset.license_identifier})",
    )
    return asset


@transaction.atomic
def attach_and_validate_manifest(
    *,
    asset: ModelAsset,
    payload: dict[str, Any],
    actor: User,
) -> ModelAsset:
    """Steps 4-5 of §7.6: Attach semantic manifest and run automated validation checks."""
    ensure_mutable_draft(asset.publication_status, entity_label="model asset")

    errors = validate_manifest_payload(asset=asset, payload=payload)
    if errors:
        asset.technical_review_status = ReviewStatus.REJECTED
        asset.save(update_fields=["technical_review_status", "updated_at"])
        raise DomainError(
            code=ErrorCode.MANIFEST_VALIDATION_FAILED,
            message="Manifest validation failed; fix all reported issues before proceeding.",
            status_code=status.HTTP_400_BAD_REQUEST,
            details={"errors": errors},
        )

    # Replace draft components and visibility groups atomically
    asset.components.all().delete()
    asset.visibility_groups.all().delete()

    for comp in payload.get("components", []):
        flags = comp.get("capability_flags") or {}
        normalized_flags = {key: bool(flags.get(key, False)) for key in CAPABILITY_KEYS}
        normalized_flags["layer_membership"] = list(flags.get("layer_membership", []))

        ModelComponent.objects.create(
            model_asset=asset,
            anatomy_id=comp["anatomy_id"],
            scene_node_ids=list(comp.get("scene_node_ids") or []),
            mesh_ids=list(comp.get("mesh_ids") or []),
            laterality=comp.get("laterality") or Laterality.NOT_APPLICABLE,
            anatomical_system=comp.get("anatomical_system") or "",
            region=comp.get("region") or "",
            parent_anatomy_id=comp.get("parent_anatomy_id") or "",
            capability_flags=normalized_flags,
            validation_status=ValidationStatus.PASSED,
        )

    for grp in payload.get("visibility_groups", []):
        VisibilityGroup.objects.create(
            model_asset=asset,
            name=grp["name"],
            component_ids=list(grp.get("component_ids") or []),
            dependency_rules=dict(grp.get("dependency_rules") or {}),
        )

    asset.technical_review_status = ReviewStatus.APPROVED
    if asset.publication_status == ContentState.DRAFT:
        asset.publication_status = ContentState.IN_REVIEW
    asset.save(update_fields=["technical_review_status", "publication_status", "updated_at"])

    record_audit_event(
        actor=actor,
        action="model_asset.manifest_validated",
        entity_type="model_asset",
        entity_id=f"{asset.model_id}@{asset.model_version}",
        change_summary=(
            f"Validated manifest for {asset.model_id}@{asset.model_version} "
            f"({asset.components.count()} components, {asset.visibility_groups.count()} groups)"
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
    """Record clinical reviewer approval for terminology, laterality, and anatomical completeness."""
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
        content_ref=f"model_asset:{asset.model_id}@{asset.model_version}",
        entity_type="model_asset",
        entity_id=f"{asset.model_id}@{asset.model_version}",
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
    """Record completion of manual 3D interaction QA (ASSET-007)."""
    ensure_mutable_draft(asset.publication_status, entity_label="model asset")
    asset.manual_interaction_tested = True
    asset.save(update_fields=["manual_interaction_tested", "updated_at"])
    record_audit_event(
        actor=actor,
        action="model_asset.manual_qa_passed",
        entity_type="model_asset",
        entity_id=f"{asset.model_id}@{asset.model_version}",
        change_summary=f"Marked manual 3D interaction QA passed for {asset.model_id}@{asset.model_version}",
    )
    return asset


@transaction.atomic
def publish_model_asset(*, asset: ModelAsset, actor: User) -> ModelAsset:
    """Step 7 of §7.6: Publish immutable model version once ALL technical, clinical, and manual QA gates pass."""
    ensure_mutable_draft(asset.publication_status, entity_label="model asset")

    missing_gates: list[str] = []
    if asset.technical_review_status != ReviewStatus.APPROVED:
        missing_gates.append("Automated manifest validation (technical_review_status=approved) required.")
    if asset.clinical_review_status != ReviewStatus.APPROVED:
        missing_gates.append("Clinical review approval (clinical_review_status=approved) required.")

    has_component_caps = any(
        any(bool((comp.capability_flags or {}).get(k, False)) for k in CAPABILITY_KEYS)
        for comp in asset.components.all()
    )
    if has_component_caps and not asset.manual_interaction_tested:
        missing_gates.append(
            "Manual interaction testing must pass before advertising component capabilities (ASSET-007)."
        )

    if missing_gates:
        raise DomainError(
            code=ErrorCode.ASSET_NOT_VALIDATED,
            message="Model asset cannot be published until all QA and review gates pass.",
            status_code=status.HTTP_409_CONFLICT,
            details={"missing_gates": missing_gates},
        )

    asset.publication_status = ContentState.PUBLISHED
    asset.save(update_fields=["publication_status", "updated_at"])
    record_audit_event(
        actor=actor,
        action="model_asset.published",
        entity_type="model_asset",
        entity_id=f"{asset.model_id}@{asset.model_version}",
        change_summary=f"Published immutable ModelAsset {asset.model_id}@{asset.model_version}",
    )
    return asset
