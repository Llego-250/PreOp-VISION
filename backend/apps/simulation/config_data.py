"""Versioned Open Appendectomy simulation rules, ATLS vitals parameters, and WSES 2020 context.

STRICT SCOPE COMPLIANCE (SRS v2.1):
- Educational simulation on generic reference anatomy only.
- Never outputs patient survival or cure probabilities.
- Population statistics are strictly separated from individual trainee runs.
"""

from __future__ import annotations

CONFIG_VERSION = "1.0.0"

EDUCATIONAL_DISCLAIMER = (
    "Educational simulation on a generic anatomical model. Scores and simulated vitals "
    "reflect performance inside this training scenario only. Nothing on this screen "
    "predicts the outcome of any real patient or may be used for clinical decisions."
)

OPEN_APPENDECTOMY_CONFIG: dict = {
    "config_version": CONFIG_VERSION,
    "procedure_id": "open-appendectomy",
    "procedure_name": "Open Appendectomy (McBurney Gridiron Approach)",
    "disclaimer": EDUCATIONAL_DISCLAIMER,
    "blood_volume_ml": 5000,
    "atls_classes": [
        {
            "atls_class": 1,
            "label": "Class I (<15%)",
            "status": "stable",
            "max_loss_pct": 15,
            "target_hr": 82,
            "target_sbp": 120,
            "target_dbp": 78,
            "target_spo2": 99,
        },
        {
            "atls_class": 2,
            "label": "Class II (15-30%)",
            "status": "compensating",
            "max_loss_pct": 30,
            "target_hr": 110,
            "target_sbp": 114,
            "target_dbp": 84,
            "target_spo2": 98,
        },
        {
            "atls_class": 3,
            "label": "Class III (30-40%)",
            "status": "shock",
            "max_loss_pct": 40,
            "target_hr": 130,
            "target_sbp": 90,
            "target_dbp": 64,
            "target_spo2": 97,
        },
        {
            "atls_class": 4,
            "label": "Class IV (>40%)",
            "status": "critical",
            "max_loss_pct": 100,
            "target_hr": 152,
            "target_sbp": 70,
            "target_dbp": 46,
            "target_spo2": 95,
        },
    ],
    "bleed_rates_ml_per_min": {
        "appendicular_artery_unligated": 180,
        "mesoappendix_unclamped": 45,
        "cecal_serosal_injury": 30,
        "ileal_serosal_injury": 25,
        "skin_incision_ooze": 6,
    },
    "heidelberg_weights": {
        "safety": 0.35,
        "procedure": 0.25,
        "efficiency": 0.15,
        "dexterity": 0.10,
        "outcome": 0.15,
    },
    "scoring_rules": {
        "assisted_step_credit": (
            "Each step performed by the assist button removes 1/total_steps of the overall "
            "score. Guided-demo runs are not scored or saved."
        ),
        "unmeasured_dexterity": (
            "When no hand or pointer movement is tracked, dexterity is null (not measured), "
            "efficiency uses time only, and the other weights are renormalised (divided by 0.90)."
        ),
    },
    "reference_benchmark": {
        "source": "PreOp Vision seeded instructor reference profile (v1.0)",
        "overall_score": 90,
        "duration_seconds": 180,
        "path_length_m": 2.4,
        "movement_count": 32,
        "max_blood_loss_ml": 65,
        "critical_errors": 0,
    },
    "wses_2020_context": {
        "citation": "WSES Jerusalem Guidelines 2020 Update (Di Saverio et al., World J Emerg Surg 2020;15:27)",
        "overall_open_complication_pct": 11.1,
        "overall_laparoscopic_complication_pct": 8.7,
        "mortality_by_severity": {
            "uncomplicated": "<0.1% (acute non-gangrenous appendicitis)",
            "gangrenous": "~0.6% (gangrenous appendicitis)",
            "perforated": "~5% (perforated appendicitis)",
        },
        "stump_leak_rate": "~0.5-1.0% (rare but serious; simple ligation recommended over stump inversion, Statement 4.11 Grade 1A)",
        "antibiotic_guidance": "Single pre-operative broad-spectrum dose 0-60 min before incision reduces SSI and abscess (Statement 7.1).",
        "separation_notice": "These are published averages across real patient populations and do NOT describe or predict your simulated run.",
    },
}
