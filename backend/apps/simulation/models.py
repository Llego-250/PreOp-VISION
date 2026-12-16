"""Persistence models for private formative surgical simulation runs (SRS v2.1 SIM-007).

STRICT SCOPE COMPLIANCE:
- No patient identifiers, clinical parameters, or survival probabilities.
- CASCADE delete on User so all private training data is hard-deleted with the account (§11.3).
"""

from __future__ import annotations

from django.conf import settings
from django.core.validators import MaxValueValidator, MinValueValidator
from django.db import models

from apps.common.models import UUIDTimeStampedModel


class SimulationRun(UUIDTimeStampedModel):
    """Stores one completed educational surgical simulation run for a user."""

    class CaseSeverity(models.TextChoices):
        UNCOMPLICATED = "uncomplicated", "Uncomplicated Acute Appendicitis"
        GANGRENOUS = "gangrenous", "Gangrenous Appendicitis"
        PERFORATED = "perforated", "Perforated Appendicitis"

    class InputMode(models.TextChoices):
        MOUSE = "mouse", "Mouse / Keyboard"
        WEBCAM = "webcam", "Webcam Hand Tracking"

    class SimulatedStatus(models.TextChoices):
        STABLE = "stable", "Stable"
        COMPENSATING = "compensating", "Compensating"
        SHOCK = "shock", "Haemorrhagic Shock (Class III)"
        CRITICAL = "critical", "Critical (Class IV)"

    class ScenarioOutcome(models.TextChoices):
        UNCOMPLICATED = "uncomplicated_completion", "Uncomplicated Scenario Completion"
        COMPLICATION_FLAG = "complication_flag", "Complication Flag Raised"
        CRITICAL_EVENT = "critical_event", "Critical Intraoperative Event"

    user = models.ForeignKey(
        settings.AUTH_USER_MODEL,
        on_delete=models.CASCADE,
        related_name="simulation_runs",
    )
    procedure_id = models.CharField(max_length=64, default="open-appendectomy", db_index=True)
    config_version = models.CharField(max_length=32, default="1.0.0")
    case_severity = models.CharField(
        max_length=24,
        choices=CaseSeverity.choices,
        default=CaseSeverity.UNCOMPLICATED,
    )
    input_mode = models.CharField(
        max_length=16,
        choices=InputMode.choices,
        default=InputMode.MOUSE,
    )
    duration_seconds = models.FloatField(validators=[MinValueValidator(0.0)])
    completed_steps = models.PositiveSmallIntegerField(default=0)
    total_steps = models.PositiveSmallIntegerField(default=8)
    assisted_steps = models.PositiveSmallIntegerField(
        default=0,
        help_text="Steps the assist button performed for the trainee (earn no score credit).",
    )
    steps_in_order = models.BooleanField(default=True)
    antibiotic_given = models.BooleanField(default=True)
    estimated_blood_loss_ml = models.FloatField(default=0.0, validators=[MinValueValidator(0.0)])
    peak_atls_class = models.PositiveSmallIntegerField(
        default=1,
        validators=[MinValueValidator(1), MaxValueValidator(4)],
    )
    final_simulated_status = models.CharField(
        max_length=24,
        choices=SimulatedStatus.choices,
        default=SimulatedStatus.STABLE,
    )
    scenario_outcome = models.CharField(
        max_length=32,
        choices=ScenarioOutcome.choices,
        default=ScenarioOutcome.UNCOMPLICATED,
    )
    overall_score = models.PositiveSmallIntegerField(
        validators=[MinValueValidator(0), MaxValueValidator(100)],
    )
    subscores = models.JSONField(default=dict)
    motion_metrics = models.JSONField(default=dict)
    critical_errors = models.JSONField(default=list, blank=True)
    vitals_summary = models.JSONField(default=dict)
    is_reference_run = models.BooleanField(default=False, db_index=True)

    class Meta:
        db_table = "simulation_run"
        ordering = ["-created_at"]
        indexes = [
            models.Index(fields=["user", "-created_at"], name="sim_run_user_created_idx"),
            models.Index(fields=["procedure_id", "is_reference_run"], name="sim_run_ref_idx"),
        ]

    def __str__(self) -> str:
        return f"SimulationRun({self.procedure_id}, score={self.overall_score})"
