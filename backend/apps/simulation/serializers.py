"""DRF serializers for surgical simulation runs and benchmarks."""

from __future__ import annotations

from rest_framework import serializers

from apps.simulation.models import SimulationRun


class SimulationRunSerializer(serializers.ModelSerializer):
    class Meta:
        model = SimulationRun
        fields = [
            "id",
            "procedure_id",
            "config_version",
            "case_severity",
            "input_mode",
            "duration_seconds",
            "completed_steps",
            "total_steps",
            "assisted_steps",
            "steps_in_order",
            "antibiotic_given",
            "estimated_blood_loss_ml",
            "peak_atls_class",
            "final_simulated_status",
            "scenario_outcome",
            "overall_score",
            "subscores",
            "motion_metrics",
            "critical_errors",
            "vitals_summary",
            "is_reference_run",
            "created_at",
        ]
        read_only_fields = ["id", "is_reference_run", "created_at"]

    def validate_subscores(self, value: dict) -> dict:
        required = {"safety", "procedure", "efficiency", "dexterity", "outcome"}
        if not isinstance(value, dict) or not required.issubset(value.keys()):
            raise serializers.ValidationError(
                "subscores must contain safety, procedure, efficiency, dexterity, and outcome."
            )
        for key in required:
            score = value[key]
            # Dexterity is "not measured" (null) when no hand/pointer movement was tracked.
            if key == "dexterity" and score is None:
                continue
            if not isinstance(score, (int, float)) or not (0 <= score <= 100):
                raise serializers.ValidationError(f"subscore '{key}' must be between 0 and 100.")
        return value

    def validate_critical_errors(self, value: list) -> list:
        if not isinstance(value, list):
            raise serializers.ValidationError("critical_errors must be a list.")
        if len(value) > 100:
            raise serializers.ValidationError("critical_errors exceeds maximum length (100).")
        return value

    def validate(self, attrs: dict) -> dict:
        completed = attrs.get("completed_steps", 0)
        total = attrs.get("total_steps", 8)
        if completed > total:
            raise serializers.ValidationError(
                {"completed_steps": "completed_steps cannot exceed total_steps."}
            )
        if attrs.get("assisted_steps", 0) > completed:
            raise serializers.ValidationError(
                {"assisted_steps": "assisted_steps cannot exceed completed_steps."}
            )
        return attrs
