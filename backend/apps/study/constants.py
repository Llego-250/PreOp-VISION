"""Standard 13 organ study sections in fixed canonical order (SRS §6.2, FR-037, TC-14)."""

from __future__ import annotations

from django.db import models


class StudySectionType(models.TextChoices):
    OVERVIEW = "overview", "Overview"
    LOCATION_AND_SURFACE_ANATOMY = (
        "location_and_surface_anatomy",
        "Location and surface anatomy",
    )
    PARTS_AND_SUBDIVISIONS = "parts_and_subdivisions", "Parts and subdivisions"
    RELATIONS = "relations", "Relations"
    ARTERIAL_SUPPLY = "arterial_supply", "Arterial supply"
    VENOUS_DRAINAGE = "venous_drainage", "Venous drainage"
    LYMPHATIC_DRAINAGE = "lymphatic_drainage", "Lymphatic drainage"
    INNERVATION = "innervation", "Innervation"
    FUNCTION = "function", "Function"
    ANATOMICAL_VARIATIONS = "anatomical_variations", "Anatomical variations"
    SURGICAL_ANATOMY_NOTES = "surgical_anatomy_notes", "Surgical anatomy notes"
    KEY_FACTS_SUMMARY = "key_facts_summary", "Key facts summary"
    REFERENCES = "references", "References"


STANDARD_SECTION_ORDER: tuple[str, ...] = (
    StudySectionType.OVERVIEW,
    StudySectionType.LOCATION_AND_SURFACE_ANATOMY,
    StudySectionType.PARTS_AND_SUBDIVISIONS,
    StudySectionType.RELATIONS,
    StudySectionType.ARTERIAL_SUPPLY,
    StudySectionType.VENOUS_DRAINAGE,
    StudySectionType.LYMPHATIC_DRAINAGE,
    StudySectionType.INNERVATION,
    StudySectionType.FUNCTION,
    StudySectionType.ANATOMICAL_VARIATIONS,
    StudySectionType.SURGICAL_ANATOMY_NOTES,
    StudySectionType.KEY_FACTS_SUMMARY,
    StudySectionType.REFERENCES,
)

SECTION_ORDER_MAP: dict[str, int] = {
    section_type: idx + 1 for idx, section_type in enumerate(STANDARD_SECTION_ORDER)
}

SECTION_LABELS: dict[str, str] = dict(StudySectionType.choices)

TOTAL_STANDARD_SECTIONS = len(STANDARD_SECTION_ORDER)  # 13
