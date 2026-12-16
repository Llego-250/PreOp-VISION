"""API views for surgical simulation configuration, benchmarks, and per-user run history."""

from __future__ import annotations

from django.db.models import Avg, Count
from django.shortcuts import get_object_or_404
from drf_spectacular.utils import extend_schema
from rest_framework import generics, status
from rest_framework.permissions import IsAuthenticated
from rest_framework.request import Request
from rest_framework.response import Response
from rest_framework.views import APIView

from apps.simulation.config_data import OPEN_APPENDECTOMY_CONFIG
from apps.simulation.models import SimulationRun
from apps.simulation.serializers import SimulationRunSerializer


class SimulationConfigView(APIView):
    """GET /api/v1/simulation/config/ — versioned vitals, scoring rules, and WSES 2020 context."""

    permission_classes = [IsAuthenticated]

    @extend_schema(tags=["Simulation"])
    def get(self, request: Request) -> Response:
        return Response(OPEN_APPENDECTOMY_CONFIG, status=status.HTTP_200_OK)


class SimulationBenchmarksView(APIView):
    """GET /api/v1/simulation/benchmarks/ — instructor reference proficiency targets."""

    permission_classes = [IsAuthenticated]

    @extend_schema(tags=["Simulation"])
    def get(self, request: Request) -> Response:
        procedure_id = request.query_params.get("procedure_id", "open-appendectomy")
        ref_qs = SimulationRun.objects.filter(procedure_id=procedure_id, is_reference_run=True)
        agg = ref_qs.aggregate(
            run_count=Count("id"),
            avg_score=Avg("overall_score"),
            avg_duration=Avg("duration_seconds"),
            avg_blood_loss=Avg("estimated_blood_loss_ml"),
        )
        base = dict(OPEN_APPENDECTOMY_CONFIG["reference_benchmark"])
        if agg["run_count"]:
            base["source"] = f"Aggregated from {agg['run_count']} recorded reference run(s)"
            base["overall_score"] = round(float(agg["avg_score"]))
            base["duration_seconds"] = round(float(agg["avg_duration"]), 1)
            base["max_blood_loss_ml"] = round(float(agg["avg_blood_loss"]), 1)
        return Response(
            {
                "procedure_id": procedure_id,
                "config_version": OPEN_APPENDECTOMY_CONFIG["config_version"],
                "reference_run_count": agg["run_count"] or 0,
                "benchmark": base,
            },
            status=status.HTTP_200_OK,
        )


class UserSimulationRunListCreateView(generics.ListCreateAPIView):
    """GET/POST /api/v1/users/me/simulation-runs/ — list or record current user's runs."""

    permission_classes = [IsAuthenticated]
    serializer_class = SimulationRunSerializer
    throttle_scope = "writes"

    def get_queryset(self):
        qs = SimulationRun.objects.filter(user=self.request.user)
        procedure_id = self.request.query_params.get("procedure_id")
        if procedure_id:
            qs = qs.filter(procedure_id=procedure_id)
        return qs

    @extend_schema(tags=["Simulation"])
    def get(self, request: Request, *args, **kwargs) -> Response:
        return super().get(request, *args, **kwargs)

    @extend_schema(tags=["Simulation"])
    def post(self, request: Request, *args, **kwargs) -> Response:
        return super().post(request, *args, **kwargs)

    def perform_create(self, serializer: SimulationRunSerializer) -> None:
        serializer.save(user=self.request.user)


class UserSimulationRunDeleteView(APIView):
    """DELETE /api/v1/users/me/simulation-runs/{run_id}/ — hard-delete one owned run."""

    permission_classes = [IsAuthenticated]
    throttle_scope = "writes"

    @extend_schema(tags=["Simulation"])
    def delete(self, request: Request, run_id: str) -> Response:
        run = get_object_or_404(SimulationRun, id=run_id, user=request.user)
        run.delete()
        return Response(status=status.HTTP_204_NO_CONTENT)
