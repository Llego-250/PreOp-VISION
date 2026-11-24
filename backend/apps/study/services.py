"""Write services for study profiles, 13 sections, view presets, and guided tours."""

from __future__ import annotations

from datetime import date
from typing import Any

from django.db import transaction
from rest_framework import status

from apps.accounts.constants import LearnerLevel
from apps.accounts.models import User
from apps.anatomy.models import AnatomyStructure
from apps.assets.models import ModelAsset, VisibilityGroup
from apps.common.constants import EDUCATIONAL_USE_NOTICE, ContentState, ErrorCode
from apps.common.exceptions import DomainError
from apps.governance.services import (
    ensure_mutable_draft,
    record_audit_event,
    validate_state_transition,
)
from apps.study.constants import SECTION_ORDER_MAP, STANDARD_SECTION_ORDER
from apps.study.models import (
    EducatorRecommendation,
    GuidedTour,
    OrganStudyProfile,
    StudySection,
    TourStep,
    ViewPreset,
)


def _validate_opacity_map(opacity_map: dict[str, Any]) -> dict[str, int]:
    """Enforce SRS FR-033 / TC-12 opacity bounds: 10–100%."""
    cleaned: dict[str, int] = {}
    for anatomy_id, raw_value in (opacity_map or {}).items():
        if isinstance(raw_value, bool) or not isinstance(raw_value, (int, float)):
            raise DomainError(
                code=ErrorCode.INVALID_OPACITY_VALUE,
                message=f"Opacity value for '{anatomy_id}' must be a number between 10 and 100.",
                status_code=status.HTTP_400_BAD_REQUEST,
            )
        val = int(raw_value)
        if val < 10 or val > 100:
            raise DomainError(
                code=ErrorCode.INVALID_OPACITY_VALUE,
                message=f"Opacity for '{anatomy_id}' ({val}%) must be within 10–100% (FR-033).",
                status_code=status.HTTP_400_BAD_REQUEST,
                details={"anatomy_id": anatomy_id, "value": val, "min": 10, "max": 100},
            )
        cleaned[str(anatomy_id)] = val
    return cleaned


@transaction.atomic
def create_view_preset(
    *,
    actor: User,
    name: str,
    model_asset: ModelAsset,
    camera: dict[str, Any],
    visible_ids: list[str] | None = None,
    isolated_group: str = "",
    opacity_by_component: dict[str, Any] | None = None,
    selected_id: str = "",
) -> ViewPreset:
    """Create a validated ViewPreset pinned to an exact immutable ModelAsset (ASSET-010, FR-033)."""
    if not isinstance(camera, dict) or "position" not in camera or "target" not in camera:
        raise DomainError(
            code=ErrorCode.VALIDATION_ERROR,
            message="View preset camera must specify 'position' and 'target'.",
            status_code=status.HTTP_400_BAD_REQUEST,
        )

    if isolated_group:
        group_exists = VisibilityGroup.objects.filter(
            model_asset=model_asset,
            name=isolated_group,
        ).exists()
        if not group_exists:
            raise DomainError(
                code=ErrorCode.VALIDATION_ERROR,
                message=(
                    f"isolated_group '{isolated_group}' is not declared in model "
                    f"{model_asset.model_id} v{model_asset.model_version}."
                ),
                status_code=status.HTTP_400_BAD_REQUEST,
            )

    cleaned_opacity = _validate_opacity_map(opacity_by_component or {})
    preset = ViewPreset.objects.create(
        name=name.strip(),
        model_asset=model_asset,
        camera=camera,
        visible_ids=list(visible_ids) if visible_ids is not None else None,
        isolated_group=isolated_group.strip(),
        opacity_by_component=cleaned_opacity,
        selected_id=selected_id.strip(),
    )
    record_audit_event(
        actor=actor,
        action="view_preset.created",
        entity_type="view_preset",
        entity_id=str(preset.id),
        change_summary=f"Created ViewPreset '{preset.name}' pinned to {model_asset}",
    )
    return preset


@transaction.atomic
def create_study_profile(
    *,
    actor: User,
    structure: AnatomyStructure,
    model_asset: ModelAsset,
    learner_level: str = LearnerLevel.INTERMEDIATE,
    estimated_study_minutes: int = 30,
    references: list[dict[str, Any]] | None = None,
    educational_use_notice: str = EDUCATIONAL_USE_NOTICE,
    title: str = "",
    subtitle: str = "",
    content_version: str = "2.1",
    overview_data: dict[str, Any] | None = None,
    surroundings: list[dict[str, Any]] | None = None,
    layers: list[dict[str, Any]] | None = None,
    hotspot_ids: list[str] | None = None,
    version: int | None = None,
) -> OrganStudyProfile:
    """Create a draft OrganStudyProfile pre-populated with all 13 fixed-order sections."""
    latest_version = (
        OrganStudyProfile.objects.filter(structure=structure)
        .order_by("-version")
        .values_list("version", flat=True)
        .first()
        or 0
    )
    next_version = version if version is not None else latest_version + 1
    profile = OrganStudyProfile.objects.create(
        structure=structure,
        model_asset=model_asset,
        title=title.strip() or f"{structure.name} — study profile",
        subtitle=subtitle.strip(),
        version=next_version,
        content_version=content_version,
        state=ContentState.DRAFT,
        learner_level=learner_level,
        estimated_study_minutes=estimated_study_minutes,
        educational_use_notice=educational_use_notice or EDUCATIONAL_USE_NOTICE,
        references=list(references or []),
        overview_data=dict(overview_data or {}),
        surroundings=list(surroundings or []),
        layers=list(layers or []),
        hotspot_ids=list(hotspot_ids or []),
    )
    # Materialize all 13 canonical sections in fixed order (§6.2, FR-037)
    StudySection.objects.bulk_create(
        [
            StudySection(
                profile=profile,
                section_type=section_type,
                order=SECTION_ORDER_MAP[section_type],
                body_text="",
                linked_structure_ids=[],
                references=[],
            )
            for section_type in STANDARD_SECTION_ORDER
        ]
    )
    record_audit_event(
        actor=actor,
        action="study_profile.created",
        entity_type="organ_study_profile",
        entity_id=str(profile.id),
        change_summary=(
            f"Created draft OrganStudyProfile for '{structure.id}' v{next_version} "
            f"pinned to {model_asset}"
        ),
    )
    return profile


@transaction.atomic
def upsert_study_section(
    *,
    profile: OrganStudyProfile,
    section_type: str,
    body_text: str,
    actor: User,
    blocks: list[dict[str, Any]] | None = None,
    linked_structure_ids: list[str] | None = None,
    view_preset: ViewPreset | None = None,
    references: list[dict[str, Any]] | None = None,
) -> StudySection:
    """Edit a section on a draft profile; blocks mutation of published profiles (06-state-machines.md)."""
    ensure_mutable_draft(profile.state, entity_label="organ study profile")
    if section_type not in SECTION_ORDER_MAP:
        raise DomainError(
            code=ErrorCode.INVALID_SECTION_ID,
            message=f"Invalid standard section_type '{section_type}'.",
            status_code=status.HTTP_400_BAD_REQUEST,
        )
    if view_preset is not None and view_preset.model_asset_id != profile.model_asset_id:
        raise DomainError(
            code=ErrorCode.MODEL_VERSION_MISMATCH,
            message="ViewPreset must target the exact same model_version as the OrganStudyProfile (ASSET-010).",
            status_code=status.HTTP_400_BAD_REQUEST,
        )

    linked_ids = list(dict.fromkeys(linked_structure_ids or []))
    if linked_ids:
        existing = set(
            AnatomyStructure.objects.filter(id__in=linked_ids).values_list("id", flat=True)
        )
        missing = [lid for lid in linked_ids if lid not in existing]
        if missing:
            raise DomainError(
                code=ErrorCode.VALIDATION_ERROR,
                message=f"Linked structure ID(s) not found in catalogue: {', '.join(missing)}.",
                status_code=status.HTTP_400_BAD_REQUEST,
            )

    section, _ = StudySection.objects.update_or_create(
        profile=profile,
        section_type=section_type,
        defaults={
            "order": SECTION_ORDER_MAP[section_type],
            "body_text": body_text,
            "blocks": list(blocks or []),
            "linked_structure_ids": linked_ids,
            "view_preset": view_preset,
            "references": list(references or []),
        },
    )
    record_audit_event(
        actor=actor,
        action="study_section.updated",
        entity_type="organ_study_profile",
        entity_id=str(profile.id),
        change_summary=f"Updated section '{section_type}' on OrganStudyProfile {profile.id} v{profile.version}",
    )
    return section


@transaction.atomic
def transition_study_profile_state(
    *,
    profile: OrganStudyProfile,
    target_state: str,
    actor: User,
    clinical_reviewer: str | None = None,
    review_date: date | None = None,
) -> OrganStudyProfile:
    """Enforce 06-state-machines.md 6a & §6.4 governance metadata before review/publication."""
    validate_state_transition(profile.state, target_state)

    if clinical_reviewer is not None:
        profile.clinical_reviewer = clinical_reviewer.strip()
    if review_date is not None:
        profile.review_date = review_date

    if target_state in {ContentState.IN_REVIEW, ContentState.PUBLISHED}:
        missing: list[str] = []
        if not profile.clinical_reviewer:
            missing.append("clinical_reviewer")
        if not profile.review_date:
            missing.append("review_date")
        if not profile.learner_level:
            missing.append("learner_level")
        if not profile.references:
            missing.append("references")
        if not profile.educational_use_notice.strip():
            missing.append("educational_use_notice")
        if missing:
            raise DomainError(
                code=ErrorCode.GOVERNANCE_METADATA_INCOMPLETE,
                message="Study profile is missing required clinical governance metadata (§6.4).",
                status_code=status.HTTP_400_BAD_REQUEST,
                details={"missing_fields": missing},
            )

    previous = profile.state
    profile.state = target_state
    profile.save()
    record_audit_event(
        actor=actor,
        action=f"study_profile.{target_state}",
        entity_type="organ_study_profile",
        entity_id=str(profile.id),
        change_summary=(
            f"Transitioned OrganStudyProfile '{profile.structure_id}' v{profile.version} "
            f"from {previous} to {target_state}"
        ),
    )
    return profile


@transaction.atomic
def create_new_profile_version(
    *,
    profile: OrganStudyProfile,
    actor: User,
    model_asset: ModelAsset | None = None,
) -> OrganStudyProfile:
    """Clone an existing profile and its 13 sections into draft version n+1 (06-state-machines.md)."""
    target_asset = model_asset or profile.model_asset
    latest_version = (
        OrganStudyProfile.objects.filter(structure=profile.structure)
        .order_by("-version")
        .values_list("version", flat=True)
        .first()
        or profile.version
    )
    new_profile = OrganStudyProfile.objects.create(
        structure=profile.structure,
        model_asset=target_asset,
        title=profile.title,
        subtitle=profile.subtitle,
        version=latest_version + 1,
        content_version=profile.content_version,
        state=ContentState.DRAFT,
        learner_level=profile.learner_level,
        estimated_study_minutes=profile.estimated_study_minutes,
        educational_use_notice=profile.educational_use_notice,
        references=list(profile.references or []),
        overview_data=dict(profile.overview_data or {}),
        surroundings=list(profile.surroundings or []),
        layers=list(profile.layers or []),
        hotspot_ids=list(profile.hotspot_ids or []),
    )
    same_asset = target_asset.id == profile.model_asset_id
    StudySection.objects.bulk_create(
        [
            StudySection(
                profile=new_profile,
                section_type=sec.section_type,
                order=sec.order,
                body_text=sec.body_text,
                blocks=list(sec.blocks or []),
                linked_structure_ids=list(sec.linked_structure_ids or []),
                view_preset=sec.view_preset if same_asset else None,
                references=list(sec.references or []),
            )
            for sec in profile.sections.all()
        ]
    )
    record_audit_event(
        actor=actor,
        action="study_profile.new_version_created",
        entity_type="organ_study_profile",
        entity_id=str(new_profile.id),
        change_summary=(
            f"Cloned OrganStudyProfile '{profile.structure_id}' v{profile.version} "
            f"to draft v{new_profile.version}"
        ),
    )
    return new_profile


@transaction.atomic
def create_guided_tour(
    *,
    actor: User,
    profile: OrganStudyProfile,
    title: str,
    description: str = "",
    headline: str = "",
    estimated_minutes: int = 15,
    version: int | None = None,
    model_asset: ModelAsset | None = None,
) -> GuidedTour:
    target_asset = model_asset or profile.model_asset
    latest_version = (
        GuidedTour.objects.filter(profile__structure=profile.structure, title=title)
        .order_by("-version")
        .values_list("version", flat=True)
        .first()
        or 0
    )
    tour = GuidedTour.objects.create(
        profile=profile,
        model_asset=target_asset,
        title=title.strip(),
        headline=headline.strip() or title.strip(),
        description=description.strip(),
        version=version if version is not None else latest_version + 1,
        estimated_minutes=estimated_minutes,
        state=ContentState.DRAFT,
        educational_use_notice=EDUCATIONAL_USE_NOTICE,
    )
    record_audit_event(
        actor=actor,
        action="guided_tour.created",
        entity_type="guided_tour",
        entity_id=str(tour.id),
        change_summary=f"Created draft GuidedTour '{tour.title}' v{tour.version} pinned to {target_asset}",
    )
    return tour


@transaction.atomic
def add_tour_step(
    *,
    tour: GuidedTour,
    order: int,
    title: str,
    text: str,
    actor: User,
    target_ids: list[str] | None = None,
    view_preset: ViewPreset | None = None,
) -> TourStep:
    ensure_mutable_draft(tour.state, entity_label="guided tour")
    if view_preset is not None and view_preset.model_asset_id != tour.model_asset_id:
        raise DomainError(
            code=ErrorCode.MODEL_VERSION_MISMATCH,
            message="Tour step ViewPreset must match the GuidedTour's exact model_version (ASSET-010).",
            status_code=status.HTTP_400_BAD_REQUEST,
        )
    step, _ = TourStep.objects.update_or_create(
        tour=tour,
        order=order,
        defaults={
            "title": title.strip(),
            "text": text,
            "target_ids": list(dict.fromkeys(target_ids or [])),
            "view_preset": view_preset,
        },
    )
    record_audit_event(
        actor=actor,
        action="tour_step.upserted",
        entity_type="guided_tour",
        entity_id=str(tour.id),
        change_summary=f"Upserted step {order} on GuidedTour {tour.id}",
    )
    return step


@transaction.atomic
def transition_guided_tour_state(
    *,
    tour: GuidedTour,
    target_state: str,
    actor: User,
    clinical_reviewer: str | None = None,
    review_date: date | None = None,
) -> GuidedTour:
    validate_state_transition(tour.state, target_state)
    if clinical_reviewer is not None:
        tour.clinical_reviewer = clinical_reviewer.strip()
    if review_date is not None:
        tour.review_date = review_date

    if target_state in {ContentState.IN_REVIEW, ContentState.PUBLISHED}:
        if not tour.clinical_reviewer or not tour.review_date:
            raise DomainError(
                code=ErrorCode.GOVERNANCE_METADATA_INCOMPLETE,
                message="GuidedTour requires clinical_reviewer and review_date before review/publication (§6.4).",
                status_code=status.HTTP_400_BAD_REQUEST,
            )
        if tour.steps.count() == 0:
            raise DomainError(
                code=ErrorCode.VALIDATION_ERROR,
                message="GuidedTour must contain at least one step before submission.",
                status_code=status.HTTP_400_BAD_REQUEST,
            )

    previous = tour.state
    tour.state = target_state
    tour.save()
    record_audit_event(
        actor=actor,
        action=f"guided_tour.{target_state}",
        entity_type="guided_tour",
        entity_id=str(tour.id),
        change_summary=f"Transitioned GuidedTour '{tour.title}' v{tour.version} from {previous} to {target_state}",
    )
    return tour


@transaction.atomic
def create_educator_recommendation(
    *,
    educator: User,
    learner: User,
    study_profile: OrganStudyProfile | None = None,
    guided_tour: GuidedTour | None = None,
    note: str = "",
) -> EducatorRecommendation:
    """Allow an Educator to recommend a published profile or tour to a learner (§3.1)."""
    if not study_profile and not guided_tour:
        raise DomainError(
            code=ErrorCode.VALIDATION_ERROR,
            message="Provide either a published study_profile or guided_tour to recommend.",
            status_code=status.HTTP_400_BAD_REQUEST,
        )
    if study_profile and study_profile.state != ContentState.PUBLISHED:
        raise DomainError(
            code=ErrorCode.PROFILE_NOT_PUBLISHED,
            message="Only published organ study profiles may be recommended.",
            status_code=status.HTTP_400_BAD_REQUEST,
        )
    if guided_tour and guided_tour.state != ContentState.PUBLISHED:
        raise DomainError(
            code=ErrorCode.TOUR_NOT_PUBLISHED,
            message="Only published guided tours may be recommended.",
            status_code=status.HTTP_400_BAD_REQUEST,
        )
    return EducatorRecommendation.objects.create(
        educator=educator,
        learner=learner,
        study_profile=study_profile,
        guided_tour=guided_tour,
        note=note.strip()[:500],
    )
