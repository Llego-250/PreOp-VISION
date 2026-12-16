"""URL patterns for simulation configuration, benchmarks, and private user runs."""

from django.urls import re_path

from apps.simulation.views import (
    SimulationBenchmarksView,
    SimulationConfigView,
    UserSimulationRunDeleteView,
    UserSimulationRunListCreateView,
)

simulation_urlpatterns = [
    re_path(r"^config/?$", SimulationConfigView.as_view(), name="simulation-config"),
    re_path(r"^benchmarks/?$", SimulationBenchmarksView.as_view(), name="simulation-benchmarks"),
]

user_simulation_urlpatterns = [
    re_path(
        r"^me/simulation-runs/?$",
        UserSimulationRunListCreateView.as_view(),
        name="user-simulation-runs",
    ),
    re_path(
        r"^me/simulation-runs/(?P<run_id>[0-9a-f-]+)/?$",
        UserSimulationRunDeleteView.as_view(),
        name="user-simulation-run-delete",
    ),
]
