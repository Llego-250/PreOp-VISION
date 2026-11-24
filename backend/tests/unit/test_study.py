"""Unit tests for apps.study models, 13-section ordering, presets, tours, and governance.

Traces to:
- SRS §6.2 (13 standard sections in fixed order), §6.4 (clinical governance, immutable versioning)
- SRS FR-012, FR-033 (opacity 10-100%, step <=10%), FR-037..041, FR-046, FR-047
- SRS ASSET-010 (exact immutable model version pinning)
- Test Plan TC-07, TC-12, TC-14, TC-15, TC-16, TC-17, TC-21
"""

from __future__ import annotations

from datetime import date

import pytest

from apps.anatomy.models import AnatomyStructure, AnatomySystem
from apps.assets.services import (
    approve_model_clinical_review,
    attach_and_validate_manifest,
    mark_manual_interaction_tested,
    publish_model_asset,
    register_candidate_asset,
)
from apps.common.constants import ContentState, ErrorCode
from apps.common.exceptions import DomainError


def _setup_liver_and_model(admin_user):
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
    unmapped_nerve = AnatomyStructure.objects.create(
        id="hepatic_plexus",
        system=digestive,
        body_region="abdomen",
        name="Hepatic nerve plexus",
        slug="hepatic-plexus",
        review_state=ContentState.PUBLISHED,
    )
    asset = register_candidate_asset(
        actor=admin_user,
        model_id="abdomen_ref",
        model_version="3.2.0",
        display_name="Abdomen Model v3.2",
        anatomical_scope="regional",
        asset_uri="https://cdn.preopvision.example/models/abdomen_ref/3.2.0/model.glb",
        source_name="Z-Anatomy",
        source_url="https://github.com/Z-Anatomy/Models-of-human-anatomy",
        source_version_or_commit="v3.2",
        creator="Z-Anatomy",
        acquisition_date=date(2026, 11, 1),
        original_format="blend",
        published_format="glb",
        file_size=25_000_000,
        checksum="sha256:11223344",
        license_identifier="CC-BY-SA-4.0",
        license_url="https://creativecommons.org/licenses/by-sa/4.0/",
        attribution_text="Z-Anatomy CC BY-SA 4.0",
        modification_summary="Optimized GLB",
        redistribution_notes="CC BY-SA 4.0",
        units_and_scale={"unit": "meter", "scale_factor": 1.0},
        coordinate_system={
            "up": "+Y",
            "forward": "+Z",
            "anatomical_orientation": "anterior_facing",
        },
        default_camera={
            "position": [0, 1, 2],
            "target": [0, 0.8, 0],
            "fov": 45,
            "near": 0.05,
            "far": 100,
        },
        bounds={"min": [-0.4, 0.5, -0.3], "max": [0.4, 1.3, 0.3]},
    )
    attach_and_validate_manifest(
        asset=asset,
        actor=admin_user,
        payload={
            "components": [
                {
                    "anatomy_id": "liver",
                    "scene_node_ids": ["node_liver"],
                    "mesh_ids": ["mesh_liver"],
                    "capability_flags": {
                        "selectable": True,
                        "highlightable": True,
                        "hideable": True,
                        "isolatable": True,
                        "opacity_adjustable": True,
                    },
                },
                {
                    "anatomy_id": "hepatic_portal_vein",
                    "scene_node_ids": ["node_pv"],
                    "mesh_ids": ["mesh_pv"],
                    "capability_flags": {
                        "selectable": True,
                        "highlightable": True,
                        "hideable": True,
                        "isolatable": False,
                        "opacity_adjustable": True,
                    },
                },
            ],
            "visibility_groups": [
                {
                    "name": "portal_triad_group",
                    "component_ids": ["liver", "hepatic_portal_vein"],
                }
            ],
        },
    )
    approve_model_clinical_review(
        asset=asset,
        actor=admin_user,
        reviewer_name="Dr. Elena Rostova",
        review_date=date(2026, 11, 12),
    )
    mark_manual_interaction_tested(asset=asset, actor=admin_user)
    publish_model_asset(asset=asset, actor=admin_user)
    return liver, portal_vein, unmapped_nerve, asset


@pytest.mark.unit
@pytest.mark.django_db
def test_standard_study_sections_fixed_order_is_exactly_13():
    from apps.study.constants import STANDARD_SECTION_ORDER, StudySectionType

    assert len(STANDARD_SECTION_ORDER) == 13
    assert STANDARD_SECTION_ORDER[0] == StudySectionType.OVERVIEW
    assert STANDARD_SECTION_ORDER[10] == StudySectionType.SURGICAL_ANATOMY_NOTES
    assert STANDARD_SECTION_ORDER[12] == StudySectionType.REFERENCES


@pytest.mark.unit
@pytest.mark.django_db
def test_view_preset_validates_opacity_range_10_to_100_and_visibility_group(content_admin_user):
    """FR-033, TC-12: Opacity range must be 10-100%; isolated_group must exist on pinned model."""
    from apps.study.services import create_view_preset

    _, _, _, asset = _setup_liver_and_model(content_admin_user)

    # Opacity below 10% rejected
    with pytest.raises(DomainError) as exc1:
        create_view_preset(
            actor=content_admin_user,
            name="Bad Opacity Low",
            model_asset=asset,
            camera={"position": [0, 1, 1.5], "target": [0, 0.9, 0]},
            visible_ids=["liver"],
            opacity_by_component={"liver": 5},
        )
    assert exc1.value.code == ErrorCode.INVALID_OPACITY_VALUE

    # Opacity above 100% rejected
    with pytest.raises(DomainError) as exc2:
        create_view_preset(
            actor=content_admin_user,
            name="Bad Opacity High",
            model_asset=asset,
            camera={"position": [0, 1, 1.5], "target": [0, 0.9, 0]},
            visible_ids=["liver"],
            opacity_by_component={"liver": 120},
        )
    assert exc2.value.code == ErrorCode.INVALID_OPACITY_VALUE

    # Unknown isolated_group rejected
    with pytest.raises(DomainError) as exc3:
        create_view_preset(
            actor=content_admin_user,
            name="Bad Group",
            model_asset=asset,
            camera={"position": [0, 1, 1.5], "target": [0, 0.9, 0]},
            visible_ids=["liver"],
            isolated_group="nonexistent_group",
        )
    assert exc3.value.code == ErrorCode.VALIDATION_ERROR

    # Valid Portal triad preset succeeds
    preset = create_view_preset(
        actor=content_admin_user,
        name="Portal triad",
        model_asset=asset,
        camera={"position": [0.2, 0.95, 1.1], "target": [0.0, 0.9, 0.0]},
        visible_ids=["liver", "hepatic_portal_vein"],
        isolated_group="portal_triad_group",
        opacity_by_component={"liver": 40, "hepatic_portal_vein": 100},
    )
    assert preset.model_asset_id == asset.id


@pytest.mark.unit
@pytest.mark.django_db
def test_study_profile_governance_gate_and_immutable_new_version(content_admin_user):
    """SRS §6.4, 06-state-machines.md 6a: Publishing requires clinical reviewer, review date, references; published profile cannot be mutated."""
    from apps.study.constants import StudySectionType
    from apps.study.services import (
        create_new_profile_version,
        create_study_profile,
        transition_study_profile_state,
        upsert_study_section,
    )

    liver, portal_vein, _, asset = _setup_liver_and_model(content_admin_user)

    profile = create_study_profile(
        actor=content_admin_user,
        structure=liver,
        model_asset=asset,
        learner_level="intermediate",
        estimated_study_minutes=45,
        references=[],  # Missing references initially
    )

    # Submitting for review without clinical reviewer/date/references MUST fail (06-state-machines.md)
    with pytest.raises(DomainError) as exc_info:
        transition_study_profile_state(
            profile=profile,
            target_state=ContentState.IN_REVIEW,
            actor=content_admin_user,
        )
    assert exc_info.value.code == ErrorCode.GOVERNANCE_METADATA_INCOMPLETE

    # Populate metadata & a section, then complete Draft -> InReview -> Approved -> Published
    profile.references = [{"citation": "Gray's Anatomy, 42nd ed.", "accessed": "2026-11-12"}]
    profile.save(update_fields=["references"])

    upsert_study_section(
        profile=profile,
        section_type=StudySectionType.OVERVIEW,
        body_text="The liver is the largest internal organ and metabolic gland.",
        linked_structure_ids=[portal_vein.id],
        actor=content_admin_user,
    )

    transition_study_profile_state(
        profile=profile,
        target_state=ContentState.IN_REVIEW,
        actor=content_admin_user,
        clinical_reviewer="Dr. Elena Rostova",
        review_date=date(2026, 11, 12),
    )
    transition_study_profile_state(
        profile=profile,
        target_state=ContentState.APPROVED,
        actor=content_admin_user,
    )
    transition_study_profile_state(
        profile=profile,
        target_state=ContentState.PUBLISHED,
        actor=content_admin_user,
    )

    # Published profile cannot have sections mutated in place
    with pytest.raises(DomainError) as mut_exc:
        upsert_study_section(
            profile=profile,
            section_type=StudySectionType.OVERVIEW,
            body_text="Illegal direct edit",
            actor=content_admin_user,
        )
    assert mut_exc.value.code == ErrorCode.IMMUTABLE_PUBLISHED_CONTENT

    # Cloning into new draft version v2 succeeds cleanly
    v2 = create_new_profile_version(profile=profile, actor=content_admin_user)
    assert v2.version == 2
    assert v2.state == ContentState.DRAFT
    assert v2.sections.count() == profile.sections.count()


@pytest.mark.unit
@pytest.mark.django_db
def test_guided_tour_has_no_scoring_fields_and_preserves_step_order(content_admin_user):
    """FR-041, TC-17: Guided tours are ordered and strictly unscored."""
    from apps.study.models import GuidedTour
    from apps.study.services import (
        add_tour_step,
        create_guided_tour,
        create_study_profile,
        transition_study_profile_state,
    )

    liver, portal_vein, _, asset = _setup_liver_and_model(content_admin_user)
    profile = create_study_profile(
        actor=content_admin_user,
        structure=liver,
        model_asset=asset,
        learner_level="intermediate",
        references=[{"citation": "Gray's Anatomy 42nd ed."}],
    )
    transition_study_profile_state(
        profile=profile,
        target_state=ContentState.IN_REVIEW,
        actor=content_admin_user,
        clinical_reviewer="Dr. Elena Rostova",
        review_date=date(2026, 11, 12),
    )
    transition_study_profile_state(
        profile=profile, target_state=ContentState.APPROVED, actor=content_admin_user
    )
    transition_study_profile_state(
        profile=profile, target_state=ContentState.PUBLISHED, actor=content_admin_user
    )

    tour = create_guided_tour(
        actor=content_admin_user,
        profile=profile,
        title="Hepatobiliary Walkthrough",
        description="Step-by-step orientation around the liver and portal triad.",
    )
    for idx in range(1, 9):
        add_tour_step(
            tour=tour,
            order=idx,
            title=f"Step {idx}",
            text=f"Inspect anatomical landmark {idx}.",
            target_ids=["liver" if idx % 2 else portal_vein.id],
            actor=content_admin_user,
        )

    assert tour.steps.count() == 8
    assert list(tour.steps.values_list("order", flat=True)) == list(range(1, 9))

    # Confirm ZERO scoring/grading/timer fields exist on GuidedTour (SRS §2.2, FR-041)
    field_names = {f.name for f in GuidedTour._meta.get_fields()}
    for forbidden in ("score", "passing_score", "max_score", "time_limit", "grade", "attempts"):
        assert forbidden not in field_names
