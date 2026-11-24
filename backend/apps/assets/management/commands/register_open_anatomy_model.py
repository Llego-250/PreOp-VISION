"""Register the Open Anatomy 3D male body as a model asset (SRS §7.4–7.6, ASSET-001…010).

The authored mapping lives in apps/assets/data/open_anatomy_3d_male.json and the derived
GLB is produced by `npm run model:open-anatomy` (frontend/scripts/prepare-open-anatomy.mjs).

Default: register + validate the manifest and leave the asset as a draft awaiting clinical
review and manual interaction testing (the real §7.6 workflow).

    python manage.py register_open_anatomy_model

Development only (DEBUG=True): also record the review gates and publish, like seed_preop_data.

    python manage.py register_open_anatomy_model --dev-publish
"""
from __future__ import annotations

import hashlib
import json
import struct
from datetime import date
from pathlib import Path
from typing import Any

from django.conf import settings
from django.core.management.base import BaseCommand, CommandError

from apps.accounts.constants import RoleCode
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

DATA_FILE = Path(__file__).resolve().parents[2] / "data" / "open_anatomy_3d_male.json"
REPO_ROOT = Path(__file__).resolve().parents[5]
DEV_REVIEWER = "Dr. Elena Rostova, MD (Anatomy Review Board)"


def glb_node_names(path: Path) -> set[str]:
    """Read scene node names from a GLB's JSON chunk (data only; nothing is executed)."""
    with path.open("rb") as handle:
        magic, _version, _length = struct.unpack("<4sII", handle.read(12))
        if magic != b"glTF":
            raise CommandError(f"{path} is not a GLB file.")
        chunk_length, chunk_type = struct.unpack("<I4s", handle.read(8))
        if chunk_type != b"JSON":
            raise CommandError(f"{path} has no JSON chunk.")
        gltf = json.loads(handle.read(chunk_length))
    return {node.get("name", "") for node in gltf.get("nodes", [])}


class Command(BaseCommand):
    help = "Register (and optionally publish in development) the Open Anatomy 3D male reference model."

    def add_arguments(self, parser) -> None:
        parser.add_argument("--glb", type=Path, default=None, help="Path to the derived GLB (defaults to frontend/public + asset_uri).")
        parser.add_argument("--dev-publish", action="store_true", help="DEBUG only: record review gates and publish.")

    def handle(self, *args: Any, **options: Any) -> None:
        spec = json.loads(DATA_FILE.read_text())
        if "checksum" not in spec:
            raise CommandError("Mapping has no checksum yet. Run `npm run model:open-anatomy` in frontend/ first.")

        # ASSET-004/005: the GLB we validate is exactly the one the manifest describes.
        glb_path: Path = options["glb"] or REPO_ROOT / "frontend" / "public" / spec["asset_uri"].lstrip("/")
        if not glb_path.exists():
            raise CommandError(f"Derived GLB not found at {glb_path}.")
        digest = "sha256:" + hashlib.sha256(glb_path.read_bytes()).hexdigest()
        if digest != spec["checksum"]:
            raise CommandError("GLB checksum does not match the mapping; rebuild with `npm run model:open-anatomy`.")
        nodes = glb_node_names(glb_path)
        missing_nodes = [c["node"] for c in spec["components"] if c["node"] not in nodes]
        if missing_nodes:
            raise CommandError(f"Mapped nodes missing from the GLB: {', '.join(missing_nodes)}")

        published_ids = set(
            AnatomyStructure.objects.filter(
                id__in=[c["anatomy_id"] for c in spec["components"]],
                review_state=ContentState.PUBLISHED,
            ).values_list("id", flat=True)
        )
        components = [c for c in spec["components"] if c["anatomy_id"] in published_ids]
        skipped = [c["anatomy_id"] for c in spec["components"] if c["anatomy_id"] not in published_ids]
        if skipped:
            self.stdout.write(self.style.WARNING(f"Skipping components with no published catalogue record: {', '.join(skipped)}"))
        mapped = {c["anatomy_id"] for c in components}

        admin = next((u for u in User.objects.filter(is_active=True).order_by("created_at") if u.has_any_role({RoleCode.CONTENT_ADMIN})), None)
        if admin is None:
            raise CommandError("No active content administrator exists to act as the registering user.")

        asset = ModelAsset.objects.filter(model_id=spec["model_id"], model_version=spec["model_version"]).first()
        if asset is None:
            source = spec["source"]
            asset = register_candidate_asset(
                actor=admin,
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
                actor=admin,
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
            self.stdout.write(self.style.SUCCESS(f"Registered {asset} with {len(components)} validated components (draft)."))
        else:
            self.stdout.write(f"{asset} already exists ({asset.publication_status}); versions are immutable.")

        if not options["dev_publish"]:
            if asset.publication_status != ContentState.PUBLISHED:
                self.stdout.write("Next: clinical review, manual interaction testing, then publish (SRS §7.6).")
            return
        if not settings.DEBUG:
            raise CommandError("--dev-publish is only allowed with DEBUG=True.")
        if asset.publication_status == ContentState.PUBLISHED:
            self.stdout.write(self.style.SUCCESS(f"{asset} is already published."))
            return
        if asset.clinical_review_status != ReviewStatus.APPROVED:
            approve_model_clinical_review(asset=asset, actor=admin, reviewer_name=DEV_REVIEWER, review_date=date.today(), notes="Development sign-off.")
        if not asset.manual_interaction_tested:
            mark_manual_interaction_tested(asset=asset, actor=admin)
        publish_model_asset(asset=asset, actor=admin)
        self.stdout.write(self.style.SUCCESS(f"Published {asset} (development)."))
