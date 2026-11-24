"""Read-only query selectors for published anatomy catalogue, search, and hierarchy."""

from __future__ import annotations

from typing import Any

from django.db.models import Count, Prefetch, Q, QuerySet

from apps.anatomy.models import AnatomyStructure, AnatomySystem, StructureRelation
from apps.common.constants import ContentState


def get_published_systems() -> QuerySet[AnatomySystem]:
    """Return published body systems ordered for navigation with structure counts."""
    return (
        AnatomySystem.objects.filter(publication_status=ContentState.PUBLISHED)
        .annotate(
            published_structure_count=Count(
                "structures",
                filter=Q(structures__review_state=ContentState.PUBLISHED),
                distinct=True,
            )
        )
        .order_by("display_order", "name")
    )


def search_published_structures(
    *,
    system: str | None = None,
    parent: str | None = None,
    body_region: str | None = None,
    structure_group: str | None = None,
    search: str | None = None,
) -> QuerySet[AnatomyStructure]:
    """Search published structures by name, approved synonyms, and system (FR-006, FR-007).

    Strictly excludes draft, in_review, approved (unreleased), and retired records.
    """
    qs = (
        AnatomyStructure.objects.filter(
            review_state=ContentState.PUBLISHED,
            system__publication_status=ContentState.PUBLISHED,
        )
        .select_related("system", "parent")
        .order_by("system__display_order", "name")
    )

    if system:
        qs = qs.filter(system_id=system)
    if parent:
        if parent.lower() == "root":
            qs = qs.filter(parent__isnull=True)
        else:
            qs = qs.filter(parent_id=parent)
    if body_region:
        qs = qs.filter(body_region__iexact=body_region)
    if structure_group:
        qs = qs.filter(structure_group__iexact=structure_group)
    if search:
        term = search.strip()
        if term:
            lowered = term.lower()
            qs = qs.filter(
                Q(name__icontains=term)
                | Q(search_text__icontains=lowered)
                | Q(system__name__icontains=term)
                | Q(system__id__icontains=lowered)
            )
    return qs


def get_published_structure_by_id(anatomy_id: str) -> AnatomyStructure | None:
    """Fetch a single published structure with published children and relations."""
    published_outgoing = Prefetch(
        "outgoing_relations",
        queryset=StructureRelation.objects.filter(
            target__review_state=ContentState.PUBLISHED
        ).select_related("target"),
        to_attr="published_outgoing_relations",
    )
    published_incoming = Prefetch(
        "incoming_relations",
        queryset=StructureRelation.objects.filter(
            source__review_state=ContentState.PUBLISHED
        ).select_related("source"),
        to_attr="published_incoming_relations",
    )
    published_children = Prefetch(
        "children",
        queryset=AnatomyStructure.objects.filter(review_state=ContentState.PUBLISHED).order_by(
            "name"
        ),
        to_attr="published_children",
    )
    return (
        AnatomyStructure.objects.filter(
            id=anatomy_id,
            review_state=ContentState.PUBLISHED,
            system__publication_status=ContentState.PUBLISHED,
        )
        .select_related("system", "parent")
        .prefetch_related(published_outgoing, published_incoming, published_children)
        .first()
    )


def build_published_anatomy_tree() -> list[dict[str, Any]]:
    """Build nested system -> structure hierarchy preserving immutable anatomy IDs (FR-008, FR-015)."""
    systems = list(get_published_systems())
    structures = list(
        AnatomyStructure.objects.filter(
            review_state=ContentState.PUBLISHED,
            system__publication_status=ContentState.PUBLISHED,
        )
        .select_related("system")
        .order_by("name")
    )

    by_system: dict[str, list[AnatomyStructure]] = {s.id: [] for s in systems}
    children_map: dict[str, list[AnatomyStructure]] = {}
    for item in structures:
        by_system.setdefault(item.system_id, []).append(item)
        if item.parent_id:
            children_map.setdefault(item.parent_id, []).append(item)

    def _serialize_node(node: AnatomyStructure) -> dict[str, Any]:
        return {
            "id": node.id,
            "name": node.name,
            "slug": node.slug,
            "body_region": node.body_region,
            "structure_group": node.structure_group,
            "version": node.version,
            "children": [_serialize_node(child) for child in children_map.get(node.id, [])],
        }

    tree: list[dict[str, Any]] = []
    for sys_obj in systems:
        roots = [s for s in by_system.get(sys_obj.id, []) if s.parent_id is None]
        tree.append(
            {
                "id": sys_obj.id,
                "name": sys_obj.name,
                "description": sys_obj.description,
                "display_order": sys_obj.display_order,
                "structures": [_serialize_node(root) for root in roots],
            }
        )
    return tree
