"""Unit tests for apps.anatomy models, search selectors, versioning, and relations.

Traces to:
- SRS FR-006 (search by common name, approved synonym, system)
- SRS FR-007 (exclude unpublished and retired structures)
- SRS FR-009 (immutable ID, display name, system, description, location, function)
- SRS FR-010 (related-structure links resolve to valid catalogue records)
- SRS FR-012 (missing content fallback)
- SRS FR-015 (hierarchy: body region, system, structure group, structure)
- 03-data-model.md & 06-state-machines.md (immutable published rows -> version n+1)
"""

from __future__ import annotations

from datetime import date

import pytest

from apps.common.constants import ContentState, ErrorCode
from apps.common.exceptions import DomainError


@pytest.mark.unit
@pytest.mark.django_db
def test_structure_lifecycle_and_immutable_versioning(content_admin_user):
    from apps.anatomy.models import AnatomyStructure, AnatomyStructureVersion, AnatomySystem
    from apps.anatomy.services import (
        create_new_structure_version,
        create_structure,
        publish_structure_version,
        transition_structure_state,
        update_structure_draft,
    )
    from apps.governance.models import AuditEvent

    system = AnatomySystem.objects.create(
        id="digestive",
        name="Digestive system",
        description="Alimentary tract and accessory digestive organs.",
        display_order=1,
        publication_status=ContentState.PUBLISHED,
    )
    structure = create_structure(
        actor=content_admin_user,
        anatomy_id="liver",
        system=system,
        name="Liver",
        slug="liver",
        body_region="abdomen",
        structure_group="hepatobiliary",
        synonyms=["hepar"],
        description="Largest internal organ and gland.",
        location="Right upper quadrant beneath the diaphragm.",
        function="Metabolism, bile production, protein synthesis, detoxification.",
    )

    assert structure.id == "liver"
    assert structure.version == 1
    assert structure.review_state == ContentState.DRAFT

    # Cannot jump directly from draft to published
    with pytest.raises(DomainError) as exc_info:
        transition_structure_state(
            structure=structure,
            target_state=ContentState.PUBLISHED,
            actor=content_admin_user,
        )
    assert exc_info.value.code == ErrorCode.INVALID_STATE_TRANSITION

    # Valid path: draft -> in_review -> approved -> published
    transition_structure_state(
        structure=structure,
        target_state=ContentState.IN_REVIEW,
        actor=content_admin_user,
        clinical_reviewer="Dr. Elena Rostova",
        review_date=date(2026, 11, 12),
    )
    transition_structure_state(
        structure=structure,
        target_state=ContentState.APPROVED,
        actor=content_admin_user,
    )
    transition_structure_state(
        structure=structure,
        target_state=ContentState.PUBLISHED,
        actor=content_admin_user,
    )

    structure.refresh_from_db()
    assert structure.review_state == ContentState.PUBLISHED
    assert (
        AuditEvent.objects.filter(entity_type="anatomy_structure", entity_id="liver").count() >= 4
    )

    # Attempting to mutate published structure directly MUST fail (immutable!)
    with pytest.raises(DomainError) as mut_exc:
        update_structure_draft(
            structure=structure,
            actor=content_admin_user,
            updates={"description": "Direct mutation attempt"},
        )
    assert mut_exc.value.code == ErrorCode.IMMUTABLE_PUBLISHED_CONTENT

    # Create version 2 draft without modifying published v1 visible to learners
    v2 = create_new_structure_version(
        structure=structure,
        actor=content_admin_user,
        updates={"description": "Revised clinically approved v2 description."},
    )
    assert v2.version == 2
    assert v2.review_state == ContentState.DRAFT
    structure.refresh_from_db()
    assert structure.version == 1
    assert structure.description == "Largest internal organ and gland."

    # Publishing v2 promotes v2 while preserving immutable v1 record
    publish_structure_version(
        version_record=v2,
        actor=content_admin_user,
        clinical_reviewer="Dr. Elena Rostova",
        review_date=date(2026, 11, 20),
    )
    structure.refresh_from_db()
    assert structure.version == 2
    assert structure.description == "Revised clinically approved v2 description."
    assert AnatomyStructureVersion.objects.filter(structure=structure).count() == 2
    assert AnatomyStructure.objects.get(id="liver").id == "liver"


@pytest.mark.unit
@pytest.mark.django_db
def test_search_resolves_synonyms_and_excludes_draft_and_retired(content_admin_user):
    """FR-006, FR-007, TC-05: Search by name, approved synonym, system; exclude unpublished/retired."""
    from apps.anatomy.models import AnatomyStructure, AnatomySystem
    from apps.anatomy.selectors import search_published_structures

    cardio = AnatomySystem.objects.create(
        id="cardiovascular",
        name="Cardiovascular system",
        display_order=1,
        publication_status=ContentState.PUBLISHED,
    )
    AnatomyStructure.objects.create(
        id="hepatic_portal_vein",
        system=cardio,
        body_region="abdomen",
        structure_group="portal_venous",
        name="Hepatic portal vein",
        slug="hepatic-portal-vein",
        synonyms=["portal vein", "vena portae hepatis"],
        description="Conveys blood from GI tract and spleen to liver.",
        location="Posterior to neck of pancreas, entering porta hepatis.",
        function="Supplies ~75% of hepatic blood flow.",
        review_state=ContentState.PUBLISHED,
        version=1,
    )
    AnatomyStructure.objects.create(
        id="draft_portal_branch",
        system=cardio,
        body_region="abdomen",
        name="Draft portal branch",
        slug="draft-portal-branch",
        synonyms=["portal vein draft"],
        review_state=ContentState.DRAFT,
        version=1,
    )
    AnatomyStructure.objects.create(
        id="retired_portal_entry",
        system=cardio,
        body_region="abdomen",
        name="Retired portal vein entry",
        slug="retired-portal-entry",
        synonyms=["portal vein"],
        review_state=ContentState.RETIRED,
        version=1,
    )

    by_synonym = list(search_published_structures(search="portal vein"))
    assert [s.id for s in by_synonym] == ["hepatic_portal_vein"]

    by_system = list(search_published_structures(search="Cardiovascular"))
    assert [s.id for s in by_system] == ["hepatic_portal_vein"]


@pytest.mark.unit
@pytest.mark.django_db
def test_structure_relation_rejects_self_reference(content_admin_user):
    from apps.anatomy.models import AnatomyStructure, AnatomySystem, RelationType
    from apps.anatomy.services import add_structure_relation

    digestive = AnatomySystem.objects.create(
        id="digestive",
        name="Digestive system",
        display_order=1,
        publication_status=ContentState.PUBLISHED,
    )
    liver = AnatomyStructure.objects.create(
        id="liver",
        system=digestive,
        name="Liver",
        slug="liver",
        review_state=ContentState.PUBLISHED,
    )
    with pytest.raises(DomainError) as exc_info:
        add_structure_relation(
            source=liver,
            target=liver,
            relation_type=RelationType.ANTERIOR_TO,
            actor=content_admin_user,
        )
    assert exc_info.value.code == ErrorCode.SELF_RELATION_NOT_ALLOWED
