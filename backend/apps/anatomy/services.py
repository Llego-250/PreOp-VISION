"""Domain write services for anatomy systems, structures, versioning, and relations."""

from __future__ import annotations

from datetime import date
from typing import Any

from django.db import transaction
from rest_framework import status

from apps.accounts.models import User
from apps.anatomy.models import (
    AnatomyStructure,
    AnatomyStructureVersion,
    AnatomySystem,
    StructureRelation,
)
from apps.common.constants import ContentState, ErrorCode
from apps.common.exceptions import DomainError
from apps.governance.services import (
    ensure_mutable_draft,
    record_audit_event,
    validate_state_transition,
)


@transaction.atomic
def create_system(
    *,
    actor: User,
    system_id: str,
    name: str,
    description: str = "",
    display_order: int = 0,
) -> AnatomySystem:
    if AnatomySystem.objects.filter(id=system_id).exists():
        raise DomainError(
            code=ErrorCode.CONFLICT,
            message=f"Anatomy system '{system_id}' already exists.",
            status_code=status.HTTP_409_CONFLICT,
        )
    system = AnatomySystem.objects.create(
        id=system_id,
        name=name,
        description=description,
        display_order=display_order,
        publication_status=ContentState.DRAFT,
    )
    record_audit_event(
        actor=actor,
        action="anatomy_system.created",
        entity_type="anatomy_system",
        entity_id=system.id,
        change_summary=f"Created draft AnatomySystem '{system.name}' ({system.id})",
    )
    return system


@transaction.atomic
def transition_system_state(
    *,
    system: AnatomySystem,
    target_state: str,
    actor: User,
) -> AnatomySystem:
    validate_state_transition(system.publication_status, target_state)
    previous = system.publication_status
    system.publication_status = target_state
    system.save(update_fields=["publication_status", "updated_at"])
    record_audit_event(
        actor=actor,
        action=f"anatomy_system.{target_state}",
        entity_type="anatomy_system",
        entity_id=system.id,
        change_summary=f"Transitioned AnatomySystem '{system.id}' from {previous} to {target_state}",
    )
    return system


@transaction.atomic
def create_structure(
    *,
    actor: User,
    anatomy_id: str,
    system: AnatomySystem,
    name: str,
    slug: str,
    parent: AnatomyStructure | None = None,
    body_region: str = "",
    structure_group: str = "",
    synonyms: list[str] | None = None,
    description: str = "",
    location: str = "",
    function: str = "",
) -> AnatomyStructure:
    if AnatomyStructure.objects.filter(id=anatomy_id).exists():
        raise DomainError(
            code=ErrorCode.CONFLICT,
            message=f"Anatomy structure '{anatomy_id}' already exists.",
            status_code=status.HTTP_409_CONFLICT,
        )
    clean_synonyms = [str(s).strip() for s in (synonyms or []) if str(s).strip()]
    structure = AnatomyStructure.objects.create(
        id=anatomy_id,
        parent=parent,
        system=system,
        body_region=body_region,
        structure_group=structure_group,
        name=name,
        slug=slug,
        synonyms=clean_synonyms,
        description=description,
        location=location,
        function=function,
        review_state=ContentState.DRAFT,
        version=1,
    )
    AnatomyStructureVersion.objects.create(
        structure=structure,
        version=1,
        name=name,
        synonyms=clean_synonyms,
        description=description,
        location=location,
        function=function,
        review_state=ContentState.DRAFT,
    )
    record_audit_event(
        actor=actor,
        action="anatomy_structure.created",
        entity_type="anatomy_structure",
        entity_id=structure.id,
        change_summary=f"Created draft AnatomyStructure '{structure.name}' ({structure.id}) v1",
    )
    return structure


@transaction.atomic
def update_structure_draft(
    *,
    structure: AnatomyStructure,
    actor: User,
    updates: dict[str, Any],
) -> AnatomyStructure:
    """Update a draft structure in place; block in-place mutation of published/retired rows."""
    ensure_mutable_draft(structure.review_state, entity_label="anatomy structure")

    allowed_fields = {
        "parent",
        "system",
        "body_region",
        "structure_group",
        "name",
        "slug",
        "synonyms",
        "description",
        "location",
        "function",
    }
    changed: list[str] = []
    for field, value in updates.items():
        if field in allowed_fields:
            setattr(structure, field, value)
            changed.append(field)

    structure.save()
    AnatomyStructureVersion.objects.update_or_create(
        structure=structure,
        version=structure.version,
        defaults={
            "name": structure.name,
            "synonyms": structure.synonyms,
            "description": structure.description,
            "location": structure.location,
            "function": structure.function,
            "review_state": structure.review_state,
        },
    )
    record_audit_event(
        actor=actor,
        action="anatomy_structure.updated",
        entity_type="anatomy_structure",
        entity_id=structure.id,
        change_summary=f"Updated draft AnatomyStructure '{structure.id}' fields: {', '.join(sorted(changed))}",
    )
    return structure


@transaction.atomic
def transition_structure_state(
    *,
    structure: AnatomyStructure,
    target_state: str,
    actor: User,
    clinical_reviewer: str | None = None,
    review_date: date | None = None,
) -> AnatomyStructure:
    """Transition an AnatomyStructure through the governed lifecycle (06-state-machines.md 6a)."""
    validate_state_transition(structure.review_state, target_state)

    if clinical_reviewer is not None:
        structure.clinical_reviewer = clinical_reviewer.strip()
    if review_date is not None:
        structure.review_date = review_date

    if target_state == ContentState.PUBLISHED and (
        not structure.clinical_reviewer or not structure.review_date
    ):
        raise DomainError(
            code=ErrorCode.GOVERNANCE_METADATA_INCOMPLETE,
            message="Publishing an anatomy structure requires a named clinical_reviewer and review_date.",
            status_code=status.HTTP_400_BAD_REQUEST,
        )

    previous = structure.review_state
    structure.review_state = target_state
    structure.save()

    AnatomyStructureVersion.objects.update_or_create(
        structure=structure,
        version=structure.version,
        defaults={
            "name": structure.name,
            "synonyms": structure.synonyms,
            "description": structure.description,
            "location": structure.location,
            "function": structure.function,
            "review_state": structure.review_state,
            "clinical_reviewer": structure.clinical_reviewer,
            "review_date": structure.review_date,
        },
    )
    record_audit_event(
        actor=actor,
        action=f"anatomy_structure.{target_state}",
        entity_type="anatomy_structure",
        entity_id=structure.id,
        change_summary=(
            f"Transitioned AnatomyStructure '{structure.id}' v{structure.version} "
            f"from {previous} to {target_state}"
        ),
    )
    return structure


@transaction.atomic
def create_new_structure_version(
    *,
    structure: AnatomyStructure,
    actor: User,
    updates: dict[str, Any] | None = None,
) -> AnatomyStructureVersion:
    """Create draft version n+1 without mutating published version n (06-state-machines.md)."""
    updates = updates or {}
    latest_version = (
        structure.versions.order_by("-version").values_list("version", flat=True).first()
        or structure.version
    )
    # Ensure current published snapshot is preserved in AnatomyStructureVersion
    AnatomyStructureVersion.objects.get_or_create(
        structure=structure,
        version=structure.version,
        defaults={
            "name": structure.name,
            "synonyms": structure.synonyms,
            "description": structure.description,
            "location": structure.location,
            "function": structure.function,
            "review_state": structure.review_state,
            "clinical_reviewer": structure.clinical_reviewer,
            "review_date": structure.review_date,
        },
    )

    next_version = latest_version + 1
    draft = AnatomyStructureVersion.objects.create(
        structure=structure,
        version=next_version,
        name=updates.get("name", structure.name),
        synonyms=updates.get("synonyms", list(structure.synonyms or [])),
        description=updates.get("description", structure.description),
        location=updates.get("location", structure.location),
        function=updates.get("function", structure.function),
        review_state=ContentState.DRAFT,
    )
    record_audit_event(
        actor=actor,
        action="anatomy_structure.new_version_created",
        entity_type="anatomy_structure",
        entity_id=structure.id,
        change_summary=f"Created draft v{next_version} for AnatomyStructure '{structure.id}'",
    )
    return draft


@transaction.atomic
def publish_structure_version(
    *,
    version_record: AnatomyStructureVersion,
    actor: User,
    clinical_reviewer: str,
    review_date: date,
) -> AnatomyStructure:
    """Promote a reviewed AnatomyStructureVersion to published while preserving prior versions."""
    if not clinical_reviewer.strip() or not review_date:
        raise DomainError(
            code=ErrorCode.GOVERNANCE_METADATA_INCOMPLETE,
            message="Publishing requires a named clinical_reviewer and review_date.",
            status_code=status.HTTP_400_BAD_REQUEST,
        )

    structure = version_record.structure
    # Mark previously published version records as retired history
    AnatomyStructureVersion.objects.filter(
        structure=structure,
        review_state=ContentState.PUBLISHED,
    ).exclude(id=version_record.id).update(review_state=ContentState.RETIRED)

    version_record.review_state = ContentState.PUBLISHED
    version_record.clinical_reviewer = clinical_reviewer.strip()
    version_record.review_date = review_date
    version_record.save()

    structure.name = version_record.name
    structure.synonyms = version_record.synonyms
    structure.description = version_record.description
    structure.location = version_record.location
    structure.function = version_record.function
    structure.version = version_record.version
    structure.review_state = ContentState.PUBLISHED
    structure.clinical_reviewer = version_record.clinical_reviewer
    structure.review_date = version_record.review_date
    structure.save()

    record_audit_event(
        actor=actor,
        action="anatomy_structure.version_published",
        entity_type="anatomy_structure",
        entity_id=structure.id,
        change_summary=f"Published AnatomyStructure '{structure.id}' v{version_record.version}",
    )
    return structure


@transaction.atomic
def add_structure_relation(
    *,
    source: AnatomyStructure,
    target: AnatomyStructure,
    relation_type: str,
    actor: User,
    notes: str = "",
) -> StructureRelation:
    """Create a validated directional relation between two distinct catalogue structures (FR-010)."""
    if source.id == target.id:
        raise DomainError(
            code=ErrorCode.SELF_RELATION_NOT_ALLOWED,
            message="An anatomical structure cannot define a relation to itself.",
            status_code=status.HTTP_400_BAD_REQUEST,
        )
    relation, created = StructureRelation.objects.get_or_create(
        source=source,
        target=target,
        relation_type=relation_type,
        defaults={"notes": notes},
    )
    if not created:
        raise DomainError(
            code=ErrorCode.CONFLICT,
            message="This anatomical relationship already exists.",
            status_code=status.HTTP_409_CONFLICT,
        )
    record_audit_event(
        actor=actor,
        action="structure_relation.created",
        entity_type="structure_relation",
        entity_id=str(relation.id),
        change_summary=f"Added relation {source.id} --{relation_type}--> {target.id}",
    )
    return relation
