"""Unit tests for apps.assets models, manifest validation, and capability gating.

Traces to:
- SRS §7.1-7.6, ASSET-001..ASSET-010
- SRS FR-023, FR-024, FR-030, FR-034, FR-035
- 05-capability-gating.md & 07-sequences.md (7d)
- Test Plan §4 (validated manifest, fused mesh, broken manifest), TC-09, TC-13
"""

from __future__ import annotations

from datetime import date

import pytest

from apps.anatomy.models import AnatomyStructure, AnatomySystem
from apps.common.constants import ContentState, ErrorCode
from apps.common.exceptions import DomainError


def _make_published_structures():
    digestive = AnatomySystem.objects.create(
        id="digestive",
        name="Digestive system",
        display_order=1,
        publication_status=ContentState.PUBLISHED,
    )
    liver = AnatomyStructure.objects.create(
        id="liver",
        system=digestive,
        body_region="abdomen",
        name="Liver",
        slug="liver",
        review_state=ContentState.PUBLISHED,
    )
    portal_vein = AnatomyStructure.objects.create(
        id="hepatic_portal_vein",
        system=digestive,
        body_region="abdomen",
        name="Hepatic portal vein",
        slug="hepatic-portal-vein",
        review_state=ContentState.PUBLISHED,
    )
    return digestive, liver, portal_vein


def _valid_candidate_kwargs():
    return {
        "model_id": "full_body_ref",
        "model_version": "3.2.0",
        "display_name": "Full-Body Reference Model v3.2",
        "anatomical_scope": "full_body",
        "asset_uri": "https://cdn.preopvision.example/models/full_body_ref/3.2.0/model.glb",
        "source_name": "Z-Anatomy",
        "source_url": "https://github.com/Z-Anatomy/Models-of-human-anatomy",
        "source_version_or_commit": "v3.2-abc123",
        "creator": "Z-Anatomy Contributors",
        "acquisition_date": date(2026, 11, 1),
        "original_format": "blend",
        "published_format": "glb",
        "file_size": 42_000_000,
        "checksum": "sha256:0123456789abcdef0123456789abcdef0123456789abcdef0123456789abcdef",
        "license_identifier": "CC-BY-SA-4.0",
        "license_url": "https://creativecommons.org/licenses/by-sa/4.0/",
        "attribution_text": "Derived from Z-Anatomy (CC BY-SA 4.0).",
        "modification_summary": "Exported to Draco-optimized GLB preserving semantic node IDs.",
        "redistribution_notes": "Redistribute under CC BY-SA 4.0 with attribution.",
        "units_and_scale": {"unit": "meter", "scale_factor": 1.0},
        "coordinate_system": {
            "up": "+Y",
            "forward": "+Z",
            "anatomical_orientation": "anterior_facing",
        },
        "default_camera": {
            "position": [0.0, 1.0, 2.8],
            "target": [0.0, 0.9, 0.0],
            "fov": 45,
            "near": 0.05,
            "far": 100.0,
        },
        "bounds": {"min": [-0.5, 0.0, -0.3], "max": [0.5, 1.8, 0.3]},
    }


@pytest.mark.unit
@pytest.mark.django_db
def test_asset_003_rejects_candidate_missing_license_or_provenance(content_admin_user):
    """ASSET-001..003: Reject asset when license, provenance, or redistribution terms cannot be established."""
    from apps.assets.services import register_candidate_asset

    kwargs = _valid_candidate_kwargs()
    kwargs["license_identifier"] = ""
    with pytest.raises(DomainError) as exc_info:
        register_candidate_asset(actor=content_admin_user, **kwargs)
    assert exc_info.value.code == ErrorCode.LICENSE_OR_PROVENANCE_MISSING

    kwargs2 = _valid_candidate_kwargs()
    kwargs2["redistribution_notes"] = ""
    with pytest.raises(DomainError) as exc_info2:
        register_candidate_asset(actor=content_admin_user, **kwargs2)
    assert exc_info2.value.code == ErrorCode.LICENSE_OR_PROVENANCE_MISSING


@pytest.mark.unit
@pytest.mark.django_db
def test_manifest_validator_rejects_broken_nodes_duplicates_and_invalid_isolation(
    content_admin_user,
):
    """SRS §7.3, FR-030, ASSET-005..006: Reject broken node refs, duplicate IDs, and isolatable without group."""
    from apps.assets.services import register_candidate_asset
    from apps.assets.validators import validate_manifest_payload

    _make_published_structures()
    asset = register_candidate_asset(actor=content_admin_user, **_valid_candidate_kwargs())

    # 1. Duplicate anatomy_id + broken scene node reference + isolatable without visibility group
    bad_payload = {
        "available_scene_nodes": ["node_liver_01"],
        "available_mesh_ids": ["mesh_liver_01"],
        "components": [
            {
                "anatomy_id": "liver",
                "scene_node_ids": ["node_liver_01", "node_missing_99"],
                "mesh_ids": ["mesh_liver_01"],
                "laterality": "right",
                "anatomical_system": "digestive",
                "region": "abdomen",
                "capability_flags": {
                    "selectable": True,
                    "highlightable": True,
                    "hideable": True,
                    "isolatable": True,
                    "opacity_adjustable": True,
                },
            },
            {
                "anatomy_id": "liver",  # Duplicate!
                "scene_node_ids": ["node_liver_01"],
                "mesh_ids": ["mesh_liver_01"],
                "capability_flags": {"selectable": True},
            },
        ],
        "visibility_groups": [],  # Missing isolation group for isolatable liver!
    }
    errors = validate_manifest_payload(asset=asset, payload=bad_payload)
    joined = " ".join(errors).lower()
    assert "duplicate" in joined
    assert "node_missing_99" in joined
    assert "visibility_group" in joined or "isolatable" in joined


@pytest.mark.unit
@pytest.mark.django_db
def test_fused_mesh_disables_all_component_controls_and_rejects_advertised_capabilities(
    content_admin_user,
):
    """SRS §7.3 Hard limitation, FR-035, TC-13: Fused mesh cannot advertise component capabilities."""
    from apps.assets.services import register_candidate_asset
    from apps.assets.validators import validate_manifest_payload

    _make_published_structures()
    kwargs = _valid_candidate_kwargs()
    kwargs["model_id"] = "fused_body_test"
    kwargs["is_fused_mesh"] = True
    asset = register_candidate_asset(actor=content_admin_user, **kwargs)

    # Attempting to declare selectable=True on a fused mesh MUST fail validation
    bad_payload = {
        "components": [
            {
                "anatomy_id": "liver",
                "scene_node_ids": ["whole_body_fused"],
                "mesh_ids": ["mesh_whole_body"],
                "capability_flags": {
                    "selectable": True,
                    "hideable": True,
                },
            }
        ],
        "visibility_groups": [],
    }
    errors = validate_manifest_payload(asset=asset, payload=bad_payload)
    assert any("fused" in err.lower() for err in errors)


@pytest.mark.unit
@pytest.mark.django_db
def test_asset_007_blocks_publication_without_validation_and_manual_testing(content_admin_user):
    """ASSET-007: Cannot publish a model with component capabilities until automated QA, clinical review, and manual testing pass."""
    from apps.assets.services import (
        approve_model_clinical_review,
        attach_and_validate_manifest,
        mark_manual_interaction_tested,
        publish_model_asset,
        register_candidate_asset,
    )

    _make_published_structures()
    asset = register_candidate_asset(actor=content_admin_user, **_valid_candidate_kwargs())

    valid_payload = {
        "available_scene_nodes": ["node_liver_01", "node_pv_01"],
        "available_mesh_ids": ["mesh_liver_01", "mesh_pv_01"],
        "components": [
            {
                "anatomy_id": "liver",
                "scene_node_ids": ["node_liver_01"],
                "mesh_ids": ["mesh_liver_01"],
                "laterality": "right",
                "anatomical_system": "digestive",
                "region": "abdomen",
                "capability_flags": {
                    "selectable": True,
                    "highlightable": True,
                    "hideable": True,
                    "isolatable": True,
                    "opacity_adjustable": True,
                    "layer_membership": ["digestive_layer"],
                },
            },
            {
                "anatomy_id": "hepatic_portal_vein",
                "scene_node_ids": ["node_pv_01"],
                "mesh_ids": ["mesh_pv_01"],
                "laterality": "midline",
                "anatomical_system": "digestive",
                "region": "abdomen",
                "capability_flags": {
                    "selectable": True,
                    "highlightable": True,
                    "hideable": True,
                    "isolatable": False,
                    "opacity_adjustable": True,
                    "layer_membership": ["vascular_layer"],
                },
            },
        ],
        "visibility_groups": [
            {
                "name": "hepatobiliary_group",
                "component_ids": ["liver", "hepatic_portal_vein"],
                "dependency_rules": {"require_parent_visible": False},
            }
        ],
    }

    attach_and_validate_manifest(asset=asset, payload=valid_payload, actor=content_admin_user)

    # Not clinically reviewed or manually tested yet -> publish MUST fail
    with pytest.raises(DomainError) as exc1:
        publish_model_asset(asset=asset, actor=content_admin_user)
    assert exc1.value.code == ErrorCode.ASSET_NOT_VALIDATED

    approve_model_clinical_review(
        asset=asset,
        actor=content_admin_user,
        reviewer_name="Dr. Elena Rostova",
        review_date=date(2026, 11, 12),
    )
    # Still missing manual interaction testing -> MUST fail (ASSET-007)
    with pytest.raises(DomainError) as exc2:
        publish_model_asset(asset=asset, actor=content_admin_user)
    assert exc2.value.code == ErrorCode.ASSET_NOT_VALIDATED

    mark_manual_interaction_tested(asset=asset, actor=content_admin_user)
    published = publish_model_asset(asset=asset, actor=content_admin_user)
    assert published.publication_status == ContentState.PUBLISHED
