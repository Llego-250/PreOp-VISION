"""Automated manifest and provenance validators (SRS §7.3, §7.4 ASSET-001..010)."""

from __future__ import annotations

from typing import Any

from apps.anatomy.models import AnatomyStructure
from apps.assets.models import BOOLEAN_CAPABILITY_KEYS, ModelAsset

MAX_DEFAULT_MODEL_BYTES = 80 * 1024 * 1024  # NFR-002: <= 80 MB unless exception approved
ALLOWED_RUNTIME_FORMATS = frozenset({"glb", "gltf"})


def validate_provenance_and_license(data: dict[str, Any]) -> list[str]:
    """Enforce ASSET-001, ASSET-002, and ASSET-003 before registering any candidate asset."""
    required_fields = (
        "source_name",
        "source_url",
        "source_version_or_commit",
        "creator",
        "acquisition_date",
        "original_format",
        "checksum",
        "license_identifier",
        "license_url",
        "attribution_text",
        "redistribution_notes",
    )
    errors: list[str] = []
    for field in required_fields:
        val = data.get(field)
        if val is None or (isinstance(val, str) and not val.strip()):
            errors.append(
                f"Mandatory provenance/license field '{field}' is missing (ASSET-001..003)."
            )
    return errors


def _validate_asset_metadata(asset: ModelAsset) -> list[str]:
    errors: list[str] = []
    if not (
        asset.asset_uri.startswith("https://")
        or asset.asset_uri.startswith("http://")
        or asset.asset_uri.startswith("/models/")
    ):
        errors.append(
            "asset_uri must be an approved HTTPS/HTTP CDN URI or '/models/' static path (§7.2, §8.2)."
        )
    if asset.published_format.lower() not in ALLOWED_RUNTIME_FORMATS:
        errors.append(
            f"Unsupported published_format '{asset.published_format}'; must be 'glb' or 'gltf' (§7.1)."
        )
    if asset.file_size <= 0:
        errors.append("Asset file_size must be positive.")
    elif asset.file_size > MAX_DEFAULT_MODEL_BYTES and not asset.size_exception_approved:
        errors.append(
            f"Asset file_size ({asset.file_size} bytes) exceeds 80 MB budget without approved exception (NFR-002)."
        )

    # Validate spatial metadata (§7.2)
    camera = asset.default_camera or {}
    for key in ("position", "target", "fov", "near", "far"):
        if key not in camera:
            errors.append(f"default_camera is missing required key '{key}' (§7.2).")

    bounds = asset.bounds or {}
    b_min = bounds.get("min")
    b_max = bounds.get("max")
    if (
        not isinstance(b_min, list)
        or not isinstance(b_max, list)
        or len(b_min) != 3
        or len(b_max) != 3
        or any(b_min[i] >= b_max[i] for i in range(3))
    ):
        errors.append(
            "bounds must provide 3-element 'min' and 'max' vectors with min < max (§7.2)."
        )

    if not asset.units_and_scale:
        errors.append("units_and_scale metadata is required (§7.2).")
    if not asset.coordinate_system:
        errors.append("coordinate_system metadata is required (§7.2).")

    return errors


def validate_manifest_payload(*, asset: ModelAsset, payload: dict[str, Any]) -> list[str]:
    """Validate component mappings, node/mesh refs, visibility groups, and capability rules (§7.3)."""
    errors = _validate_asset_metadata(asset)

    components = payload.get("components", [])
    visibility_groups = payload.get("visibility_groups", [])
    available_nodes = set(payload.get("available_scene_nodes", []))
    available_meshes = set(payload.get("available_mesh_ids", []))
    check_scene_graph = bool(available_nodes or available_meshes)

    if not isinstance(components, list):
        return [*errors, "'components' must be a list."]
    if not isinstance(visibility_groups, list):
        return [*errors, "'visibility_groups' must be a list."]

    # Pre-index valid visibility group membership for FR-030 isolation validation
    group_member_ids: set[str] = set()
    seen_group_names: set[str] = set()
    for group in visibility_groups:
        g_name = str(group.get("name", "")).strip()
        if not g_name:
            errors.append("Every visibility_group must define a non-empty 'name'.")
            continue
        if g_name in seen_group_names:
            errors.append(f"Duplicate visibility_group name '{g_name}'.")
        seen_group_names.add(g_name)
        c_ids = group.get("component_ids", [])
        if not isinstance(c_ids, list) or not c_ids:
            errors.append(f"visibility_group '{g_name}' must contain at least one component_id.")
        else:
            group_member_ids.update(str(cid) for cid in c_ids)

    seen_anatomy_ids: set[str] = set()
    requested_anatomy_ids = [
        str(c.get("anatomy_id", "")).strip() for c in components if c.get("anatomy_id")
    ]
    existing_anatomy_ids = set(
        AnatomyStructure.objects.filter(id__in=requested_anatomy_ids).values_list("id", flat=True)
    )

    for idx, comp in enumerate(components):
        anatomy_id = str(comp.get("anatomy_id", "")).strip()
        if not anatomy_id:
            errors.append(f"Component at index {idx} is missing mandatory 'anatomy_id'.")
            continue

        if anatomy_id in seen_anatomy_ids:
            errors.append(f"Duplicate semantic anatomy_id '{anatomy_id}' in manifest (§7.3).")
            continue
        seen_anatomy_ids.add(anatomy_id)

        if anatomy_id not in existing_anatomy_ids:
            errors.append(
                f"Component anatomy_id '{anatomy_id}' does not resolve to an existing catalogue AnatomyStructure."
            )

        node_ids = list(comp.get("scene_node_ids") or [])
        mesh_ids = list(comp.get("mesh_ids") or [])
        flags = comp.get("capability_flags") or {}
        any_3d_cap = any(bool(flags.get(k, False)) for k in BOOLEAN_CAPABILITY_KEYS)

        if asset.is_fused_mesh and any_3d_cap:
            errors.append(
                f"Fused mesh asset '{asset}' cannot declare component-level 3D capabilities for '{anatomy_id}' (§7.3)."
            )

        if any_3d_cap and not (node_ids or mesh_ids):
            errors.append(
                f"Component '{anatomy_id}' declares 3D capabilities but maps to no scene_node_ids or mesh_ids."
            )

        if check_scene_graph:
            for node_id in node_ids:
                if available_nodes and node_id not in available_nodes:
                    errors.append(
                        f"Broken scene node reference '{node_id}' for component '{anatomy_id}' (§7.3)."
                    )
            for mesh_id in mesh_ids:
                if available_meshes and mesh_id not in available_meshes:
                    errors.append(
                        f"Broken mesh reference '{mesh_id}' for component '{anatomy_id}' (§7.3)."
                    )

        if bool(flags.get("isolatable", False)) and anatomy_id not in group_member_ids:
            errors.append(
                f"Component '{anatomy_id}' declares isolatable=True without membership in a declared visibility_group (FR-030)."
            )

    # Verify visibility_groups only reference components present in this manifest
    for group in visibility_groups:
        g_name = str(group.get("name", "")).strip()
        for cid in group.get("component_ids", []):
            if str(cid) not in seen_anatomy_ids:
                errors.append(
                    f"visibility_group '{g_name}' references unmapped component_id '{cid}'."
                )

    return errors
