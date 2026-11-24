"""Read-only selectors for validated 3D manifests and semantic mesh resolution."""

from __future__ import annotations

from typing import Any

from apps.assets.models import BOOLEAN_CAPABILITY_KEYS, ModelAsset, ModelComponent
from apps.common.constants import ContentState


def get_published_model_asset(
    *,
    model_id: str,
    model_version: str | None = None,
) -> ModelAsset | None:
    """Return a published ModelAsset by exact version, or latest published version if omitted."""
    qs = (
        ModelAsset.objects.filter(
            model_id=model_id,
            publication_status=ContentState.PUBLISHED,
        )
        .prefetch_related("components__anatomy", "visibility_groups")
        .order_by("-created_at")
    )
    if model_version:
        return qs.filter(model_version=model_version).first()
    return qs.first()


def build_manifest_document(asset: ModelAsset) -> dict[str, Any]:
    """Assemble the canonical SRS §7.2 model manifest JSON document."""
    components_payload: list[dict[str, Any]] = []
    aggregate_caps = {key: False for key in BOOLEAN_CAPABILITY_KEYS}

    for comp in asset.components.select_related("anatomy").order_by("anatomy_id"):
        eff_caps = comp.effective_capabilities()
        for key in BOOLEAN_CAPABILITY_KEYS:
            if eff_caps[key]:
                aggregate_caps[key] = True
        components_payload.append(
            {
                "anatomy_id": comp.anatomy_id,
                "display_name": comp.anatomy.name,
                "scene_node_ids": comp.scene_node_ids,
                "mesh_ids": comp.mesh_ids,
                "laterality": comp.laterality,
                "anatomical_system": comp.anatomical_system or comp.anatomy.system_id,
                "region": comp.region or comp.anatomy.body_region,
                "parent_anatomy_id": comp.parent_anatomy_id or comp.anatomy.parent_id,
                "capabilities": eff_caps,
                "disabled_reasons": comp.capability_disabled_reasons(),
                "validation_status": comp.validation_status,
            }
        )

    groups_payload = [
        {
            "name": group.name,
            "component_ids": group.component_ids,
            "dependency_rules": group.dependency_rules,
        }
        for group in asset.visibility_groups.order_by("name")
    ]

    return {
        "model_id": asset.model_id,
        "model_version": asset.model_version,
        "display_name": asset.display_name,
        "anatomical_scope": asset.anatomical_scope,
        "asset_uri": asset.asset_uri,
        "published_format": asset.published_format,
        "file_size": asset.file_size,
        "checksum": asset.checksum,
        "is_fused_mesh": asset.is_fused_mesh,
        "units_and_scale": asset.units_and_scale,
        "coordinate_system": asset.coordinate_system,
        "default_camera": asset.default_camera,
        "bounds": asset.bounds,
        "capabilities": aggregate_caps,
        "components": components_payload,
        "visibility_groups": groups_payload,
        "license_and_provenance": {
            "source_name": asset.source_name,
            "source_url": asset.source_url,
            "source_version_or_commit": asset.source_version_or_commit,
            "creator": asset.creator,
            "acquisition_date": asset.acquisition_date.isoformat(),
            "original_format": asset.original_format,
            "license_identifier": asset.license_identifier,
            "license_url": asset.license_url,
            "attribution_text": asset.attribution_text,
            "modification_summary": asset.modification_summary,
            "redistribution_notes": asset.redistribution_notes,
        },
        "review_status": {
            "technical_review_status": asset.technical_review_status,
            "clinical_review_status": asset.clinical_review_status,
            "clinical_reviewer": asset.clinical_reviewer,
            "clinical_review_date": (
                asset.clinical_review_date.isoformat() if asset.clinical_review_date else None
            ),
            "manual_interaction_tested": asset.manual_interaction_tested,
            "publication_status": asset.publication_status,
        },
    }


def resolve_mesh_to_anatomy(
    *,
    asset: ModelAsset,
    mesh_id: str | None = None,
    scene_node_id: str | None = None,
) -> ModelComponent | None:
    """Resolve a 3D hit-test mesh/node ONLY via validated manifest mappings (FR-023, FR-024, TC-09).

    NEVER infers an anatomy ID from mesh or node names.
    """
    if asset.is_fused_mesh or not (mesh_id or scene_node_id):
        return None
    for comp in asset.components.select_related("anatomy").all():
        caps = comp.effective_capabilities()
        if not caps.get("selectable", False):
            continue
        if mesh_id and mesh_id in (comp.mesh_ids or []):
            return comp
        if scene_node_id and scene_node_id in (comp.scene_node_ids or []):
            return comp
    return None
