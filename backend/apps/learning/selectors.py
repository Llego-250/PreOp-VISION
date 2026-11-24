"""Read-only selectors for user-scoped progress, coverage math, dashboard, and educator coverage."""

from __future__ import annotations

from datetime import timedelta
from typing import Any

from django.db.models import Max
from django.utils import timezone

from apps.accounts.models import EducatorLearnerLink, User
from apps.common.constants import ContentState
from apps.learning.models import Bookmark, StudyNote, StudyProgress, StudyTimeEntry
from apps.study.constants import TOTAL_STANDARD_SECTIONS
from apps.study.models import EducatorRecommendation, OrganStudyProfile


def calculate_coverage(
    *,
    reviewed_count: int,
    total_sections: int = TOTAL_STANDARD_SECTIONS,
) -> dict[str, Any]:
    """Compute organ coverage per SRS FR-043 and Test Plan TC-18 (e.g. 8 / 13 -> 62%)."""
    safe_total = max(total_sections, 1)
    clamped = max(0, min(reviewed_count, safe_total))
    percent = round((clamped / safe_total) * 100)
    return {
        "reviewed": clamped,
        "total": safe_total,
        "percent": percent,
        "coverage_label": f"{clamped} / {safe_total}",
    }


def _latest_published_profile_versions(structure_ids: set[str]) -> dict[str, int]:
    if not structure_ids:
        return {}
    rows = (
        OrganStudyProfile.objects.filter(
            structure_id__in=structure_ids,
            state=ContentState.PUBLISHED,
        )
        .values("structure_id")
        .annotate(max_version=Max("version"))
    )
    return {row["structure_id"]: int(row["max_version"]) for row in rows}


def serialize_progress_record(
    progress: StudyProgress,
    latest_versions: dict[str, int] | None = None,
) -> dict[str, Any]:
    """Format a StudyProgress record with coverage math and newer-version notification (§6.4)."""
    structure_id = progress.profile.structure_id
    if latest_versions is None:
        latest_versions = _latest_published_profile_versions({structure_id})

    latest_version = latest_versions.get(structure_id, progress.profile_version)
    cov = calculate_coverage(
        reviewed_count=len(set(progress.reviewed_section_ids or [])),
        total_sections=TOTAL_STANDARD_SECTIONS,
    )
    return {
        "id": str(progress.id),
        "profile_id": str(progress.profile_id),
        "structure_id": structure_id,
        "structure_name": progress.profile.structure.name,
        "system_id": progress.profile.structure.system_id,
        "system_name": progress.profile.structure.system.name,
        "profile_version": progress.profile_version,
        "latest_profile_version": latest_version,
        "reviewed_section_ids": list(progress.reviewed_section_ids or []),
        **cov,
        "newer_version_available": latest_version > progress.profile_version,
        "latest_published_version": latest_version,
        "last_opened": progress.last_opened.isoformat(),
        "last_opened_at": progress.last_opened.isoformat(),
    }


def get_user_study_progress_payload(user: User) -> dict[str, Any]:
    """Return user's progress records plus per-system and aggregate summary."""
    records = list(
        StudyProgress.objects.filter(user=user)
        .select_related("profile", "profile__structure", "profile__structure__system")
        .order_by("-last_opened")
    )
    structure_ids = {r.profile.structure_id for r in records}
    latest_versions = _latest_published_profile_versions(structure_ids)

    serialized = [serialize_progress_record(r, latest_versions) for r in records]

    # Aggregate coverage by system & totals
    published_organs = (
        OrganStudyProfile.objects.filter(state=ContentState.PUBLISHED)
        .values("structure_id", "structure__system_id", "structure__system__name")
        .distinct()
    )
    total_published_organs = len({row["structure_id"] for row in published_organs})

    system_buckets: dict[str, dict[str, Any]] = {}
    for row in published_organs:
        sid = row["structure__system_id"]
        bucket = system_buckets.setdefault(
            sid,
            {
                "system_id": sid,
                "system_name": row["structure__system__name"],
                "published_organs": set(),
                "reviewed_sections": 0,
            },
        )
        bucket["published_organs"].add(row["structure_id"])

    # Best coverage per organ (in case user studied multiple versions)
    best_by_structure: dict[str, dict[str, Any]] = {}
    for item in serialized:
        sid = item["structure_id"]
        if sid not in best_by_structure or item["reviewed"] > best_by_structure[sid]["reviewed"]:
            best_by_structure[sid] = item

    for item in best_by_structure.values():
        sys_id = item["system_id"]
        if sys_id in system_buckets:
            system_buckets[sys_id]["reviewed_sections"] += item["reviewed"]

    coverage_by_system: list[dict[str, Any]] = []
    for bucket in sorted(system_buckets.values(), key=lambda b: b["system_name"]):
        organ_count = len(bucket["published_organs"])
        total_possible = organ_count * TOTAL_STANDARD_SECTIONS
        percent = (
            round((bucket["reviewed_sections"] / total_possible) * 100) if total_possible else 0
        )
        coverage_by_system.append(
            {
                "system_id": bucket["system_id"],
                "system_name": bucket["system_name"],
                "published_organs": organ_count,
                "percent": percent,
            }
        )

    total_sections_reviewed = sum(item["reviewed"] for item in best_by_structure.values())
    return {
        "count": len(serialized),
        "next": None,
        "previous": None,
        "results": serialized,
        "summary": {
            "organs_studied": len(best_by_structure),
            "total_published_organs": total_published_organs,
            "sections_reviewed": total_sections_reviewed,
            "bookmarks_count": Bookmark.objects.filter(user=user).count(),
            "notes_count": StudyNote.objects.filter(user=user).count(),
            "coverage_by_system": coverage_by_system,
        },
    }


def get_user_study_time_payload(user: User, days_count: int = 7) -> dict[str, Any]:
    """Return last N days of study time backing the Dashboard weekly chart."""
    today = timezone.localdate()
    start_date = today - timedelta(days=days_count - 1)
    entries = {
        e.date: e
        for e in StudyTimeEntry.objects.filter(user=user, date__gte=start_date, date__lte=today)
    }
    days: list[dict[str, Any]] = []
    total_minutes = 0
    max_organs = 0
    for offset in range(days_count):
        day = start_date + timedelta(days=offset)
        entry = entries.get(day)
        mins = entry.minutes if entry else 0
        total_minutes += mins
        if entry and entry.organ_count > max_organs:
            max_organs = entry.organ_count
        days.append({"date": day.isoformat(), "minutes": mins})

    organ_count = max_organs or (
        StudyProgress.objects.filter(user=user).values("profile__structure_id").distinct().count()
        if total_minutes > 0
        else 0
    )
    return {
        "total_minutes": total_minutes,
        "organ_count": organ_count,
        "days": days,
    }


def get_user_recommendations_payload(user: User) -> list[dict[str, Any]]:
    """Return current user's educator recommendations formatted for frontend RecommendationSchema."""
    recs = (
        EducatorRecommendation.objects.filter(learner=user)
        .select_related(
            "study_profile__structure",
            "guided_tour__profile__structure",
        )
        .order_by("-created_at")
    )
    payload: list[dict[str, Any]] = []
    for rec in recs:
        if rec.study_profile is not None:
            prof = rec.study_profile
            level = prof.learner_level.capitalize()
            payload.append(
                {
                    "id": str(rec.id),
                    "kind": "profile",
                    "target_id": str(prof.id),
                    "structure_id": prof.structure_id,
                    "title": f"{prof.structure.name} — study profile",
                    "meta": f"{level} · ~{prof.estimated_study_minutes} min",
                }
            )
        elif rec.guided_tour is not None:
            tour = rec.guided_tour
            steps_count = tour.steps.count()
            payload.append(
                {
                    "id": str(rec.id),
                    "kind": "tour",
                    "target_id": str(tour.id),
                    "structure_id": tour.profile.structure_id,
                    "title": tour.title,
                    "meta": f"{steps_count} steps · unscored",
                }
            )
    return payload


def get_user_dashboard_payload(user: User) -> dict[str, Any]:
    """Assemble learner/clinician Dashboard data (Dashboard UI & SRS FR-043)."""
    progress_data = get_user_study_progress_payload(user)
    recommendations = [
        {
            "id": str(rec.id),
            "educator_name": rec.educator.display_name,
            "study_profile_id": str(rec.study_profile_id) if rec.study_profile_id else None,
            "study_profile_structure": (
                rec.study_profile.structure.name if rec.study_profile else None
            ),
            "guided_tour_id": str(rec.guided_tour_id) if rec.guided_tour_id else None,
            "guided_tour_title": rec.guided_tour.title if rec.guided_tour else None,
            "note": rec.note,
            "created_at": rec.created_at.isoformat(),
        }
        for rec in EducatorRecommendation.objects.filter(learner=user)
        .select_related("educator", "study_profile__structure", "guided_tour")
        .order_by("-created_at")[:10]
    ]
    return {
        "summary": progress_data["summary"],
        "recent_progress": progress_data["results"][:10],
        "recommendations": recommendations,
    }


def get_educator_learners_coverage(educator: User) -> list[dict[str, Any]]:
    """Return study coverage ONLY (never private notes or bookmarks) for linked learners (§3.1, FR-044)."""
    links = (
        EducatorLearnerLink.objects.filter(educator=educator)
        .select_related("learner")
        .order_by("learner__display_name")
    )
    results: list[dict[str, Any]] = []
    for link in links:
        learner = link.learner
        prog_rows = list(
            StudyProgress.objects.filter(user=learner)
            .select_related("profile", "profile__structure", "profile__structure__system")
            .order_by("-last_opened")
        )
        latest_versions = _latest_published_profile_versions(
            {r.profile.structure_id for r in prog_rows}
        )
        results.append(
            {
                "learner_id": str(learner.id),
                "learner_email": learner.email,
                "learner_display_name": learner.display_name,
                "progress": [serialize_progress_record(r, latest_versions) for r in prog_rows],
            }
        )
    return results
