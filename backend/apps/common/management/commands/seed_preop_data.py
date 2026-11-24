"""Idempotent seed command unifying SRS Test Plan §4 and the live frontend 3D workspace.

Seeds:
- All 5 RBAC roles and permissions, plus test accounts for every role AND the demo learner
  (`learner@example.org` / `preop-demo-2026`).
- 6 published body systems and 56 curated structures (54 published, 1 draft, 1 retired).
- Published 3D model assets:
  - `fullbody-ref` v`3.2` pointing to `/models/fullbody-ref-v3.2.glb` (37 mapped components, 15 visibility groups)
  - `fused_body_ref` v`1.0.0` (deliberately fused mesh negative-test asset, view-only)
- Clinically structured organ study profiles (Liver complete 13 sections + 8 presets + 7 layers + surroundings,
  Heart, Right kidney with FR-012 empty sections, Stomach, Left lung, Gallbladder, Pancreas).
- Published unscored guided tours: Hepatobiliary walkthrough (8 steps), Kidney (7 steps), Pancreas (9 steps).
- Curated glossary terms (`AnatomyTerm`) and `LearningResource` entries for the Learn page.
- Realistic learner progress (Liver 8/13 = 62% on v2 while v3 is published -> newer-version banner!),
  bookmarks, private plain-text notes, activity feed, 7-day study time, and educator recommendations.

No real patient data is used anywhere (SRS NFR-008, Test Plan §4).
"""

from __future__ import annotations

from datetime import date, timedelta
from typing import Any

from django.core.management.base import BaseCommand
from django.db import transaction
from django.utils import timezone

from apps.accounts.constants import LearnerLevel, RoleCode
from apps.accounts.models import EducatorLearnerLink, User
from apps.accounts.services import create_user, ensure_default_roles
from apps.anatomy.models import AnatomyStructure, AnatomySystem, AnatomyTerm, StructureRelation
from apps.assets.models import ModelAsset, ModelComponent
from apps.assets.services import (
    approve_model_clinical_review,
    attach_and_validate_manifest,
    mark_manual_interaction_tested,
    publish_model_asset,
    register_candidate_asset,
)
from apps.common.constants import ContentState
from apps.common.management.commands.seed_catalog_data import (
    FULLBODY_COMPONENTS,
    FULLBODY_VISIBILITY_GROUPS,
    GLOSSARY_TERMS,
    STRUCTURES_SPEC,
    SYSTEMS_SPEC,
)
from apps.learning.models import (
    ActivityKind,
    ActivityTargetType,
    StudyProgress,
    StudyTimeEntry,
    UserActivity,
)
from apps.learning.services import create_bookmark, create_study_note
from apps.study.constants import StudySectionType
from apps.study.models import (
    EducatorRecommendation,
    GuidedTour,
    LearningResource,
    LearningResourceKind,
    OrganStudyProfile,
    ViewPreset,
)
from apps.study.services import (
    add_tour_step,
    create_educator_recommendation,
    create_guided_tour,
    create_study_profile,
    create_view_preset,
    transition_guided_tour_state,
    transition_study_profile_state,
    upsert_study_section,
)

REVIEWER_NAME = "Dr. Elena Rostova, MD (Anatomy Review Board)"
REVIEW_DATE = date(2026, 11, 12)
TEXTBOOK_REFS = [
    {
        "citation": "Standring S (ed.). Gray's Anatomy: The Anatomical Basis of Clinical Practice.",
        "edition": "42nd ed., Elsevier, 2020",
        "accessed_at": "2026-11-12",
    },
    {
        "citation": "Moore KL, Dalley AF, Agur AMR. Clinically Oriented Anatomy.",
        "edition": "9th ed., Wolters Kluwer, 2022",
        "accessed_at": "2026-11-12",
    },
]


def _t(text: str) -> dict[str, Any]:
    return {"type": "text", "text": text}


def _ref(anatomy_id: str, label: str) -> dict[str, Any]:
    return {"type": "structure", "anatomy_id": anatomy_id, "label": label}


def _p(*segments: dict[str, Any]) -> dict[str, Any]:
    return {"type": "paragraph", "segments": list(segments)}


def _list(*items: list[dict[str, Any]]) -> dict[str, Any]:
    return {"type": "list", "items": [list(i) for i in items]}


def _facts(*items: tuple[str, str]) -> dict[str, Any]:
    return {"type": "facts", "items": [{"label": k, "value": v} for k, v in items]}


def _callouts(*items: tuple[str, list[dict[str, Any]]]) -> dict[str, Any]:
    return {"type": "callouts", "items": [{"title": t, "segments": segs} for t, segs in items]}


class Command(BaseCommand):
    help = (
        "Seed deterministic, idempotent PreOp Vision test and live-workspace data (Test Plan §4)."
    )

    @transaction.atomic
    def handle(self, *args, **options) -> None:
        ensure_default_roles()
        users = self._seed_users()
        content_admin = users["content_admin"]
        self._seed_systems_and_structures()
        models_map = self._seed_model_assets(content_admin)
        presets_map = self._seed_presets(content_admin, models_map["fullbody"])
        profiles_map = self._seed_study_profiles(content_admin, models_map["fullbody"], presets_map)
        tours_map = self._seed_guided_tours(content_admin, profiles_map, presets_map)
        self._seed_learning_resources(profiles_map, tours_map, presets_map)
        self._seed_learner_activity(users, profiles_map, tours_map)
        self.stdout.write(
            self.style.SUCCESS(
                "PreOp Vision seed complete: 7 accounts, 6 systems, 56 structures (54 published), "
                "fullbody-ref v3.2 (37 components, 15 groups) + fused_body_ref, 7 study profiles, "
                "3 guided tours, glossary terms, and learning resources."
            )
        )

    def _get_or_create_user(
        self,
        *,
        email: str,
        password: str,
        first_name: str,
        last_name: str,
        role_code: str,
    ) -> User:
        existing = User.objects.filter(email=email).first()
        if existing:
            return existing
        return create_user(
            email=email,
            password=password,
            first_name=first_name,
            last_name=last_name,
            institution="PreOp Vision Teaching Reference",
            role_code=role_code,
            terms_accepted=True,
        )

    def _seed_users(self) -> dict[str, User]:
        demo_learner = self._get_or_create_user(
            email="learner@example.org",
            password="preop-demo-2026",
            first_name="Alex",
            last_name="Sato",
            role_code=RoleCode.LEARNER,
        )
        learner = self._get_or_create_user(
            email="learner@preop.local",
            password="PreOpVision!2026",
            first_name="Jordan",
            last_name="Newlearner",
            role_code=RoleCode.LEARNER,
        )
        learner_progress = self._get_or_create_user(
            email="learner.progress@preop.local",
            password="PreOpVision!2026",
            first_name="Solide",
            last_name="Aze",
            role_code=RoleCode.LEARNER,
        )
        clinician = self._get_or_create_user(
            email="clinician@preop.local",
            password="PreOpVision!2026",
            first_name="Dr. Maya",
            last_name="Patel",
            role_code=RoleCode.CLINICIAN,
        )
        educator = self._get_or_create_user(
            email="educator@preop.local",
            password="PreOpVision!2026",
            first_name="Prof. Arthur",
            last_name="Pendelton",
            role_code=RoleCode.EDUCATOR,
        )
        content_admin = self._get_or_create_user(
            email="content.admin@preop.local",
            password="PreOpVision!2026",
            first_name="Claire",
            last_name="Curator",
            role_code=RoleCode.CONTENT_ADMIN,
        )
        system_admin = self._get_or_create_user(
            email="system.admin@preop.local",
            password="PreOpVision!2026",
            first_name="Victor",
            last_name="Sysadmin",
            role_code=RoleCode.SYSTEM_ADMIN,
        )
        for mentee in (demo_learner, learner_progress, learner):
            EducatorLearnerLink.objects.get_or_create(educator=educator, learner=mentee)

        return {
            "demo_learner": demo_learner,
            "learner": learner,
            "learner_progress": learner_progress,
            "clinician": clinician,
            "educator": educator,
            "content_admin": content_admin,
            "system_admin": system_admin,
        }

    def _seed_systems_and_structures(self) -> None:
        systems: dict[str, AnatomySystem] = {}
        for sid, name, desc, order in SYSTEMS_SPEC:
            sys_obj, _ = AnatomySystem.objects.update_or_create(
                id=sid,
                defaults={
                    "name": name,
                    "description": desc,
                    "display_order": order,
                    "publication_status": ContentState.PUBLISHED,
                },
            )
            systems[sid] = sys_obj

        # Retire legacy pre-integration seed structures whose slug collides with
        # canonical hyphenated IDs (preserving PROTECT FK integrity).
        canonical_ids = {item["id"] for item in STRUCTURES_SPEC}
        for legacy in AnatomyStructure.objects.filter(slug__in=canonical_ids).exclude(
            id__in=canonical_ids
        ):
            AnatomyStructure.objects.filter(pk=legacy.pk).update(
                slug=f"legacy-{legacy.id}",
                review_state=ContentState.RETIRED,
            )

        # Also retire any other legacy structures attached only to pre-integration seed models
        legacy_model_ids = ("full_body_ref", "abdomen_ref", "fullbody_ref")
        legacy_component_anatomy_ids = (
            set(
                ModelComponent.objects.filter(
                    model_asset__model_id__in=legacy_model_ids
                ).values_list("anatomy_id", flat=True)
            )
            - canonical_ids
        )
        if legacy_component_anatomy_ids:
            AnatomyStructure.objects.filter(id__in=legacy_component_anatomy_ids).update(
                review_state=ContentState.RETIRED
            )

        # Pass 1: create/update all structures without parent FK ordering issues
        for item in STRUCTURES_SPEC:
            state = item.get("review_state", ContentState.PUBLISHED)
            AnatomyStructure.objects.update_or_create(
                id=item["id"],
                defaults={
                    "system": systems[item["system"]],
                    "body_region": item.get("region", ""),
                    "structure_group": item.get("group", ""),
                    "name": item["name"],
                    "slug": item["id"],
                    "synonyms": item.get("synonyms", []),
                    "description": item.get("description", ""),
                    "location": item.get("location", ""),
                    "function": item.get("function", ""),
                    "review_state": state,
                    "version": item.get("version", 1),
                    "clinical_reviewer": REVIEWER_NAME if state == ContentState.PUBLISHED else "",
                    "review_date": REVIEW_DATE if state == ContentState.PUBLISHED else None,
                },
            )

        # Pass 2: link parents & relations
        for item in STRUCTURES_SPEC:
            if item.get("parent"):
                AnatomyStructure.objects.filter(id=item["id"]).update(parent_id=item["parent"])
            for rel_type, target_id in item.get("relations", []):
                StructureRelation.objects.get_or_create(
                    source_id=item["id"],
                    target_id=target_id,
                    relation_type=rel_type,
                )

        # Glossary terms (Learn page)
        for structure_id, term, definition in GLOSSARY_TERMS:
            AnatomyTerm.objects.update_or_create(
                structure_id=structure_id,
                term=term,
                defaults={"definition": definition},
            )

    def _seed_model_assets(self, admin: User) -> dict[str, ModelAsset]:
        fullbody = ModelAsset.objects.filter(model_id="fullbody-ref", model_version="3.2").first()
        if not fullbody:
            fullbody = register_candidate_asset(
                actor=admin,
                model_id="fullbody-ref",
                model_version="3.2",
                display_name="Full-body model v3.2",
                anatomical_scope="full_body",
                asset_uri="/models/fullbody-ref-v3.2.glb",
                source_name="PreOp Vision reference placeholder (Z-Anatomy alignment)",
                source_url="https://github.com/Z-Anatomy/Models-of-human-anatomy",
                source_version_or_commit="v3.2-placeholder",
                creator="PreOp Vision",
                acquisition_date=date(2026, 11, 24),
                original_format="glb",
                published_format="glb",
                file_size=2_290_100,
                checksum="sha256:913da79bfdd79286e989f1df8bacc51bd6f4f94208c3346d0cbd006ec8861968",
                license_identifier="CC-BY-SA-4.0",
                license_url="https://creativecommons.org/licenses/by-sa/4.0/",
                attribution_text="Stylised placeholder reference geometry aligned to Z-Anatomy semantic IDs (CC BY-SA 4.0).",
                modification_summary="Exported to browser-ready GLB with 37 semantic meshes and 15 visibility groups.",
                redistribution_notes="CC BY-SA 4.0 attribution and share-alike terms preserved.",
                units_and_scale={"unit": "metre", "scale": 1},
                coordinate_system={
                    "up": "+Y",
                    "forward": "+Z",
                    "orientation": "anatomical position; anterior faces +Z; patient right is -X",
                },
                default_camera={
                    "position": [0.0, 0.95, 3.15],
                    "target": [0.0, 0.88, 0.0],
                    "fov": 35,
                    "near": 0.01,
                    "far": 50.0,
                },
                bounds={"min": [-0.92, 0.005, -0.1102], "max": [0.92, 1.745, 0.16]},
            )
            components_payload = [
                {
                    "anatomy_id": c["anatomy_id"],
                    "scene_node_ids": c["nodes"],
                    "mesh_ids": c["nodes"],
                    "laterality": c["laterality"],
                    "anatomical_system": c["system"],
                    "region": c["region"],
                    "parent_anatomy_id": c.get("parent", ""),
                    "capability_flags": {
                        "selectable": True,
                        "highlightable": True,
                        "hideable": c.get("hideable", True),
                        "isolatable": True,
                        "opacity_adjustable": True,
                        "layer_membership": c["layers"],
                    },
                }
                for c in FULLBODY_COMPONENTS
            ]
            attach_and_validate_manifest(
                asset=fullbody,
                actor=admin,
                payload={
                    "components": components_payload,
                    "visibility_groups": FULLBODY_VISIBILITY_GROUPS,
                },
            )
            approve_model_clinical_review(
                asset=fullbody,
                actor=admin,
                reviewer_name=REVIEWER_NAME,
                review_date=REVIEW_DATE,
            )
            mark_manual_interaction_tested(asset=fullbody, actor=admin)
            publish_model_asset(asset=fullbody, actor=admin)

        fused = ModelAsset.objects.filter(model_id="fused_body_ref", model_version="1.0.0").first()
        if not fused:
            fused = register_candidate_asset(
                actor=admin,
                model_id="fused_body_ref",
                model_version="1.0.0",
                display_name="Fused Whole-Body View-Only Reference v1.0",
                anatomical_scope="full_body",
                asset_uri="/models/fullbody-ref-v3.2.glb",
                source_name="Open Anatomy 3D",
                source_url="https://github.com/MervinR07/open-anatomy-3d",
                source_version_or_commit="v1.0-fused",
                creator="Open Anatomy Contributors",
                acquisition_date=date(2026, 11, 1),
                original_format="glb",
                published_format="glb",
                file_size=2_290_100,
                checksum="sha256:fused100refchecksum000000000000000000000000000000000000000003",
                license_identifier="CC-BY-4.0",
                license_url="https://creativecommons.org/licenses/by/4.0/",
                attribution_text="Unsegmented single-mesh whole-body shell for view-only negative testing.",
                modification_summary="View-only fused asset.",
                redistribution_notes="CC BY 4.0.",
                units_and_scale={"unit": "metre", "scale": 1},
                coordinate_system={
                    "up": "+Y",
                    "forward": "+Z",
                    "anatomical_orientation": "anterior_facing",
                },
                default_camera={
                    "position": [0.0, 0.95, 3.15],
                    "target": [0.0, 0.88, 0.0],
                    "fov": 35,
                    "near": 0.01,
                    "far": 50.0,
                },
                bounds={"min": [-0.92, 0.005, -0.1102], "max": [0.92, 1.745, 0.16]},
                is_fused_mesh=True,
            )
            attach_and_validate_manifest(
                asset=fused,
                actor=admin,
                payload={"components": [], "visibility_groups": []},
            )
            approve_model_clinical_review(
                asset=fused,
                actor=admin,
                reviewer_name=REVIEWER_NAME,
                review_date=REVIEW_DATE,
            )
            publish_model_asset(asset=fused, actor=admin)

        # Retire any legacy pre-integration profiles, tours, and assets pinned to old model IDs
        legacy_model_ids = ("full_body_ref", "abdomen_ref", "fullbody_ref")
        GuidedTour.objects.filter(
            model_asset__model_id__in=legacy_model_ids,
            state=ContentState.PUBLISHED,
        ).update(state=ContentState.RETIRED)
        OrganStudyProfile.objects.filter(
            model_asset__model_id__in=legacy_model_ids,
            state=ContentState.PUBLISHED,
        ).update(state=ContentState.RETIRED)
        ModelAsset.objects.filter(
            model_id__in=legacy_model_ids,
            publication_status=ContentState.PUBLISHED,
        ).update(publication_status=ContentState.RETIRED)

        return {"fullbody": fullbody, "fused": fused}

    def _seed_presets(self, admin: User, model_asset: ModelAsset) -> dict[str, ViewPreset]:
        liver_surface = [
            "liver-right-lobe",
            "liver-left-lobe",
            "liver-caudate-lobe",
            "falciform-ligament",
        ]
        specs: list[tuple[str, dict[str, Any]]] = [
            (
                "liver-anterior",
                {
                    "name": "Anterior surface",
                    "camera": {"position": [-0.02, 1.15, 0.44], "target": [-0.02, 1.12, 0.02]},
                    "isolated_group": "Liver and hepatobiliary",
                    "visible_ids": [*liver_surface, "gallbladder"],
                    "selected_id": "liver-right-lobe",
                },
            ),
            (
                "liver-visceral",
                {
                    "name": "Visceral surface",
                    "camera": {"position": [-0.03, 0.86, 0.3], "target": [-0.02, 1.1, 0.0]},
                    "isolated_group": "Liver and hepatobiliary",
                    "visible_ids": [
                        *liver_surface,
                        "gallbladder",
                        "hepatic-portal-vein",
                        "hepatic-artery-proper",
                        "common-bile-duct",
                        "inferior-vena-cava",
                    ],
                    "selected_id": "liver-caudate-lobe",
                },
            ),
            (
                "liver-portal-triad",
                {
                    "name": "Portal triad",
                    "camera": {"position": [0.14, 1.06, 0.3], "target": [-0.025, 1.095, 0.01]},
                    "isolated_group": "Liver and hepatobiliary",
                    "visible_ids": [
                        *liver_surface,
                        "hepatic-portal-vein",
                        "hepatic-artery-proper",
                        "common-hepatic-artery",
                        "right-hepatic-artery",
                        "left-hepatic-artery",
                        "common-bile-duct",
                        "common-hepatic-duct",
                        "cystic-duct",
                        "gallbladder",
                    ],
                    "opacity_by_component": {
                        "liver-right-lobe": 30,
                        "liver-left-lobe": 30,
                        "liver-caudate-lobe": 30,
                    },
                    "selected_id": "hepatic-portal-vein",
                },
            ),
            (
                "liver-hepatic-veins",
                {
                    "name": "Hepatic veins → IVC",
                    "camera": {"position": [-0.02, 1.22, 0.36], "target": [-0.03, 1.15, -0.01]},
                    "isolated_group": "Liver and hepatobiliary",
                    "visible_ids": [*liver_surface, "hepatic-veins", "inferior-vena-cava"],
                    "opacity_by_component": {
                        "liver-right-lobe": 25,
                        "liver-left-lobe": 25,
                        "liver-caudate-lobe": 25,
                        "hepatic-veins": 80,
                    },
                    "selected_id": "hepatic-veins",
                },
            ),
            (
                "liver-segments",
                {
                    "name": "Segments I–VIII",
                    "camera": {"position": [-0.02, 1.15, 0.44], "target": [-0.02, 1.12, 0.02]},
                    "isolated_group": "Liver and hepatobiliary",
                    "visible_ids": [
                        *liver_surface,
                        "couinaud-segments",
                        "hepatic-portal-vein",
                        "hepatic-veins",
                    ],
                    "opacity_by_component": {
                        "liver-right-lobe": 35,
                        "liver-left-lobe": 35,
                        "liver-caudate-lobe": 35,
                        "couinaud-segments": 60,
                    },
                    "selected_id": "couinaud-segments",
                },
            ),
            (
                "liver-arteries",
                {
                    "name": "Hepatic arteries",
                    "camera": {"position": [0.1, 1.12, 0.36], "target": [-0.02, 1.1, 0.0]},
                    "isolated_group": "Liver and hepatobiliary",
                    "visible_ids": [
                        *liver_surface,
                        "coeliac-trunk",
                        "common-hepatic-artery",
                        "gastroduodenal-artery",
                        "hepatic-artery-proper",
                        "right-hepatic-artery",
                        "left-hepatic-artery",
                        "cystic-artery",
                        "gallbladder",
                    ],
                    "opacity_by_component": {
                        "liver-right-lobe": 30,
                        "liver-left-lobe": 30,
                        "liver-caudate-lobe": 30,
                    },
                    "selected_id": "hepatic-artery-proper",
                },
            ),
            (
                "liver-biliary",
                {
                    "name": "Biliary tree",
                    "camera": {"position": [-0.12, 1.02, 0.32], "target": [-0.035, 1.075, 0.03]},
                    "isolated_group": "Liver and hepatobiliary",
                    "visible_ids": [
                        *liver_surface,
                        "gallbladder",
                        "cystic-duct",
                        "common-hepatic-duct",
                        "common-bile-duct",
                    ],
                    "opacity_by_component": {
                        "liver-right-lobe": 30,
                        "liver-left-lobe": 30,
                        "liver-caudate-lobe": 30,
                    },
                    "selected_id": "gallbladder",
                },
            ),
            (
                "liver-portal-systemic",
                {
                    "name": "Portal–systemic anastomoses",
                    "camera": {"position": [0.0, 1.15, 0.7], "target": [0.0, 1.1, 0.0]},
                    "isolated_group": "",
                    "visible_ids": [
                        "hepatic-portal-vein",
                        "inferior-vena-cava",
                        "oesophagus",
                        "stomach",
                        "liver-right-lobe",
                        "liver-left-lobe",
                        "large-intestine",
                    ],
                    "opacity_by_component": {
                        "liver-right-lobe": 30,
                        "liver-left-lobe": 30,
                        "stomach": 30,
                        "large-intestine": 30,
                    },
                    "selected_id": "hepatic-portal-vein",
                },
            ),
            (
                "kidney-anterior",
                {
                    "name": "Kidneys anterior",
                    "camera": {"position": [0.0, 1.06, 0.6], "target": [0.0, 1.04, -0.06]},
                    "isolated_group": "",
                    "visible_ids": [
                        "kidney-right",
                        "kidney-left",
                        "aorta",
                        "inferior-vena-cava",
                        "urinary-bladder",
                    ],
                    "selected_id": "kidney-right",
                },
            ),
            (
                "kidney-hilum",
                {
                    "name": "Renal hilum",
                    "camera": {"position": [0.18, 1.05, 0.25], "target": [-0.06, 1.035, -0.06]},
                    "isolated_group": "",
                    "visible_ids": [
                        "kidney-right",
                        "inferior-vena-cava",
                        "aorta",
                        "liver-right-lobe",
                    ],
                    "opacity_by_component": {"liver-right-lobe": 20},
                    "selected_id": "kidney-right",
                },
            ),
            (
                "pancreas-anterior",
                {
                    "name": "Pancreas and duodenum",
                    "camera": {"position": [0.03, 1.08, 0.42], "target": [0.03, 1.04, 0.0]},
                    "isolated_group": "",
                    "visible_ids": [
                        "pancreas",
                        "duodenum",
                        "hepatic-portal-vein",
                        "common-bile-duct",
                        "coeliac-trunk",
                        "aorta",
                        "stomach",
                    ],
                    "opacity_by_component": {"stomach": 25},
                    "selected_id": "pancreas",
                },
            ),
        ]

        presets: dict[str, ViewPreset] = {}
        for key, spec in specs:
            existing = ViewPreset.objects.filter(name=spec["name"], model_asset=model_asset).first()
            if existing:
                presets[key] = existing
            else:
                presets[key] = create_view_preset(
                    actor=admin,
                    model_asset=model_asset,
                    **spec,
                )
        return presets

    def _publish_profile(self, profile: OrganStudyProfile, admin: User) -> None:
        transition_study_profile_state(
            profile=profile,
            target_state=ContentState.IN_REVIEW,
            actor=admin,
            clinical_reviewer=REVIEWER_NAME,
            review_date=REVIEW_DATE,
        )
        transition_study_profile_state(
            profile=profile, target_state=ContentState.APPROVED, actor=admin
        )
        transition_study_profile_state(
            profile=profile, target_state=ContentState.PUBLISHED, actor=admin
        )

    def _seed_study_profiles(
        self,
        admin: User,
        fullbody: ModelAsset,
        presets: dict[str, ViewPreset],
    ) -> dict[str, OrganStudyProfile]:
        # 1. Liver complete 13-section profile (version 3 so learner progress at v2 shows newer-version notice!)
        liver_profile = OrganStudyProfile.objects.filter(
            structure_id="liver", state=ContentState.PUBLISHED
        ).first()
        if not liver_profile:
            liver = AnatomyStructure.objects.get(id="liver")
            liver_profile = create_study_profile(
                actor=admin,
                structure=liver,
                model_asset=fullbody,
                title="Liver — complete profile",
                subtitle="Hepar · the body's largest internal organ and gland",
                version=3,
                content_version="2.1",
                learner_level=LearnerLevel.INTERMEDIATE,
                estimated_study_minutes=60,
                references=TEXTBOOK_REFS,
                overview_data={
                    "functions": [
                        {
                            "title": "Metabolism",
                            "text": "Carbohydrate, lipid and protein metabolism; glycogen storage.",
                        },
                        {
                            "title": "Bile production",
                            "text": "Secretes bile for fat emulsification, stored in the gallbladder.",
                        },
                        {
                            "title": "Synthesis",
                            "text": "Produces plasma proteins such as albumin and clotting factors.",
                        },
                        {
                            "title": "Detoxification",
                            "text": "Clears drugs, toxins and bilirubin from the blood.",
                        },
                    ],
                    "location": {
                        "text": "Right upper quadrant, beneath the right dome of the diaphragm.",
                        "region_label": "RUQ · Epigastrium",
                    },
                    "highlight": {
                        "title": "Dual blood supply",
                        "items": [
                            {"value": "~75%", "label": "Portal vein", "tone": "default"},
                            {"value": "~25%", "label": "Hepatic artery", "tone": "accent"},
                        ],
                    },
                },
                surroundings=[
                    {"aspect": "Anterior", "text": "Diaphragm, anterior abdominal wall"},
                    {"aspect": "Posterior", "text": "IVC, right kidney, right suprarenal gland"},
                    {"aspect": "Inferior", "text": "Gallbladder, duodenum, hepatic flexure"},
                    {"aspect": "Left", "text": "Stomach, oesophagus"},
                ],
                layers=[
                    {"label": "Liver surface", "group_name": "Liver surface", "color": "surface"},
                    {
                        "label": "Couinaud segments",
                        "group_name": "Couinaud segments",
                        "color": "couinaud",
                    },
                    {
                        "label": "Hepatic arteries",
                        "group_name": "Hepatic arteries",
                        "color": "artery",
                    },
                    {"label": "Portal vein", "group_name": "Portal vein", "color": "portal"},
                    {"label": "Hepatic veins", "group_name": "Hepatic veins", "color": "hepvein"},
                    {"label": "Biliary tree", "group_name": "Biliary tree", "color": "biliary"},
                    {"label": "Hepatic plexus", "group_name": None, "color": "nerve"},
                ],
                hotspot_ids=[
                    "falciform-ligament",
                    "liver-right-lobe",
                    "liver-left-lobe",
                    "gallbladder",
                ],
            )

            liver_sections: list[
                tuple[str, str, list[dict[str, Any]], list[str], str | None, list[dict[str, Any]]]
            ] = [
                (
                    StudySectionType.OVERVIEW,
                    "The liver (hepar) is the largest internal organ and gland, weighing about 1.5 kg in adults.",
                    [
                        _p(
                            _t("The "),
                            _ref("liver", "liver"),
                            _t(
                                " (hepar) is the largest internal organ and the largest gland in the body, weighing about 1.5 kg in adults. It sits in the right upper quadrant under the "
                            ),
                            _ref("diaphragm", "diaphragm"),
                            _t(
                                ", receives a dual blood supply, and drains bile to the duodenum through the biliary tree."
                            ),
                        ),
                        _facts(
                            ("System", "Digestive (accessory organ)"),
                            ("Region", "Right upper quadrant · epigastrium"),
                            ("Average mass", "≈1.5 kg (adult)"),
                        ),
                    ],
                    ["liver", "diaphragm"],
                    "liver-anterior",
                    [],
                ),
                (
                    StudySectionType.LOCATION_AND_SURFACE_ANATOMY,
                    "The liver occupies the right hypochondrium and epigastrium beneath the right costal margin.",
                    [
                        _p(
                            _t(
                                "The liver occupies the right hypochondrium and epigastrium and extends into the left hypochondrium. Most of it lies under cover of the right ribs and costal cartilages; it moves down with the "
                            ),
                            _ref("diaphragm", "diaphragm"),
                            _t(" on inspiration."),
                        ),
                        _list(
                            [
                                _t(
                                    "Upper border: about the 5th rib / intercostal space in the right midclavicular line."
                                )
                            ],
                            [
                                _t(
                                    "Inferior border: follows the right costal margin, crossing the epigastrium to the left."
                                )
                            ],
                            [
                                _t("Fundus of the "),
                                _ref("gallbladder", "gallbladder"),
                                _t(": near the tip of the right 9th costal cartilage."),
                            ],
                        ),
                    ],
                    ["diaphragm", "gallbladder"],
                    "liver-anterior",
                    [],
                ),
                (
                    StudySectionType.PARTS_AND_SUBDIVISIONS,
                    "Anatomically divided into right, left, caudate, and quadrate lobes; functionally into eight Couinaud segments.",
                    [
                        _p(
                            _t("Anatomically the liver has a "),
                            _ref("liver-right-lobe", "right lobe"),
                            _t(" and a "),
                            _ref("liver-left-lobe", "left lobe"),
                            _t(", separated anteriorly by the "),
                            _ref("falciform-ligament", "falciform ligament"),
                            _t(". The visceral surface also shows the "),
                            _ref("liver-caudate-lobe", "caudate lobe"),
                            _t(" and the "),
                            _ref("liver-quadrate-lobe", "quadrate lobe"),
                            _t(" on either side of the "),
                            _ref("porta-hepatis", "porta hepatis"),
                            _t("."),
                        ),
                        _p(
                            _t("Functionally it is divided into eight "),
                            _ref("couinaud-segments", "Couinaud segments"),
                            _t(", each with its own portal pedicle and hepatic venous drainage."),
                        ),
                        _facts(
                            ("Surfaces", "Diaphragmatic, visceral"),
                            ("Peritoneum-free", "Bare area, gallbladder fossa, porta hepatis"),
                        ),
                    ],
                    [
                        "liver-right-lobe",
                        "liver-left-lobe",
                        "falciform-ligament",
                        "liver-caudate-lobe",
                        "liver-quadrate-lobe",
                        "porta-hepatis",
                        "couinaud-segments",
                    ],
                    "liver-visceral",
                    [],
                ),
                (
                    StudySectionType.RELATIONS,
                    "Anteriorly contacts diaphragm; posteriorly IVC and right kidney; inferiorly gallbladder, duodenum, and stomach.",
                    [
                        _callouts(
                            (
                                "Anterior",
                                [_ref("diaphragm", "Diaphragm"), _t(", anterior abdominal wall.")],
                            ),
                            (
                                "Posterior",
                                [
                                    _ref("inferior-vena-cava", "IVC"),
                                    _t(", "),
                                    _ref("kidney-right", "right kidney"),
                                    _t(", right suprarenal gland, "),
                                    _ref("oesophagus", "oesophagus"),
                                    _t(" (left lobe)."),
                                ],
                            ),
                            (
                                "Inferior (visceral)",
                                [
                                    _ref("gallbladder", "Gallbladder"),
                                    _t(", "),
                                    _ref("duodenum", "duodenum"),
                                    _t(", hepatic flexure of the colon, "),
                                    _ref("stomach", "stomach"),
                                    _t("."),
                                ],
                            ),
                            (
                                "Peritoneal attachments",
                                [
                                    _ref("falciform-ligament", "Falciform"),
                                    _t(", coronary and triangular ligaments; the "),
                                    _ref("bare-area-of-liver", "bare area"),
                                    _t(" lies directly on the diaphragm."),
                                ],
                            ),
                        )
                    ],
                    [
                        "diaphragm",
                        "inferior-vena-cava",
                        "kidney-right",
                        "oesophagus",
                        "gallbladder",
                        "duodenum",
                        "stomach",
                        "falciform-ligament",
                        "bare-area-of-liver",
                    ],
                    "liver-visceral",
                    [],
                ),
                (
                    StudySectionType.ARTERIAL_SUPPLY,
                    "Oxygenated blood arrives via the proper hepatic artery from the common hepatic artery (coeliac trunk).",
                    [
                        _p(
                            _t("The liver receives oxygenated blood from the "),
                            _ref("hepatic-artery-proper", "proper hepatic artery"),
                            _t(", a continuation of the "),
                            _ref("common-hepatic-artery", "common hepatic artery"),
                            _t(
                                " from the coeliac trunk. At the porta hepatis it divides into right and left hepatic arteries."
                            ),
                        ),
                        {
                            "type": "branching",
                            "title": "Branching pattern",
                            "nodes": [
                                {
                                    "anatomy_id": "coeliac-trunk",
                                    "label": "Coeliac trunk",
                                    "children": [
                                        {
                                            "anatomy_id": "common-hepatic-artery",
                                            "label": "Common hepatic artery",
                                            "children": [
                                                {
                                                    "anatomy_id": "gastroduodenal-artery",
                                                    "label": "Gastroduodenal artery",
                                                    "children": [],
                                                },
                                                {
                                                    "anatomy_id": "hepatic-artery-proper",
                                                    "label": "Proper hepatic artery",
                                                    "children": [
                                                        {
                                                            "anatomy_id": "right-hepatic-artery",
                                                            "label": "Right hepatic artery",
                                                            "children": [
                                                                {
                                                                    "anatomy_id": "cystic-artery",
                                                                    "label": "Cystic artery",
                                                                    "children": [],
                                                                }
                                                            ],
                                                        },
                                                        {
                                                            "anatomy_id": "left-hepatic-artery",
                                                            "label": "Left hepatic artery",
                                                            "children": [],
                                                        },
                                                    ],
                                                },
                                            ],
                                        }
                                    ],
                                }
                            ],
                        },
                        _callouts(
                            (
                                "Territory",
                                [
                                    _t(
                                        "Right hepatic artery → segments V–VIII. Left hepatic artery → segments II–IV. Caudate lobe (I) receives branches from both."
                                    )
                                ],
                            ),
                            (
                                "Common variation",
                                [
                                    _t("A replaced right hepatic artery may arise from the "),
                                    _ref(
                                        "superior-mesenteric-artery", "superior mesenteric artery"
                                    ),
                                    _t(". See section 10 for sourced frequencies."),
                                ],
                            ),
                        ),
                    ],
                    [
                        "coeliac-trunk",
                        "common-hepatic-artery",
                        "gastroduodenal-artery",
                        "hepatic-artery-proper",
                        "right-hepatic-artery",
                        "left-hepatic-artery",
                        "cystic-artery",
                        "superior-mesenteric-artery",
                    ],
                    "liver-arteries",
                    [],
                ),
                (
                    StudySectionType.VENOUS_DRAINAGE,
                    "Hepatic portal vein supplies ~75% inflow; right, middle, and left hepatic veins drain directly to the IVC.",
                    [
                        _p(
                            _t("The right, middle and left "),
                            _ref("hepatic-veins", "hepatic veins"),
                            _t(" drain the liver into the "),
                            _ref("inferior-vena-cava", "inferior vena cava"),
                            _t(" just below the diaphragm."),
                        ),
                        _p(
                            _t("Inflow (≈75% of hepatic blood flow) arrives through the "),
                            _ref("hepatic-portal-vein", "hepatic portal vein"),
                            _t(", formed behind the pancreatic neck by the "),
                            _ref("superior-mesenteric-vein", "superior mesenteric"),
                            _t(" and "),
                            _ref("splenic-vein", "splenic"),
                            _t(" veins."),
                        ),
                    ],
                    [
                        "hepatic-veins",
                        "inferior-vena-cava",
                        "hepatic-portal-vein",
                        "superior-mesenteric-vein",
                        "splenic-vein",
                    ],
                    "liver-hepatic-veins",
                    [],
                ),
                (
                    StudySectionType.LYMPHATIC_DRAINAGE,
                    "Most hepatic lymph drains to nodes at the porta hepatis, coeliac nodes, and posterior mediastinal nodes.",
                    [
                        _p(
                            _t("Most hepatic lymph passes to nodes at the "),
                            _ref("porta-hepatis", "porta hepatis"),
                            _t(", then to the coeliac nodes and the cisterna chyli."),
                        ),
                        _p(
                            _t("Lymph from the "),
                            _ref("bare-area-of-liver", "bare area"),
                            _t(
                                " can pass through the diaphragm to phrenic and posterior mediastinal nodes."
                            ),
                        ),
                    ],
                    ["porta-hepatis", "bare-area-of-liver"],
                    None,
                    [],
                ),
                (
                    StudySectionType.INNERVATION,
                    "Autonomic innervation via the hepatic plexus (coeliac plexus sympathetic + hepatic branch of vagus).",
                    [
                        _p(
                            _t("The "),
                            _ref("hepatic-plexus", "hepatic plexus"),
                            _t(", derived from the "),
                            _ref("coeliac-plexus", "coeliac plexus"),
                            _t(
                                ", accompanies the hepatic artery and portal vein with parasympathetic fibres from the "
                            ),
                            _ref("hepatic-branch-of-vagus", "hepatic branch of the vagus"),
                            _t("."),
                        ),
                        _p(
                            _t(
                                "Irritation of diaphragmatic peritoneum may be referred to the right shoulder via the "
                            ),
                            _ref("phrenic-nerve", "phrenic nerve"),
                            _t(" (C3–C5)."),
                        ),
                    ],
                    [
                        "hepatic-plexus",
                        "coeliac-plexus",
                        "hepatic-branch-of-vagus",
                        "phrenic-nerve",
                    ],
                    None,
                    [],
                ),
                (
                    StudySectionType.FUNCTION,
                    "Metabolism, bile production, plasma protein synthesis, detoxification, and vitamin/iron storage.",
                    [
                        _list(
                            [
                                _t(
                                    "Metabolism of carbohydrate, lipid and protein; glycogen storage."
                                )
                            ],
                            [
                                _t("Bile production for fat emulsification, stored in the "),
                                _ref("gallbladder", "gallbladder"),
                                _t("."),
                            ],
                            [
                                _t(
                                    "Synthesis of plasma proteins such as albumin and clotting factors."
                                )
                            ],
                            [_t("Detoxification of drugs and toxins; conjugation of bilirubin.")],
                            [_t("Storage of vitamins (A, D, B12) and iron.")],
                        )
                    ],
                    ["gallbladder"],
                    None,
                    [],
                ),
                (
                    StudySectionType.ANATOMICAL_VARIATIONS,
                    "Replaced or accessory right hepatic artery from SMA (~10%) and left hepatic artery from LGA (~10%).",
                    [
                        _p(
                            _t(
                                "Hepatic arterial anatomy is variable. In a large donor series, roughly three in four people had the conventional pattern."
                            )
                        ),
                        _list(
                            [
                                _t("Replaced or accessory right hepatic artery from the "),
                                _ref("superior-mesenteric-artery", "SMA"),
                                _t(": about 1 in 10."),
                            ],
                            [
                                _t("Replaced or accessory left hepatic artery from the "),
                                _ref("left-gastric-artery", "left gastric artery"),
                                _t(": about 1 in 10."),
                            ],
                            [
                                _t(
                                    "Riedel's lobe: a tongue-like inferior projection of the right lobe."
                                )
                            ],
                        ),
                    ],
                    ["superior-mesenteric-artery", "left-gastric-artery"],
                    None,
                    [
                        {
                            "citation": "Hiatt JR, Gabbay J, Busuttil RW. Ann Surg. 1994;220(1):50–52.",
                            "edition": "",
                            "accessed_at": "2026-11-12",
                        }
                    ],
                ),
                (
                    StudySectionType.SURGICAL_ANATOMY_NOTES,
                    "Generic landmarks for review only: portal triad in hepatoduodenal ligament and hepatocystic triangle.",
                    [
                        _p(
                            _t(
                                "Generic landmarks for review only. The hepatoduodenal ligament carries the portal triad: "
                            ),
                            _ref("hepatic-portal-vein", "portal vein"),
                            _t(" posteriorly, "),
                            _ref("hepatic-artery-proper", "hepatic artery"),
                            _t(" anteromedially and "),
                            _ref("common-bile-duct", "bile duct"),
                            _t(" anterolaterally."),
                        ),
                        _callouts(
                            (
                                "Hepatocystic triangle",
                                [
                                    _t("Bounded by the "),
                                    _ref("cystic-duct", "cystic duct"),
                                    _t(", "),
                                    _ref("common-hepatic-duct", "common hepatic duct"),
                                    _t(" and inferior liver edge; usually contains the "),
                                    _ref("cystic-artery", "cystic artery"),
                                    _t("."),
                                ],
                            ),
                            (
                                "Structures at risk",
                                [
                                    _ref("right-hepatic-artery", "Right hepatic artery"),
                                    _t(
                                        " and variant arteries near the triangle; a replaced RHA typically runs behind the portal vein."
                                    ),
                                ],
                            ),
                        ),
                    ],
                    [
                        "hepatic-portal-vein",
                        "hepatic-artery-proper",
                        "common-bile-duct",
                        "cystic-duct",
                        "common-hepatic-duct",
                        "cystic-artery",
                        "right-hepatic-artery",
                    ],
                    "liver-portal-triad",
                    [],
                ),
                (
                    StudySectionType.KEY_FACTS_SUMMARY,
                    "Largest internal organ (~1.5 kg); dual supply (~75% portal vein, ~25% hepatic artery); eight Couinaud segments.",
                    [
                        _list(
                            [_t("Largest internal organ and gland, ≈1.5 kg.")],
                            [_t("Dual supply: portal vein ≈75%, hepatic artery ≈25% of flow.")],
                            [
                                _t(
                                    "Eight Couinaud segments; Cantlie's line divides functional right and left."
                                )
                            ],
                            [
                                _t(
                                    "Portal triad in the hepatoduodenal ligament; hepatic veins drain to the IVC."
                                )
                            ],
                            [_t("Bare area contacts the diaphragm without peritoneum.")],
                        )
                    ],
                    [],
                    None,
                    [],
                ),
                (
                    StudySectionType.REFERENCES,
                    "Sources supporting this content set, with edition and access date.",
                    [_p(_t("Sources supporting this content set, with edition and access date."))],
                    [],
                    None,
                    [
                        *TEXTBOOK_REFS,
                        {
                            "citation": "Couinaud C. Le foie: études anatomiques et chirurgicales.",
                            "edition": "Masson, 1957",
                            "accessed_at": "2026-11-12",
                        },
                    ],
                ),
            ]
            for stype, text, blocks, linked, preset_key, refs in liver_sections:
                upsert_study_section(
                    profile=liver_profile,
                    section_type=stype,
                    body_text=text,
                    blocks=blocks,
                    linked_structure_ids=linked,
                    view_preset=presets[preset_key] if preset_key else None,
                    references=refs,
                    actor=admin,
                )
            self._publish_profile(liver_profile, admin)

        # Additional organ profiles (Heart full; Right kidney partial with FR-012 empty sections; Stomach; Left lung; Gallbladder; Pancreas)
        profiles: dict[str, OrganStudyProfile] = {"liver": liver_profile}
        secondary_specs = [
            (
                "heart",
                "Heart — complete profile",
                "Cor · the four-chambered pump of the circulation",
                2,
                70,
                True,
                "Middle mediastinum, behind the sternum, resting on the diaphragm.",
                "Thorax · Mediastinum",
            ),
            (
                "kidney-right",
                "Right kidney — study profile",
                "Ren dexter · retroperitoneal excretory organ",
                1,
                45,
                False,
                "Retroperitoneal on the posterior abdominal wall (T12–L3).",
                "Abdomen · Retroperitoneum",
            ),
            (
                "stomach",
                "Stomach — study profile",
                "Gaster · muscular reservoir between oesophagus and duodenum",
                1,
                40,
                False,
                "Left upper quadrant and epigastrium beneath the diaphragm.",
                "LUQ · Epigastrium",
            ),
            (
                "lung-left",
                "Left lung — study profile",
                "Pulmo sinister · two-lobed respiratory organ",
                1,
                45,
                True,
                "Left pleural cavity within the thoracic cage.",
                "Thorax · Left pleural cavity",
            ),
            (
                "gallbladder",
                "Gallbladder — study profile",
                "Vesica biliaris · bile storage reservoir",
                1,
                30,
                False,
                "Gallbladder fossa on the visceral surface of the liver.",
                "Abdomen · RUQ",
            ),
            (
                "pancreas",
                "Pancreas — study profile",
                "Retroperitoneal exocrine and endocrine gland",
                1,
                45,
                False,
                "Across the posterior abdominal wall at L1–L2.",
                "Abdomen · Retroperitoneum",
            ),
        ]
        for sid, title, subtitle, ver, mins, full, loc_text, region_label in secondary_specs:
            existing = OrganStudyProfile.objects.filter(
                structure_id=sid, state=ContentState.PUBLISHED
            ).first()
            if existing:
                profiles[sid] = existing
                continue
            struct = AnatomyStructure.objects.get(id=sid)
            prof = create_study_profile(
                actor=admin,
                structure=struct,
                model_asset=fullbody,
                title=title,
                subtitle=subtitle,
                version=ver,
                content_version="2.1",
                learner_level=LearnerLevel.INTERMEDIATE,
                estimated_study_minutes=mins,
                references=TEXTBOOK_REFS,
                overview_data={
                    "functions": [
                        {"title": "Function", "text": struct.function or struct.description}
                    ],
                    "location": {"text": loc_text, "region_label": region_label},
                    "highlight": None,
                },
            )
            upsert_study_section(
                profile=prof,
                section_type=StudySectionType.OVERVIEW,
                body_text=struct.description,
                blocks=[_p(_t(struct.description))],
                linked_structure_ids=[sid],
                actor=admin,
            )
            upsert_study_section(
                profile=prof,
                section_type=StudySectionType.REFERENCES,
                body_text="Standard anatomical textbook references.",
                blocks=[_p(_t("Sources supporting this content set."))],
                references=TEXTBOOK_REFS,
                actor=admin,
            )
            if full:
                for sec in prof.sections.exclude(
                    section_type__in=[StudySectionType.OVERVIEW, StudySectionType.REFERENCES]
                ):
                    text = f"Clinically reviewed educational summary for {struct.name} — {sec.get_section_type_display()}."
                    upsert_study_section(
                        profile=prof,
                        section_type=sec.section_type,
                        body_text=text,
                        blocks=[_p(_t(text))],
                        linked_structure_ids=[sid],
                        actor=admin,
                    )
            self._publish_profile(prof, admin)
            profiles[sid] = prof

        return profiles

    def _seed_guided_tours(
        self,
        admin: User,
        profiles: dict[str, OrganStudyProfile],
        presets: dict[str, ViewPreset],
    ) -> dict[str, GuidedTour]:
        tours: dict[str, GuidedTour] = {}
        tours_spec = [
            (
                "liver",
                "Hepatobiliary walkthrough",
                "The liver, from surface to porta hepatis",
                "Surface landmarks → lobes → relations → vessels → nerves. Eight steps, exit at any time.",
                2,
                15,
                [
                    (
                        1,
                        "Surface landmarks",
                        "Start with the diaphragmatic surface: a large right lobe and a smaller, flatter left lobe beneath the diaphragm.",
                        ["liver-right-lobe", "liver-left-lobe"],
                        "liver-anterior",
                    ),
                    (
                        2,
                        "Lobes on the visceral surface",
                        "Turn to the visceral surface to find the caudate lobe beside the IVC.",
                        ["liver-caudate-lobe", "liver-right-lobe", "liver-left-lobe"],
                        "liver-visceral",
                    ),
                    (
                        3,
                        "Falciform ligament",
                        "The falciform ligament marks the anatomical boundary between right and left lobes anteriorly.",
                        ["falciform-ligament"],
                        "liver-anterior",
                    ),
                    (
                        4,
                        "Portal triad at the porta hepatis",
                        "Portal vein posteriorly, hepatic artery anteromedially and bile duct anterolaterally enter or leave at the porta hepatis.",
                        ["hepatic-portal-vein", "hepatic-artery-proper", "common-bile-duct"],
                        "liver-portal-triad",
                    ),
                    (
                        5,
                        "Arterial supply",
                        "Follow the coeliac trunk to the common hepatic artery, then the proper hepatic artery and its right and left branches.",
                        [
                            "coeliac-trunk",
                            "common-hepatic-artery",
                            "hepatic-artery-proper",
                            "right-hepatic-artery",
                            "left-hepatic-artery",
                        ],
                        "liver-arteries",
                    ),
                    (
                        6,
                        "Hepatic veins to the IVC",
                        "Three hepatic veins drain into the inferior vena cava just below the diaphragm.",
                        ["hepatic-veins", "inferior-vena-cava"],
                        "liver-hepatic-veins",
                    ),
                    (
                        7,
                        "Biliary tree",
                        "The cystic duct joins the common hepatic duct to form the common bile duct.",
                        ["gallbladder", "cystic-duct", "common-hepatic-duct", "common-bile-duct"],
                        "liver-biliary",
                    ),
                    (
                        8,
                        "Innervation",
                        "The hepatic plexus follows the hepatic artery. It is described here but is not separately modelled in this asset.",
                        ["hepatic-plexus"],
                        None,
                    ),
                ],
            ),
            (
                "kidney-right",
                "Kidney and renal hilum",
                "The kidney, from surface to hilum",
                "Position → relations → hilum. Seven steps, exit at any time.",
                1,
                12,
                [
                    (
                        1,
                        "Position",
                        "Both kidneys lie retroperitoneally; the right is usually slightly lower.",
                        ["kidney-right", "kidney-left"],
                        "kidney-anterior",
                    ),
                    (
                        2,
                        "Right kidney",
                        "The right kidney sits behind the liver and duodenum.",
                        ["kidney-right"],
                        "kidney-anterior",
                    ),
                    (
                        3,
                        "Great vessels",
                        "The aorta and IVC run between the kidneys.",
                        ["aorta", "inferior-vena-cava"],
                        "kidney-anterior",
                    ),
                    (
                        4,
                        "Renal hilum",
                        "At the hilum, from front to back: renal vein, renal artery, renal pelvis.",
                        ["renal-hilum"],
                        "kidney-hilum",
                    ),
                    (
                        5,
                        "Renal artery",
                        "Arises from the lateral aorta at about L1–L2.",
                        ["renal-artery"],
                        "kidney-hilum",
                    ),
                    (
                        6,
                        "Relation to the liver",
                        "The right kidney lies posterior to the liver.",
                        ["kidney-right", "liver-right-lobe"],
                        "kidney-hilum",
                    ),
                    (
                        7,
                        "Bladder",
                        "Urine passes down the ureters to the bladder in the pelvis.",
                        ["urinary-bladder"],
                        "kidney-anterior",
                    ),
                ],
            ),
            (
                "pancreas",
                "Pancreas — guided tour",
                "The pancreas and its neighbours",
                "Head → neck → body → tail → vessels. Nine steps, exit at any time.",
                1,
                14,
                [
                    (
                        1,
                        "Overview",
                        "The pancreas lies across the posterior abdominal wall.",
                        ["pancreas"],
                        "pancreas-anterior",
                    ),
                    (
                        2,
                        "Head in the duodenal curve",
                        "The head sits within the C-shaped duodenum.",
                        ["pancreas", "duodenum"],
                        "pancreas-anterior",
                    ),
                    (
                        3,
                        "Bile duct",
                        "The common bile duct passes behind or through the pancreatic head.",
                        ["common-bile-duct"],
                        "pancreas-anterior",
                    ),
                    (
                        4,
                        "Neck and portal vein",
                        "The portal vein forms behind the neck.",
                        ["hepatic-portal-vein"],
                        "pancreas-anterior",
                    ),
                    (
                        5,
                        "Superior mesenteric vein",
                        "One of the two tributaries forming the portal vein.",
                        ["superior-mesenteric-vein"],
                        None,
                    ),
                    (
                        6,
                        "Splenic vein",
                        "Runs behind the body of the pancreas.",
                        ["splenic-vein"],
                        None,
                    ),
                    (
                        7,
                        "Coeliac trunk",
                        "Lies just above the upper border of the pancreas.",
                        ["coeliac-trunk"],
                        "pancreas-anterior",
                    ),
                    (
                        8,
                        "Stomach",
                        "The stomach lies anterior, separated by the lesser sac.",
                        ["stomach"],
                        "pancreas-anterior",
                    ),
                    (
                        9,
                        "Aorta",
                        "The aorta lies posterior to the pancreas.",
                        ["aorta"],
                        "pancreas-anterior",
                    ),
                ],
            ),
        ]

        for key, title, headline, desc, ver, mins, steps in tours_spec:
            profile = profiles[key]
            existing = GuidedTour.objects.filter(
                profile=profile, state=ContentState.PUBLISHED
            ).first()
            if existing:
                tours[key] = existing
                continue
            tour = create_guided_tour(
                actor=admin,
                profile=profile,
                title=title,
                headline=headline,
                description=desc,
                version=ver,
                estimated_minutes=mins,
            )
            for order, stitle, stext, targets, pkey in steps:
                add_tour_step(
                    tour=tour,
                    order=order,
                    title=stitle,
                    text=stext,
                    target_ids=targets,
                    view_preset=presets[pkey] if pkey else None,
                    actor=admin,
                )
            transition_guided_tour_state(
                tour=tour,
                target_state=ContentState.IN_REVIEW,
                actor=admin,
                clinical_reviewer=REVIEWER_NAME,
                review_date=REVIEW_DATE,
            )
            transition_guided_tour_state(tour=tour, target_state=ContentState.APPROVED, actor=admin)
            transition_guided_tour_state(
                tour=tour, target_state=ContentState.PUBLISHED, actor=admin
            )
            tours[key] = tour

        return tours

    def _seed_learning_resources(
        self,
        profiles: dict[str, OrganStudyProfile],
        tours: dict[str, GuidedTour],
        presets: dict[str, ViewPreset],
    ) -> None:
        specs = [
            (
                1,
                LearningResourceKind.STUDY_GUIDE,
                "Liver — complete profile",
                "13 sections · Intermediate · ~60 min",
                "liver",
                profiles["liver"],
                None,
                None,
            ),
            (
                2,
                LearningResourceKind.GUIDED_TOUR,
                "Hepatobiliary walkthrough",
                "8 steps · Unscored · ~15 min",
                "liver",
                None,
                tours["liver"],
                None,
            ),
            (
                3,
                LearningResourceKind.DIAGRAM,
                "Couinaud segments",
                "Anterior and visceral views",
                "liver",
                None,
                None,
                presets["liver-segments"],
            ),
            (
                4,
                LearningResourceKind.STUDY_GUIDE,
                "Heart — complete profile",
                "13 sections · Intermediate · ~70 min",
                "heart",
                profiles["heart"],
                None,
                None,
            ),
            (
                5,
                LearningResourceKind.GUIDED_TOUR,
                "Kidney and renal hilum",
                "7 steps · Unscored · ~12 min",
                "kidney-right",
                None,
                tours["kidney-right"],
                None,
            ),
            (
                6,
                LearningResourceKind.DIAGRAM,
                "Portal–systemic anastomoses",
                "Labelled schematic",
                "liver",
                None,
                None,
                presets["liver-portal-systemic"],
            ),
        ]
        for order, kind, title, meta, sid, prof, tour, preset in specs:
            LearningResource.objects.update_or_create(
                title=title,
                defaults={
                    "kind": kind,
                    "meta": meta,
                    "structure_id": sid,
                    "profile": prof,
                    "tour": tour,
                    "preset": preset,
                    "display_order": order,
                },
            )

    def _seed_learner_activity(
        self,
        users: dict[str, User],
        profiles: dict[str, OrganStudyProfile],
        tours: dict[str, GuidedTour],
    ) -> None:
        educator = users["educator"]
        now = timezone.now()
        today = timezone.localdate()

        liver_p = profiles["liver"]
        heart_p = profiles["heart"]
        kidney_p = profiles["kidney-right"]
        stomach_p = profiles["stomach"]
        lung_p = profiles["lung-left"]
        gb_p = profiles["gallbladder"]
        pancreas_tour = tours["pancreas"]

        liver_secs = [str(s.id) for s in liver_p.sections.order_by("order")]
        heart_secs = [str(s.id) for s in heart_p.sections.order_by("order")]
        kidney_secs = [str(s.id) for s in kidney_p.sections.order_by("order")]
        stomach_secs = [str(s.id) for s in stomach_p.sections.order_by("order")]
        lung_secs = [str(s.id) for s in lung_p.sections.order_by("order")]
        gb_secs = [str(s.id) for s in gb_p.sections.order_by("order")]

        for learner in (users["demo_learner"], users["learner_progress"]):
            # Seed Liver at profile_version=2 while v3 is published -> demonstrates §6.4 newer-version banner!
            progress_rows = [
                (liver_p, 2, liver_secs[:8], now - timedelta(hours=2)),
                (heart_p, heart_p.version, heart_secs[:13], now - timedelta(days=1)),
                (kidney_p, kidney_p.version, kidney_secs[:5], now - timedelta(days=2)),
                (stomach_p, stomach_p.version, stomach_secs[:3], now - timedelta(days=6)),
                (lung_p, lung_p.version, lung_secs[:10], now - timedelta(days=9)),
                (gb_p, gb_p.version, gb_secs[:3], now - timedelta(days=12)),
            ]
            for prof, ver, sec_ids, opened in progress_rows:
                StudyProgress.objects.update_or_create(
                    user=learner,
                    profile=prof,
                    defaults={
                        "profile_version": ver,
                        "reviewed_section_ids": sec_ids,
                        "last_opened": opened,
                    },
                )

            for sid in (
                "liver",
                "hepatic-portal-vein",
                "left-anterior-descending-artery",
                "renal-hilum",
                "cystic-artery",
                "hepatic-branch-of-vagus",
            ):
                create_bookmark(user=learner, structure_id=sid)

            if not learner.study_notes.exists():
                create_study_note(
                    user=learner,
                    structure_id="liver",
                    note_text="Check for replaced RHA behind the portal vein before reviewing the hepatocystic triangle.",
                )
                create_study_note(
                    user=learner,
                    structure_id="hepatic-portal-vein",
                    note_text="Formed by SMV + splenic vein behind pancreatic neck.",
                )
                create_study_note(
                    user=learner,
                    structure_id="renal-hilum",
                    note_text="Order front to back: vein, artery, pelvis.",
                )

            if not learner.activities.exists():
                UserActivity.objects.bulk_create(
                    [
                        UserActivity(
                            user=learner,
                            kind=ActivityKind.STUDIED,
                            title="Liver · Arterial supply",
                            detail="Studied · Marked reviewed",
                            occurred_at=now - timedelta(hours=1),
                            target_type=ActivityTargetType.PROFILE_SECTION,
                            target_id=str(liver_p.id),
                            target_section_id=liver_secs[4],
                        ),
                        UserActivity(
                            user=learner,
                            kind=ActivityKind.TOUR,
                            title="Hepatobiliary walkthrough",
                            detail="Guided tour · Steps 1–4",
                            occurred_at=now - timedelta(hours=2),
                            target_type=ActivityTargetType.TOUR,
                            target_id=str(tours["liver"].id),
                        ),
                        UserActivity(
                            user=learner,
                            kind=ActivityKind.VIEWED,
                            title="Gallbladder",
                            detail="Viewed · Explorer",
                            occurred_at=now - timedelta(hours=3),
                            target_type=ActivityTargetType.STRUCTURE,
                            target_id="gallbladder",
                        ),
                        UserActivity(
                            user=learner,
                            kind=ActivityKind.COMPLETED_PROFILE,
                            title="Heart · Key facts summary",
                            detail="Studied · Completed profile",
                            occurred_at=now - timedelta(days=1),
                            target_type=ActivityTargetType.PROFILE_SECTION,
                            target_id=str(heart_p.id),
                            target_section_id=heart_secs[11],
                        ),
                    ]
                )

            # 7-day study time totaling 580 min (9h 40m) across 4 organs
            weekly_minutes = [80, 100, 55, 90, 30, 75, 150]
            for idx, mins in enumerate(weekly_minutes):
                day = today - timedelta(days=6 - idx)
                StudyTimeEntry.objects.update_or_create(
                    user=learner,
                    date=day,
                    defaults={"minutes": mins, "organ_count": 4},
                )

            if not EducatorRecommendation.objects.filter(
                educator=educator, learner=learner, study_profile=kidney_p
            ).exists():
                create_educator_recommendation(
                    educator=educator,
                    learner=learner,
                    study_profile=kidney_p,
                    note="Review right kidney posterior abdominal wall relations.",
                )
            if not EducatorRecommendation.objects.filter(
                educator=educator, learner=learner, guided_tour=pancreas_tour
            ).exists():
                create_educator_recommendation(
                    educator=educator,
                    learner=learner,
                    guided_tour=pancreas_tour,
                    note="Walk through pancreas and neighbouring great vessels.",
                )
