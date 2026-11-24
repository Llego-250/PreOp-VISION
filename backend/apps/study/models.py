"""OrganStudyProfile, StudySection, ViewPreset, GuidedTour, TourStep, EducatorRecommendation, and LearningResource models.

Sources:
- SRS §6.1-6.4, §11.1, ASSET-010, FR-036..047
- 03-data-model.md & 06-state-machines.md
"""

from __future__ import annotations

from django.conf import settings
from django.db import models

from apps.accounts.constants import LearnerLevel
from apps.anatomy.models import AnatomyStructure
from apps.assets.models import ModelAsset
from apps.common.constants import EDUCATIONAL_USE_NOTICE, ContentState
from apps.common.models import UUIDTimeStampedModel
from apps.study.constants import SECTION_ORDER_MAP, StudySectionType


class ViewPreset(UUIDTimeStampedModel):
    """Saved camera, visibility, isolation, and opacity state pinned to an exact model version."""

    name = models.CharField(max_length=150)
    model_asset = models.ForeignKey(
        ModelAsset,
        on_delete=models.PROTECT,
        related_name="view_presets",
    )
    camera = models.JSONField(default=dict)
    visible_ids = models.JSONField(default=list, null=True, blank=True)
    isolated_group = models.CharField(max_length=128, blank=True)
    opacity_by_component = models.JSONField(default=dict, blank=True)
    selected_id = models.CharField(max_length=128, blank=True)

    class Meta:
        db_table = "study_view_preset"
        ordering = ["name"]

    def __str__(self) -> str:
        return f"{self.name} ({self.model_asset})"


class OrganStudyProfile(UUIDTimeStampedModel):
    """Clinically reviewed, versioned 13-section study guide for one organ (SRS §6, §11.1)."""

    structure = models.ForeignKey(
        AnatomyStructure,
        on_delete=models.PROTECT,
        related_name="study_profiles",
    )
    model_asset = models.ForeignKey(
        ModelAsset,
        on_delete=models.PROTECT,
        related_name="study_profiles",
        help_text="Exact immutable model_version targeted by this profile (ASSET-010).",
    )
    title = models.CharField(max_length=200, blank=True)
    subtitle = models.CharField(max_length=255, blank=True)
    version = models.PositiveIntegerField(default=1)
    content_version = models.CharField(max_length=32, default="2.1")
    state = models.CharField(
        max_length=20,
        choices=ContentState.choices,
        default=ContentState.DRAFT,
        db_index=True,
    )
    clinical_reviewer = models.CharField(max_length=150, blank=True)
    review_date = models.DateField(null=True, blank=True)
    learner_level = models.CharField(
        max_length=20,
        choices=LearnerLevel.choices,
        default=LearnerLevel.INTERMEDIATE,
    )
    estimated_study_minutes = models.PositiveIntegerField(default=30)
    educational_use_notice = models.TextField(default=EDUCATIONAL_USE_NOTICE)
    references = models.JSONField(default=list, blank=True)

    # Structured educational presentation metadata (plain text / manifest references only)
    overview_data = models.JSONField(default=dict, blank=True)
    surroundings = models.JSONField(default=list, blank=True)
    layers = models.JSONField(default=list, blank=True)
    hotspot_ids = models.JSONField(default=list, blank=True)

    class Meta:
        db_table = "study_organ_profile"
        ordering = ["structure__name", "-version"]
        constraints = [
            models.UniqueConstraint(
                fields=["structure", "version"],
                name="uniq_organ_study_profile_version",
            ),
        ]

    def __str__(self) -> str:
        return f"{self.structure_id} study profile v{self.version} ({self.state})"


class StudySection(UUIDTimeStampedModel):
    """One of the 13 fixed-order sections of an OrganStudyProfile (SRS §6.2)."""

    profile = models.ForeignKey(
        OrganStudyProfile,
        on_delete=models.CASCADE,
        related_name="sections",
    )
    section_type = models.CharField(max_length=48, choices=StudySectionType.choices)
    order = models.PositiveSmallIntegerField()
    body_text = models.TextField(blank=True)
    blocks = models.JSONField(default=list, blank=True)
    linked_structure_ids = models.JSONField(default=list, blank=True)
    view_preset = models.ForeignKey(
        ViewPreset,
        on_delete=models.SET_NULL,
        null=True,
        blank=True,
        related_name="study_sections",
    )
    references = models.JSONField(default=list, blank=True)

    class Meta:
        db_table = "study_section"
        ordering = ["order"]
        constraints = [
            models.UniqueConstraint(
                fields=["profile", "section_type"],
                name="uniq_profile_section_type",
            ),
            models.UniqueConstraint(
                fields=["profile", "order"],
                name="uniq_profile_section_order",
            ),
        ]

    def save(self, *args, **kwargs) -> None:
        self.order = SECTION_ORDER_MAP[self.section_type]
        super().save(*args, **kwargs)

    def __str__(self) -> str:
        return f"{self.profile_id}:{self.order:02d}-{self.section_type}"


class GuidedTour(UUIDTimeStampedModel):
    """Authored, strictly UNSCORED step-by-step walkthrough of an organ (FR-041, 06-state-machines.md 6b)."""

    profile = models.ForeignKey(
        OrganStudyProfile,
        on_delete=models.CASCADE,
        related_name="tours",
    )
    model_asset = models.ForeignKey(
        ModelAsset,
        on_delete=models.PROTECT,
        related_name="guided_tours",
        help_text="Exact immutable model_version targeted by this guided tour (ASSET-010).",
    )
    title = models.CharField(max_length=200)
    headline = models.CharField(max_length=255, blank=True)
    description = models.TextField(blank=True)
    version = models.PositiveIntegerField(default=1)
    estimated_minutes = models.PositiveIntegerField(default=15)
    state = models.CharField(
        max_length=20,
        choices=ContentState.choices,
        default=ContentState.DRAFT,
        db_index=True,
    )
    clinical_reviewer = models.CharField(max_length=150, blank=True)
    review_date = models.DateField(null=True, blank=True)
    educational_use_notice = models.TextField(default=EDUCATIONAL_USE_NOTICE)

    class Meta:
        db_table = "study_guided_tour"
        ordering = ["title", "-version"]

    def __str__(self) -> str:
        return f"{self.title} v{self.version} ({self.state})"


class TourStep(UUIDTimeStampedModel):
    """Single ordered step inside a GuidedTour."""

    tour = models.ForeignKey(
        GuidedTour,
        on_delete=models.CASCADE,
        related_name="steps",
    )
    order = models.PositiveIntegerField()
    title = models.CharField(max_length=200)
    text = models.TextField()
    target_ids = models.JSONField(default=list, blank=True)
    view_preset = models.ForeignKey(
        ViewPreset,
        on_delete=models.SET_NULL,
        null=True,
        blank=True,
        related_name="tour_steps",
    )

    class Meta:
        db_table = "study_tour_step"
        ordering = ["order"]
        constraints = [
            models.UniqueConstraint(
                fields=["tour", "order"],
                name="uniq_tour_step_order",
            ),
        ]

    def __str__(self) -> str:
        return f"{self.tour_id} step {self.order}: {self.title}"


class EducatorRecommendation(UUIDTimeStampedModel):
    """Optional recommendation of a published study profile or tour from Educator to Learner (§3.1)."""

    educator = models.ForeignKey(
        settings.AUTH_USER_MODEL,
        on_delete=models.CASCADE,
        related_name="sent_recommendations",
    )
    learner = models.ForeignKey(
        settings.AUTH_USER_MODEL,
        on_delete=models.CASCADE,
        related_name="received_recommendations",
    )
    study_profile = models.ForeignKey(
        OrganStudyProfile,
        on_delete=models.CASCADE,
        null=True,
        blank=True,
        related_name="recommendations",
    )
    guided_tour = models.ForeignKey(
        GuidedTour,
        on_delete=models.CASCADE,
        null=True,
        blank=True,
        related_name="recommendations",
    )
    note = models.CharField(max_length=500, blank=True)

    class Meta:
        db_table = "study_educator_recommendation"
        ordering = ["-created_at"]


class LearningResourceKind(models.TextChoices):
    STUDY_GUIDE = "study_guide", "Study guide"
    GUIDED_TOUR = "guided_tour", "Guided tour"
    DIAGRAM = "diagram", "Diagram"


class LearningResource(UUIDTimeStampedModel):
    """Curated catalogue entry surfaced on the Learn page linking guides, tours, and presets."""

    kind = models.CharField(max_length=32, choices=LearningResourceKind.choices)
    title = models.CharField(max_length=200)
    meta = models.CharField(max_length=255, blank=True)
    structure = models.ForeignKey(
        AnatomyStructure,
        on_delete=models.CASCADE,
        related_name="learning_resources",
    )
    profile = models.ForeignKey(
        OrganStudyProfile,
        on_delete=models.SET_NULL,
        null=True,
        blank=True,
        related_name="learning_resources",
    )
    tour = models.ForeignKey(
        GuidedTour,
        on_delete=models.SET_NULL,
        null=True,
        blank=True,
        related_name="learning_resources",
    )
    preset = models.ForeignKey(
        ViewPreset,
        on_delete=models.SET_NULL,
        null=True,
        blank=True,
        related_name="learning_resources",
    )
    display_order = models.PositiveIntegerField(default=0, db_index=True)

    class Meta:
        db_table = "study_learning_resource"
        ordering = ["display_order", "title"]

    def __str__(self) -> str:
        return f"{self.title} ({self.kind})"
