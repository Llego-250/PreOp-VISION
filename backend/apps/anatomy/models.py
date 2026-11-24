"""Anatomy catalogue models (SRS §11.1, FR-006..FR-015, 03-data-model.md)."""

from __future__ import annotations

from django.db import models

from apps.common.constants import ContentState
from apps.common.models import TimeStampedModel, UUIDTimeStampedModel


class RelationType(models.TextChoices):
    ANTERIOR_TO = "anterior_to", "Anterior to"
    POSTERIOR_TO = "posterior_to", "Posterior to"
    SUPERIOR_TO = "superior_to", "Superior to"
    INFERIOR_TO = "inferior_to", "Inferior to"
    MEDIAL_TO = "medial_to", "Medial to"
    LATERAL_TO = "lateral_to", "Lateral to"
    SUPPLIES = "supplies", "Supplies"
    DRAINS_TO = "drains_to", "Drains to"
    INNERVATES = "innervates", "Innervates"
    PART_OF = "part_of", "Part of"
    ADJACENT_TO = "adjacent_to", "Adjacent to"


class AnatomySystem(TimeStampedModel):
    """Top-level anatomical body system (SRS §11.1, FR-015)."""

    id = models.SlugField(max_length=64, primary_key=True)
    name = models.CharField(max_length=150, db_index=True)
    description = models.TextField(blank=True)
    display_order = models.PositiveIntegerField(default=0, db_index=True)
    publication_status = models.CharField(
        max_length=20,
        choices=ContentState.choices,
        default=ContentState.DRAFT,
        db_index=True,
    )

    class Meta:
        db_table = "anatomy_system"
        ordering = ["display_order", "name"]

    def __str__(self) -> str:
        return self.name


class AnatomyStructure(TimeStampedModel):
    """Curated anatomical structure with stable immutable ID (SRS FR-009, 03-data-model.md)."""

    id = models.CharField(
        max_length=128,
        primary_key=True,
        help_text="Stable semantic anatomy ID; immutable and independent of 3D mesh names.",
    )
    parent = models.ForeignKey(
        "self",
        on_delete=models.SET_NULL,
        null=True,
        blank=True,
        related_name="children",
    )
    system = models.ForeignKey(
        AnatomySystem,
        on_delete=models.PROTECT,
        related_name="structures",
    )
    body_region = models.CharField(max_length=100, blank=True, db_index=True)
    structure_group = models.CharField(max_length=100, blank=True, db_index=True)
    name = models.CharField(max_length=200, db_index=True)
    slug = models.SlugField(max_length=200, unique=True, db_index=True)
    synonyms = models.JSONField(default=list, blank=True)
    description = models.TextField(blank=True)
    location = models.TextField(blank=True)
    function = models.TextField(blank=True)
    review_state = models.CharField(
        max_length=20,
        choices=ContentState.choices,
        default=ContentState.DRAFT,
        db_index=True,
    )
    version = models.PositiveIntegerField(default=1)
    clinical_reviewer = models.CharField(max_length=150, blank=True)
    review_date = models.DateField(null=True, blank=True)

    # Indexed denormalized search string combining name, synonyms, region, group (SRS §8.4)
    search_text = models.TextField(blank=True, db_index=True)

    class Meta:
        db_table = "anatomy_structure"
        ordering = ["system__display_order", "name"]
        indexes = [
            models.Index(fields=["review_state", "system"]),
            models.Index(fields=["review_state", "body_region"]),
        ]

    def __str__(self) -> str:
        return f"{self.name} ({self.id})"

    def _build_search_text(self) -> str:
        synonym_tokens = [str(s).strip() for s in (self.synonyms or []) if str(s).strip()]
        parts = [
            self.id,
            self.name,
            self.slug,
            self.body_region,
            self.structure_group,
            *synonym_tokens,
        ]
        return " | ".join(p for p in parts if p).lower()

    def save(self, *args, **kwargs) -> None:
        self.search_text = self._build_search_text()
        if kwargs.get("update_fields") is not None:
            update_fields = set(kwargs["update_fields"])
            update_fields.add("search_text")
            kwargs["update_fields"] = list(update_fields)
        super().save(*args, **kwargs)


class AnatomyStructureVersion(UUIDTimeStampedModel):
    """Immutable version history and draft revisions for an AnatomyStructure (06-state-machines.md)."""

    structure = models.ForeignKey(
        AnatomyStructure,
        on_delete=models.CASCADE,
        related_name="versions",
    )
    version = models.PositiveIntegerField()
    name = models.CharField(max_length=200)
    synonyms = models.JSONField(default=list, blank=True)
    description = models.TextField(blank=True)
    location = models.TextField(blank=True)
    function = models.TextField(blank=True)
    review_state = models.CharField(
        max_length=20,
        choices=ContentState.choices,
        default=ContentState.DRAFT,
        db_index=True,
    )
    clinical_reviewer = models.CharField(max_length=150, blank=True)
    review_date = models.DateField(null=True, blank=True)

    class Meta:
        db_table = "anatomy_structure_version"
        ordering = ["-version"]
        constraints = [
            models.UniqueConstraint(
                fields=["structure", "version"],
                name="uniq_structure_version",
            ),
        ]

    def __str__(self) -> str:
        return f"{self.structure_id} v{self.version} ({self.review_state})"


class StructureRelation(UUIDTimeStampedModel):
    """Directed anatomical relationship between two catalogue structures (SRS FR-010, §11.1)."""

    source = models.ForeignKey(
        AnatomyStructure,
        on_delete=models.CASCADE,
        related_name="outgoing_relations",
    )
    target = models.ForeignKey(
        AnatomyStructure,
        on_delete=models.CASCADE,
        related_name="incoming_relations",
    )
    relation_type = models.CharField(max_length=32, choices=RelationType.choices)
    notes = models.TextField(blank=True)

    class Meta:
        db_table = "anatomy_structure_relation"
        ordering = ["relation_type", "target__name"]
        constraints = [
            models.UniqueConstraint(
                fields=["source", "target", "relation_type"],
                name="uniq_structure_relation",
            ),
            models.CheckConstraint(
                condition=~models.Q(source=models.F("target")),
                name="chk_structure_relation_no_self_loop",
            ),
        ]

    def __str__(self) -> str:
        return f"{self.source_id} --{self.relation_type}--> {self.target_id}"


class AnatomyTerm(UUIDTimeStampedModel):
    """Curated anatomical glossary term linked to a published structure (Learn page)."""

    structure = models.ForeignKey(
        AnatomyStructure,
        on_delete=models.CASCADE,
        related_name="glossary_terms",
    )
    term = models.CharField(max_length=150, db_index=True)
    definition = models.TextField()

    class Meta:
        db_table = "anatomy_term"
        ordering = ["term"]
        constraints = [
            models.UniqueConstraint(
                fields=["structure", "term"],
                name="uniq_anatomy_term_per_structure",
            ),
        ]

    def __str__(self) -> str:
        return f"{self.term} ({self.structure_id})"
