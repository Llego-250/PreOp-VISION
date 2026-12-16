from django.contrib import admin

from apps.simulation.models import SimulationRun


@admin.register(SimulationRun)
class SimulationRunAdmin(admin.ModelAdmin):
    list_display = (
        "id",
        "user",
        "procedure_id",
        "case_severity",
        "overall_score",
        "final_simulated_status",
        "is_reference_run",
        "created_at",
    )
    list_filter = ("procedure_id", "case_severity", "final_simulated_status", "is_reference_run")
    readonly_fields = ("id", "created_at", "updated_at")
