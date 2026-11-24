"""Selectors for published study profiles, guided tours, 3D chip resolution, and compatibility."""

from __future__ import annotations

from typing import Any

from django.db.models import QuerySet

from apps.anatomy.models import AnatomyStructure
from apps.assets.models import ModelAsset, ModelComponent
from apps.common.constants import (
    MISSING_CONTENT_FALLBACK,
    TEXT_ONLY_UNAVAILABLE_REASON,
    ContentState,
)
from apps.study.constants import (
    SECTION_LABELS,
    SECTION_ORDER_MAP,
    STANDARD_SECTION_ORDER,
    TOTAL_STANDARD_SECTIONS,
    StudySectionType,
)
from apps.study.models import (
    GuidedTour,
    LearningResource,
    OrganStudyProfile,
    StudySection,
    ViewPreset,
)


def list_published_study_profiles(
    *,
    model_id: str | None = None,
    model_version: str | None = None,
    structure_id: str | None = None,
    system_id: str | None = None,
    learner_level: str | None = None,
) -> QuerySet[OrganStudyProfile]:
    """Return only published study profiles matching optional filters (FR-047)."""
    qs = (
        OrganStudyProfile.objects.filter(
            state=ContentState.PUBLISHED,
            structure__review_state=ContentState.PUBLISHED,
        )
        .select_related("structure", "structure__system", "model_asset")
        .order_by("structure__name", "-version")
    )
    if model_id:
        qs = qs.filter(model_asset__model_id=model_id)
    if model_version:
        qs = qs.filter(model_asset__model_version=model_version)
    if structure_id:
        qs = qs.filter(structure_id=structure_id)
    if system_id:
        qs = qs.filter(structure__system_id=system_id)
    if learner_level:
        qs = qs.filter(learner_level=learner_level)
    return qs


def get_published_study_profile(profile_id: str) -> OrganStudyProfile | None:
    return (
        OrganStudyProfile.objects.filter(
            id=profile_id,
            state=ContentState.PUBLISHED,
            structure__review_state=ContentState.PUBLISHED,
        )
        .select_related("structure", "structure__system", "model_asset")
        .prefetch_related("sections__view_preset", "tours__steps__view_preset")
        .first()
    )


def list_published_tours(
    *,
    structure_id: str | None = None,
    profile_id: str | None = None,
    model_id: str | None = None,
    model_version: str | None = None,
) -> QuerySet[GuidedTour]:
    qs = (
        GuidedTour.objects.filter(
            state=ContentState.PUBLISHED,
            profile__state=ContentState.PUBLISHED,
        )
        .select_related("profile", "profile__structure", "model_asset")
        .prefetch_related("steps")
        .order_by("title", "-version")
    )
    if structure_id:
        qs = qs.filter(profile__structure_id=structure_id)
    if profile_id:
        qs = qs.filter(profile_id=profile_id)
    if model_id:
        qs = qs.filter(model_asset__model_id=model_id)
    if model_version:
        qs = qs.filter(model_asset__model_version=model_version)
    return qs


def get_published_tour(tour_id: str) -> GuidedTour | None:
    return (
        GuidedTour.objects.filter(
            id=tour_id,
            state=ContentState.PUBLISHED,
            profile__state=ContentState.PUBLISHED,
        )
        .select_related("profile", "profile__structure", "model_asset")
        .prefetch_related("steps__view_preset")
        .first()
    )


def list_published_learning_resources() -> QuerySet[LearningResource]:
    return (
        LearningResource.objects.filter(structure__review_state=ContentState.PUBLISHED)
        .select_related("structure", "profile", "tour", "preset")
        .order_by("display_order", "title")
    )


def _evaluate_model_compatibility(
    *,
    target_asset: ModelAsset,
    loaded_model_id: str | None,
    loaded_model_version: str | None,
) -> dict[str, Any]:
    effective_model_id = loaded_model_id or target_asset.model_id
    effective_model_version = loaded_model_version or target_asset.model_version
    is_compatible = (
        effective_model_id == target_asset.model_id
        and effective_model_version == target_asset.model_version
    )
    disabled_reason = None
    if not is_compatible:
        disabled_reason = (
            f"3D steps and view presets require model {target_asset.model_id} "
            f"v{target_asset.model_version}; loaded model is {effective_model_id} "
            f"v{effective_model_version}. Text content remains readable."
        )
    return {
        "target_model_id": target_asset.model_id,
        "target_model_version": target_asset.model_version,
        "loaded_model_id": effective_model_id,
        "loaded_model_version": effective_model_version,
        "is_compatible": is_compatible,
        "disabled_reason": disabled_reason,
    }


def _resolve_linked_structures(
    *,
    anatomy_ids: list[str],
    structures_by_id: dict[str, AnatomyStructure],
    components_by_id: dict[str, ModelComponent],
    is_model_compatible: bool,
    model_disabled_reason: str | None,
) -> list[dict[str, Any]]:
    resolved: list[dict[str, Any]] = []
    for aid in anatomy_ids:
        struct = structures_by_id.get(aid)
        comp = components_by_id.get(aid) if is_model_compatible else None
        caps = comp.effective_capabilities() if comp else None
        mapped_3d = bool(comp and caps and caps.get("selectable", False))

        if not is_model_compatible:
            reason = model_disabled_reason
        elif not mapped_3d:
            reason = TEXT_ONLY_UNAVAILABLE_REASON
        else:
            reason = None

        resolved.append(
            {
                "anatomy_id": aid,
                "name": struct.name if struct else aid,
                "mapped_3d": mapped_3d,
                "capabilities": caps if mapped_3d else None,
                "unavailable_reason": reason,
            }
        )
    return resolved


def _serialize_view_preset(preset: ViewPreset | None) -> dict[str, Any] | None:
    if preset is None:
        return None
    opacity_map = preset.opacity_by_component or {}
    # Frontend Three.js viewer uses 0.1..1.0 float array; backend tests also read 10..100 dict
    opacity_list = [
        {"anatomy_id": aid, "opacity": round(float(pct) / 100.0, 2)}
        for aid, pct in opacity_map.items()
    ]
    return {
        "id": str(preset.id),
        "name": preset.name,
        "model_id": preset.model_asset.model_id,
        "model_version": preset.model_asset.model_version,
        "camera": preset.camera,
        "visible_ids": preset.visible_ids,
        "isolated_group": preset.isolated_group or None,
        "opacity_by_component": opacity_map,
        "opacity": opacity_list,
        "selected_id": preset.selected_id or None,
    }


def _normalize_references(raw_refs: list[dict[str, Any]] | None) -> list[dict[str, str]]:
    normalized: list[dict[str, str]] = []
    for item in raw_refs or []:
        if not isinstance(item, dict):
            continue
        normalized.append(
            {
                "citation": str(item.get("citation", "")),
                "edition": str(item.get("edition", "")),
                "accessed_at": str(item.get("accessed_at") or item.get("accessed") or ""),
            }
        )
    return normalized


def _build_default_overview(profile: OrganStudyProfile) -> dict[str, Any]:
    stored = profile.overview_data or {}
    if stored and "functions" in stored and "location" in stored:
        return {
            "functions": stored.get("functions", []),
            "location": stored.get("location", {"text": "", "region_label": ""}),
            "highlight": stored.get("highlight", None),
        }
    struct = profile.structure
    return {
        "functions": (
            [{"title": "Physiological role", "text": struct.function}] if struct.function else []
        ),
        "location": {
            "text": struct.location or MISSING_CONTENT_FALLBACK,
            "region_label": struct.body_region or struct.system.name,
        },
        "highlight": None,
    }


def build_study_profile_detail(
    *,
    profile: OrganStudyProfile,
    loaded_model_id: str | None = None,
    loaded_model_version: str | None = None,
) -> dict[str, Any]:
    """Assemble full 13-section study profile with FR-012, FR-038/039, FR-046, and FR-047 semantics."""
    compatibility = _evaluate_model_compatibility(
        target_asset=profile.model_asset,
        loaded_model_id=loaded_model_id,
        loaded_model_version=loaded_model_version,
    )
    is_compatible = compatibility["is_compatible"]
    disabled_reason = compatibility["disabled_reason"]

    sections_by_type: dict[str, StudySection] = {
        sec.section_type: sec for sec in profile.sections.select_related("view_preset").all()
    }
    all_linked_ids: set[str] = set()
    for sec in sections_by_type.values():
        all_linked_ids.update(sec.linked_structure_ids or [])

    structures_by_id = {s.id: s for s in AnatomyStructure.objects.filter(id__in=all_linked_ids)}
    components_by_id = (
        {
            c.anatomy_id: c
            for c in ModelComponent.objects.filter(
                model_asset=profile.model_asset,
                anatomy_id__in=all_linked_ids,
            ).select_related("model_asset")
        }
        if is_compatible
        else {}
    )

    preset_map: dict[str, ViewPreset] = {}
    ordered_sections: list[dict[str, Any]] = []
    for section_type in STANDARD_SECTION_ORDER:
        sec = sections_by_type.get(section_type)
        raw_text = sec.body_text.strip() if sec and sec.body_text else ""
        stored_blocks = list(sec.blocks or []) if sec else []
        sec_refs = _normalize_references(sec.references if sec else [])
        is_provided = bool(
            raw_text or stored_blocks or (section_type == StudySectionType.REFERENCES and sec_refs)
        )
        body_text = raw_text if raw_text else MISSING_CONTENT_FALLBACK
        blocks = stored_blocks or (
            [{"type": "paragraph", "segments": [{"type": "text", "text": raw_text}]}]
            if raw_text
            else []
        )
        linked_ids = list(sec.linked_structure_ids or []) if sec else []
        preset = sec.view_preset if sec else None
        if preset is not None:
            preset_map[str(preset.id)] = preset

        view_preset_enabled = bool(preset and is_compatible)
        view_preset_disabled_reason = disabled_reason if (preset and not is_compatible) else None

        section_payload: dict[str, Any] = {
            "id": str(sec.id) if sec else None,
            "section_type": section_type,
            "title": SECTION_LABELS[section_type],
            "order": SECTION_ORDER_MAP[section_type],
            "status": "approved" if is_provided else "not_provided",
            "is_provided": is_provided,
            "body_text": body_text,
            "blocks": blocks,
            "linked_structure_ids": linked_ids,
            "linked_structures": _resolve_linked_structures(
                anatomy_ids=linked_ids,
                structures_by_id=structures_by_id,
                components_by_id=components_by_id,
                is_model_compatible=is_compatible,
                model_disabled_reason=disabled_reason,
            ),
            "view_preset_id": str(preset.id) if preset else None,
            "view_preset": _serialize_view_preset(preset),
            "view_preset_enabled": view_preset_enabled,
            "view_preset_disabled_reason": view_preset_disabled_reason,
            "references": sec_refs,
        }

        if section_type == StudySectionType.SURGICAL_ANATOMY_NOTES:
            section_payload["governance_notice"] = {
                "clinical_reviewer": profile.clinical_reviewer,
                "review_date": profile.review_date.isoformat() if profile.review_date else None,
                "content_version": profile.version,
                "educational_use_notice": profile.educational_use_notice,
            }

        ordered_sections.append(section_payload)

    published_tour_objs = list(
        profile.tours.filter(state=ContentState.PUBLISHED)
        .prefetch_related("steps__view_preset")
        .order_by("title")
    )
    for tour_obj in published_tour_objs:
        for step in tour_obj.steps.all():
            if step.view_preset is not None:
                preset_map[str(step.view_preset.id)] = step.view_preset

    # Also include any ViewPresets linked via LearningResource for this structure & model
    for res in LearningResource.objects.filter(
        structure=profile.structure,
        preset__model_asset=profile.model_asset,
    ).select_related("preset"):
        if res.preset is not None:
            preset_map[str(res.preset.id)] = res.preset

    published_tours = [
        {
            "id": str(t.id),
            "title": t.title,
            "version": t.version,
            "step_count": t.steps.count(),
        }
        for t in published_tour_objs
    ]

    return {
        "id": str(profile.id),
        "structure_id": profile.structure_id,
        "structure_name": profile.structure.name,
        "system_id": profile.structure.system_id,
        "system_name": profile.structure.system.name,
        "title": profile.title or f"{profile.structure.name} — study profile",
        "subtitle": profile.subtitle or profile.structure.description or profile.structure.name,
        "model_id": profile.model_asset.model_id,
        "model_version": profile.model_asset.model_version,
        "version": profile.version,
        "content_version": profile.content_version,
        "state": profile.state,
        "learner_level": profile.learner_level,
        "estimated_study_minutes": profile.estimated_study_minutes,
        "estimated_minutes": profile.estimated_study_minutes,
        "section_count": TOTAL_STANDARD_SECTIONS,
        "clinical_reviewer": profile.clinical_reviewer,
        "review_date": profile.review_date.isoformat() if profile.review_date else "",
        "educational_use_notice": profile.educational_use_notice,
        "references": _normalize_references(profile.references),
        "overview": _build_default_overview(profile),
        "surroundings": list(profile.surroundings or []),
        "layers": list(profile.layers or []),
        "hotspot_ids": list(profile.hotspot_ids or []),
        "presets": [_serialize_view_preset(p) for p in preset_map.values()],
        "tour_ids": [str(t.id) for t in published_tour_objs],
        "model_compatibility": compatibility,
        "sections": ordered_sections,
        "tours": published_tours,
    }


def build_guided_tour_detail(
    *,
    tour: GuidedTour,
    loaded_model_id: str | None = None,
    loaded_model_version: str | None = None,
) -> dict[str, Any]:
    """Assemble ordered, unscored guided tour with per-step 3D compatibility metadata (FR-041, FR-047)."""
    compatibility = _evaluate_model_compatibility(
        target_asset=tour.model_asset,
        loaded_model_id=loaded_model_id,
        loaded_model_version=loaded_model_version,
    )
    is_compatible = compatibility["is_compatible"]
    disabled_reason = compatibility["disabled_reason"]

    steps_list = list(tour.steps.select_related("view_preset").order_by("order"))
    all_target_ids: set[str] = set()
    preset_map: dict[str, ViewPreset] = {}
    for step in steps_list:
        all_target_ids.update(step.target_ids or [])
        if step.view_preset is not None:
            preset_map[str(step.view_preset.id)] = step.view_preset

    structures_by_id = {s.id: s for s in AnatomyStructure.objects.filter(id__in=all_target_ids)}
    components_by_id = (
        {
            c.anatomy_id: c
            for c in ModelComponent.objects.filter(
                model_asset=tour.model_asset,
                anatomy_id__in=all_target_ids,
            ).select_related("model_asset")
        }
        if is_compatible
        else {}
    )

    serialized_steps: list[dict[str, Any]] = []
    for step in steps_list:
        resolved_targets = _resolve_linked_structures(
            anatomy_ids=list(step.target_ids or []),
            structures_by_id=structures_by_id,
            components_by_id=components_by_id,
            is_model_compatible=is_compatible,
            model_disabled_reason=disabled_reason,
        )
        has_unmapped = any(not t["mapped_3d"] for t in resolved_targets)
        step_3d_ok = is_compatible and (not resolved_targets or not has_unmapped)
        step_disabled_reason = (
            disabled_reason
            if not is_compatible
            else (TEXT_ONLY_UNAVAILABLE_REASON if has_unmapped else None)
        )
        serialized_steps.append(
            {
                "id": str(step.id),
                "order": step.order,
                "title": step.title,
                "text": step.text,
                "target_ids": list(step.target_ids or []),
                "resolved_targets": resolved_targets,
                "view_preset_id": str(step.view_preset_id) if step.view_preset_id else None,
                "view_preset": _serialize_view_preset(step.view_preset),
                "is_3d_compatible": step_3d_ok,
                "disabled_reason": step_disabled_reason,
            }
        )

    return {
        "id": str(tour.id),
        "profile_id": str(tour.profile_id),
        "structure_id": tour.profile.structure_id,
        "structure_name": tour.profile.structure.name,
        "title": tour.title,
        "headline": tour.headline or tour.title,
        "description": tour.description,
        "version": tour.version,
        "state": tour.state,
        "model_id": tour.model_asset.model_id,
        "model_version": tour.model_asset.model_version,
        "estimated_minutes": tour.estimated_minutes,
        "step_count": len(serialized_steps),
        "clinical_reviewer": tour.clinical_reviewer,
        "review_date": tour.review_date.isoformat() if tour.review_date else None,
        "educational_use_notice": tour.educational_use_notice,
        "model_compatibility": compatibility,
        "presets": [_serialize_view_preset(p) for p in preset_map.values()],
        "steps": serialized_steps,
    }
