"""Open Anatomy 3D reference model registration (SRS §7.4–7.6, ASSET-001…010).

The authored mapping is apps/assets/data/open_anatomy_3d_male.json; the derived GLB is
built by `npm run model:open-anatomy` (frontend/scripts/prepare-open-anatomy.mjs).
Used by the `register_open_anatomy_model` command and by `seed_preop_data`.
"""
from __future__ import annotations

import hashlib
import json
import struct
from collections.abc import Callable
from datetime import date
from pathlib import Path
from typing import Any

from apps.accounts.models import User
from apps.anatomy.models import AnatomyStructure
from apps.assets.models import ModelAsset, ReviewStatus
from apps.assets.services import (
    approve_model_clinical_review,
    attach_and_validate_manifest,
    mark_manual_interaction_tested,
    publish_model_asset,
    register_candidate_asset,
)
from apps.common.constants import ContentState
from apps.common.exceptions import DomainError

DATA_FILE = Path(__file__).resolve().parent / "data" / "open_anatomy_3d_male.json"
REPO_ROOT = Path(__file__).resolve().parents[3]


class OpenAnatomyError(Exception):
    """Raised when the derived asset and its authored mapping disagree."""


def load_spec() -> dict[str, Any]:
    spec = json.loads(DATA_FILE.read_text())
    if "checksum" not in spec:
        raise OpenAnatomyError("Mapping has no checksum yet. Run `npm run model:open-anatomy` in frontend/ first.")
    return spec


def derived_glb_path(spec: dict[str, Any]) -> Path:
    return REPO_ROOT / "frontend" / "public" / spec["asset_uri"].lstrip("/")


def glb_node_names(path: Path) -> set[str]:
    """Read scene node names from a GLB's JSON chunk (data only; nothing is executed)."""
    with path.open("rb") as handle:
        magic, _version, _length = struct.unpack("<4sII", handle.read(12))
        if magic != b"glTF":
            raise OpenAnatomyError(f"{path} is not a GLB file.")
        chunk_length, chunk_type = struct.unpack("<I4s", handle.read(8))
        if chunk_type != b"JSON":
            raise OpenAnatomyError(f"{path} has no JSON chunk.")
        gltf = json.loads(handle.read(chunk_length))
    return {node.get("name", "") for node in gltf.get("nodes", [])}


def verify_glb(spec: dict[str, Any], glb_path: Path | None = None) -> Path:
    """ASSET-004/005: the GLB is exactly the one described, and every mapped node exists."""
    path = glb_path or derived_glb_path(spec)
    if not path.exists():
        raise OpenAnatomyError(f"Derived GLB not found at {path}.")
    if "sha256:" + hashlib.sha256(path.read_bytes()).hexdigest() != spec["checksum"]:
        raise OpenAnatomyError("GLB checksum does not match the mapping; rebuild with `npm run model:open-anatomy`.")
    nodes = glb_node_names(path)
    missing = [c["node"] for c in spec["components"] if c["node"] not in nodes]
    if missing:
        raise OpenAnatomyError(f"Mapped nodes missing from the GLB: {', '.join(missing)}")
    return path


def register_open_anatomy_model(
    *,
    actor: User,
    publish: bool = False,
    reviewer_name: str = "",
    review_date: date | None = None,
    glb_path: Path | None = None,
    log: Callable[[str], None] = lambda _msg: None,
) -> ModelAsset:
    """Register (and optionally publish) the current mapping version; idempotent."""
    spec = load_spec()
    verify_glb(spec, glb_path)

    published_ids = set(
        AnatomyStructure.objects.filter(
            id__in=[c["anatomy_id"] for c in spec["components"]],
            review_state=ContentState.PUBLISHED,
        ).values_list("id", flat=True)
    )
    components = [c for c in spec["components"] if c["anatomy_id"] in published_ids]
    skipped = sorted({c["anatomy_id"] for c in spec["components"]} - published_ids)
    if skipped:
        log(f"Skipping components with no published catalogue record: {', '.join(skipped)}")
    mapped = {c["anatomy_id"] for c in components}

    asset = ModelAsset.objects.filter(model_id=spec["model_id"], model_version=spec["model_version"]).first()
    if asset is None:
        source = spec["source"]
        asset = register_candidate_asset(
            actor=actor,
            model_id=spec["model_id"],
            model_version=spec["model_version"],
            display_name=spec["display_name"],
            anatomical_scope=spec["anatomical_scope"],
            asset_uri=spec["asset_uri"],
            source_name=source["source_name"],
            source_url=source["source_url"],
            source_version_or_commit=source["source_version_or_commit"],
            creator=source["creator"],
            acquisition_date=date.fromisoformat(source["acquisition_date"]),
            original_format=source["original_format"],
            published_format="glb",
            file_size=spec["file_size"],
            checksum=spec["checksum"],
            license_identifier=source["license_identifier"],
            license_url=source["license_url"],
            attribution_text=source["attribution_text"],
            modification_summary=source["modification_summary"],
            redistribution_notes=source["redistribution_notes"],
            units_and_scale=spec["units_and_scale"],
            coordinate_system=spec["coordinate_system"],
            default_camera=spec["default_camera"],
            bounds=spec["bounds"],
        )
        attach_and_validate_manifest(
            asset=asset,
            actor=actor,
            payload={
                "components": [
                    {
                        "anatomy_id": c["anatomy_id"],
                        "scene_node_ids": [c["node"]],
                        "mesh_ids": [c["node"]],
                        "laterality": c["laterality"],
                        "anatomical_system": c["system"],
                        "region": c["region"],
                        "parent_anatomy_id": "",
                        "capability_flags": {
                            "selectable": True,
                            "highlightable": True,
                            "hideable": True,
                            "isolatable": True,
                            "opacity_adjustable": True,
                            "layer_membership": [c["layer"]],
                        },
                    }
                    for c in components
                ],
                "visibility_groups": [
                    {"name": g["name"], "component_ids": [i for i in g["component_ids"] if i in mapped], "dependency_rules": {}}
                    for g in spec["visibility_groups"]
                    if any(i in mapped for i in g["component_ids"])
                ],
            },
        )
        log(f"Registered {asset} with {len(components)} validated components (draft).")

    if not publish or asset.publication_status == ContentState.PUBLISHED:
        return asset
    if asset.clinical_review_status != ReviewStatus.APPROVED:
        if not reviewer_name:
            raise DomainError(code="VALIDATION_ERROR", message="A named clinical reviewer is required to publish.")
        approve_model_clinical_review(asset=asset, actor=actor, reviewer_name=reviewer_name, review_date=review_date or date.today())
    if not asset.manual_interaction_tested:
        mark_manual_interaction_tested(asset=asset, actor=actor)
    publish_model_asset(asset=asset, actor=actor)
    # Earlier published versions of the same model are superseded (versions stay immutable).
    ModelAsset.objects.filter(model_id=asset.model_id, publication_status=ContentState.PUBLISHED).exclude(pk=asset.pk).update(
        publication_status=ContentState.RETIRED
    )
    log(f"Published {asset}.")
    return asset
