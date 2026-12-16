"""Integration tests for surgical simulation config, benchmarks, and private run persistence."""

from __future__ import annotations

import pytest

from apps.simulation.models import SimulationRun
from tests.conftest import auth_client

VALID_RUN_PAYLOAD = {
    "procedure_id": "open-appendectomy",
    "config_version": "1.0.0",
    "case_severity": "uncomplicated",
    "input_mode": "mouse",
    "duration_seconds": 195.4,
    "completed_steps": 8,
    "total_steps": 8,
    "steps_in_order": True,
    "antibiotic_given": True,
    "estimated_blood_loss_ml": 55.0,
    "peak_atls_class": 1,
    "final_simulated_status": "stable",
    "scenario_outcome": "uncomplicated_completion",
    "overall_score": 88,
    "subscores": {
        "safety": 95,
        "procedure": 100,
        "efficiency": 80,
        "dexterity": 75,
        "outcome": 90,
    },
    "motion_metrics": {
        "path_length_m": 2.6,
        "movement_count": 38,
        "idle_seconds": 14.2,
        "smoothness_score": 78,
        "tool_switches": 9,
    },
    "critical_errors": [],
    "vitals_summary": {
        "hr": 82,
        "sbp": 119,
        "dbp": 77,
        "map": 91,
        "spo2": 99,
    },
}


@pytest.mark.django_db
def test_simulation_config_and_benchmarks_require_auth(learner_user):
    from rest_framework.test import APIClient

    anon = APIClient()
    assert anon.get("/api/v1/simulation/config/").status_code == 401
    assert anon.get("/api/v1/users/me/simulation-runs/").status_code == 401

    client = auth_client(learner_user)
    cfg = client.get("/api/v1/simulation/config/")
    assert cfg.status_code == 200
    body = cfg.json()
    assert body["procedure_id"] == "open-appendectomy"
    assert len(body["atls_classes"]) == 4
    assert "survival" not in body["disclaimer"].lower()
    assert "predicts" in body["disclaimer"].lower()
    assert body["wses_2020_context"]["overall_open_complication_pct"] == 11.1

    bench = client.get("/api/v1/simulation/benchmarks/")
    assert bench.status_code == 200
    assert bench.json()["benchmark"]["overall_score"] == 90


@pytest.mark.django_db
def test_simulation_run_crud_and_user_isolation(learner_user, second_learner_user):
    c1 = auth_client(learner_user)
    c2 = auth_client(second_learner_user)

    create_res = c1.post("/api/v1/users/me/simulation-runs/", VALID_RUN_PAYLOAD, format="json")
    assert create_res.status_code == 201
    run_id = create_res.json()["id"]
    assert create_res.json()["overall_score"] == 88
    assert create_res.json()["is_reference_run"] is False

    # Owner sees their run; second user cannot see or delete it
    list1 = c1.get("/api/v1/users/me/simulation-runs/").json()
    list2 = c2.get("/api/v1/users/me/simulation-runs/").json()
    assert len(list1["results"]) == 1
    assert len(list2["results"]) == 0
    assert c2.delete(f"/api/v1/users/me/simulation-runs/{run_id}/").status_code == 404

    # Owner can delete their own run
    assert c1.delete(f"/api/v1/users/me/simulation-runs/{run_id}/").status_code == 204
    assert SimulationRun.objects.filter(id=run_id).count() == 0


@pytest.mark.django_db
def test_simulation_run_validation_and_reference_benchmark_aggregation(learner_user, educator_user):
    c1 = auth_client(learner_user)
    bad = dict(VALID_RUN_PAYLOAD, overall_score=120)
    assert c1.post("/api/v1/users/me/simulation-runs/", bad, format="json").status_code == 400

    bad_sub = dict(VALID_RUN_PAYLOAD, subscores={"safety": 90})
    assert c1.post("/api/v1/users/me/simulation-runs/", bad_sub, format="json").status_code == 400

    # Reference runs aggregate cleanly into /benchmarks/
    SimulationRun.objects.create(
        user=educator_user,
        duration_seconds=150.0,
        completed_steps=8,
        total_steps=8,
        estimated_blood_loss_ml=40.0,
        overall_score=96,
        subscores=VALID_RUN_PAYLOAD["subscores"],
        is_reference_run=True,
    )
    bench = c1.get("/api/v1/simulation/benchmarks/").json()
    assert bench["reference_run_count"] == 1
    assert bench["benchmark"]["overall_score"] == 96
    assert bench["benchmark"]["duration_seconds"] == 150.0


@pytest.mark.django_db
def test_simulation_run_stores_assisted_step_count(learner_user):
    client = auth_client(learner_user)
    payload = dict(VALID_RUN_PAYLOAD, assisted_steps=3)

    res = client.post("/api/v1/users/me/simulation-runs/", payload, format="json")

    assert res.status_code == 201
    assert res.json()["assisted_steps"] == 3
    assert SimulationRun.objects.get(id=res.json()["id"]).assisted_steps == 3


@pytest.mark.django_db
def test_simulation_run_rejects_more_assisted_than_completed_steps(learner_user):
    client = auth_client(learner_user)
    payload = dict(VALID_RUN_PAYLOAD, completed_steps=4, assisted_steps=5)

    res = client.post("/api/v1/users/me/simulation-runs/", payload, format="json")

    assert res.status_code == 400
    assert "assisted_steps" in str(res.json())


@pytest.mark.django_db
def test_simulation_run_accepts_unmeasured_dexterity_only(learner_user):
    client = auth_client(learner_user)
    keyboard_run = dict(
        VALID_RUN_PAYLOAD, subscores={**VALID_RUN_PAYLOAD["subscores"], "dexterity": None}
    )
    no_safety = dict(
        VALID_RUN_PAYLOAD, subscores={**VALID_RUN_PAYLOAD["subscores"], "safety": None}
    )

    ok = client.post("/api/v1/users/me/simulation-runs/", keyboard_run, format="json")
    bad = client.post("/api/v1/users/me/simulation-runs/", no_safety, format="json")

    assert ok.status_code == 201
    assert ok.json()["subscores"]["dexterity"] is None
    assert bad.status_code == 400
