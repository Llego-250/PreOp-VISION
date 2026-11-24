"""Idempotent seed command matching Software Testing Plan §4 and SRS AC-02 / AC-07.

Seeds:
- All 5 RBAC roles and permissions, plus test accounts for every role
  (including a learner with zero history and a learner with multi-organ progress).
- 5 published body systems and >= 20 approved published structures, plus 1 draft
  and 1 retired structure for FR-007 / TC-05 negative testing.
- Published 3D model assets:
  - full_body_ref v3.2.0 (20+ validated mapped components + text-only component + visibility groups)
  - abdomen_ref v3.2.0 (validated regional manifest)
  - fused_body_ref v1.0.0 (deliberately fused mesh negative-test asset, view-only)
- Clinically reviewed study profiles for launch systems:
  - Liver (all 13 standard sections populated + 'Portal triad' view preset)
  - Heart (all 13 standard sections populated)
  - Right kidney (partial sections to verify FR-012 'Not provided in this content set')
  - Left lung & Vagus nerve
- Published 8-step unscored guided tour ('Hepatobiliary Walkthrough') on the Liver profile.
- Learner progress (8/13 = 62% on Liver per TC-18), bookmarks, private plain-text note,
  and an educator recommendation.

No real patient data is used anywhere (SRS NFR-008, Test Plan §4).
"""

from __future__ import annotations

from datetime import date

from django.core.management.base import BaseCommand
from django.db import transaction

from apps.accounts.constants import LearnerLevel, RoleCode
from apps.accounts.models import EducatorLearnerLink, User
from apps.accounts.services import create_user, ensure_default_roles
from apps.anatomy.models import (
    AnatomyStructure,
    AnatomySystem,
    RelationType,
    StructureRelation,
)
from apps.assets.models import Laterality, ModelAsset
from apps.assets.services import (
    approve_model_clinical_review,
    attach_and_validate_manifest,
    mark_manual_interaction_tested,
    publish_model_asset,
    register_candidate_asset,
)
from apps.common.constants import ContentState
from apps.learning.services import create_bookmark, create_study_note, upsert_study_progress
from apps.study.constants import StudySectionType
from apps.study.models import EducatorRecommendation, GuidedTour, OrganStudyProfile, ViewPreset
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
DEFAULT_REFERENCES = [
    {"citation": "Standring S. Gray's Anatomy, 42nd ed. Elsevier.", "accessed": "2026-11-12"},
    {
        "citation": "Moore KL, Dalley AF. Clinically Oriented Anatomy, 9th ed.",
        "accessed": "2026-11-12",
    },
]


class Command(BaseCommand):
    help = "Seed deterministic, idempotent PreOp Vision test and reference data (Test Plan §4)."

    @transaction.atomic
    def handle(self, *args, **options) -> None:
        ensure_default_roles()
        users = self._seed_users()
        content_admin = users["content_admin"]
        self._seed_systems_and_structures()
        models_map = self._seed_model_assets(content_admin)
        profiles_map = self._seed_study_profiles_and_tours(content_admin, models_map)
        self._seed_learner_activity(users, profiles_map)
        self.stdout.write(
            self.style.SUCCESS(
                "PreOp Vision seed complete: 6 accounts, 5 systems, 24 structures (22 published), "
                "3 model assets, 5 study profiles, and 8-step Liver guided tour."
            )
        )

    def _get_or_create_user(
        self,
        *,
        email: str,
        first_name: str,
        last_name: str,
        role_code: str,
    ) -> User:
        existing = User.objects.filter(email=email).first()
        if existing:
            return existing
        return create_user(
            email=email,
            password="PreOpVision!2026",
            first_name=first_name,
            last_name=last_name,
            institution="PreOp Vision Teaching Reference",
            role_code=role_code,
            terms_accepted=True,
        )

    def _seed_users(self) -> dict[str, User]:
        learner = self._get_or_create_user(
            email="learner@preop.local",
            first_name="Jordan",
            last_name="Newlearner",
            role_code=RoleCode.LEARNER,
        )
        learner_progress = self._get_or_create_user(
            email="learner.progress@preop.local",
            first_name="Solide",
            last_name="Aze",
            role_code=RoleCode.LEARNER,
        )
        clinician = self._get_or_create_user(
            email="clinician@preop.local",
            first_name="Dr. Maya",
            last_name="Patel",
            role_code=RoleCode.CLINICIAN,
        )
        educator = self._get_or_create_user(
            email="educator@preop.local",
            first_name="Prof. Arthur",
            last_name="Pendelton",
            role_code=RoleCode.EDUCATOR,
        )
        content_admin = self._get_or_create_user(
            email="content.admin@preop.local",
            first_name="Claire",
            last_name="Curator",
            role_code=RoleCode.CONTENT_ADMIN,
        )
        system_admin = self._get_or_create_user(
            email="system.admin@preop.local",
            first_name="Victor",
            last_name="Sysadmin",
            role_code=RoleCode.SYSTEM_ADMIN,
        )
        EducatorLearnerLink.objects.get_or_create(educator=educator, learner=learner_progress)
        EducatorLearnerLink.objects.get_or_create(educator=educator, learner=learner)
        return {
            "learner": learner,
            "learner_progress": learner_progress,
            "clinician": clinician,
            "educator": educator,
            "content_admin": content_admin,
            "system_admin": system_admin,
        }

    def _seed_systems_and_structures(self) -> None:
        systems_spec = [
            (
                "digestive",
                "Digestive system",
                "Alimentary tract and accessory digestive organs.",
                1,
            ),
            (
                "cardiovascular",
                "Cardiovascular system",
                "Heart and systemic/pulmonary vasculature.",
                2,
            ),
            ("respiratory", "Respiratory system", "Airways, lungs, and pleural structures.", 3),
            ("urinary", "Urinary system", "Kidneys, ureters, and urinary tract.", 4),
            ("nervous", "Nervous system", "Central and peripheral autonomic/somatic nerves.", 5),
        ]
        systems: dict[str, AnatomySystem] = {}
        for sid, name, desc, order in systems_spec:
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

        # 22 published structures (>= 20 required by AC-02) + 1 draft + 1 retired (Test Plan §4)
        structures_spec = [
            # Digestive
            (
                "liver",
                None,
                "digestive",
                "abdomen",
                "hepatobiliary",
                "Liver",
                ["hepar"],
                "Largest internal organ and metabolic gland in the human body.",
                "Right hypochondrium and epigastrium beneath the right dome of the diaphragm.",
                "Metabolism, bile synthesis, plasma protein production, detoxification.",
            ),
            (
                "liver_right_lobe",
                "liver",
                "digestive",
                "abdomen",
                "hepatobiliary",
                "Right lobe of liver",
                ["lobus hepatis dexter"],
                "Largest anatomical lobe of the liver situated right of the falciform ligament.",
                "Right upper quadrant beneath ribs 7–11.",
                "Contributes segments V–VIII of hepatic parenchymal function.",
            ),
            (
                "liver_left_lobe",
                "liver",
                "digestive",
                "abdomen",
                "hepatobiliary",
                "Left lobe of liver",
                ["lobus hepatis sinister"],
                "Smaller anatomical lobe extending toward the left hypochondrium.",
                "Epigastrium and left hypochondrium.",
                "Contributes segments II–IV of hepatic parenchymal function.",
            ),
            (
                "liver_caudate_lobe",
                "liver",
                "digestive",
                "abdomen",
                "hepatobiliary",
                "Caudate lobe of liver",
                ["segment I", "Spigelian lobe"],
                "Posteriorly positioned autonomous hepatic segment with direct IVC venous drainage.",
                "Posterior surface of liver adjacent to the inferior vena cava.",
                "Independent hepatic venous outflow into the IVC.",
            ),
            (
                "gallbladder",
                None,
                "digestive",
                "abdomen",
                "hepatobiliary",
                "Gallbladder",
                ["vesica biliaris"],
                "Pear-shaped sac storing and concentrating hepatic bile.",
                "Gallbladder fossa on visceral surface of the liver (segments IVb and V).",
                "Bile storage, concentration, and regulated release into the cystic duct.",
            ),
            (
                "common_bile_duct",
                None,
                "digestive",
                "abdomen",
                "hepatobiliary",
                "Common bile duct",
                ["ductus choledochus", "CBD"],
                "Duct formed by union of the common hepatic duct and cystic duct.",
                "Runs in the free edge of the lesser omentum anterior to the portal vein.",
                "Conveys bile into the second part of the duodenum.",
            ),
            (
                "stomach",
                None,
                "digestive",
                "abdomen",
                "upper_gi",
                "Stomach",
                ["gaster"],
                "J-shaped muscular reservoir between the oesophagus and duodenum.",
                "Epigastrium, umbilical region, and left hypochondrium.",
                "Mechanical churning, acid secretion, and enzymatic digestion.",
            ),
            (
                "pancreas",
                None,
                "digestive",
                "abdomen",
                "hepatobiliary",
                "Pancreas",
                ["pancreas"],
                "Retroperitoneal exocrine and endocrine gland.",
                "Posterior abdominal wall spanning C-loop of duodenum to splenic hilum.",
                "Digestive enzyme secretion and insulin/glucagon homeostasis.",
            ),
            (
                "duodenum",
                None,
                "digestive",
                "abdomen",
                "upper_gi",
                "Duodenum",
                ["duodenum"],
                "First C-shaped segment of the small intestine receiving bile and pancreatic ducts.",
                "Epigastric and umbilical regions around the head of the pancreas.",
                "Neutralization of gastric chyme and enzymatic nutrient breakdown.",
            ),
            (
                "ligamentum_teres",
                "liver",
                "digestive",
                "abdomen",
                "hepatobiliary",
                "Ligamentum teres hepatis",
                ["round ligament of liver"],
                "Fibrous remnant of the left umbilical vein in the free edge of the falciform ligament.",
                "Inferior free margin of the falciform ligament entering the umbilical fissure.",
                "Anatomical landmark dividing segments III and IVb.",
            ),
            # Cardiovascular
            (
                "heart",
                None,
                "cardiovascular",
                "thorax",
                "mediastinum",
                "Heart",
                ["cor"],
                "Four-chambered fibromuscular pump driving systemic and pulmonary circulation.",
                "Middle mediastinum enclosed within the pericardial sac.",
                "Continuous oxygenated and deoxygenated blood propulsion.",
            ),
            (
                "hepatic_portal_vein",
                None,
                "cardiovascular",
                "abdomen",
                "portal_venous",
                "Hepatic portal vein",
                ["portal vein", "vena portae hepatis"],
                "Major venous trunk formed by superior mesenteric and splenic veins.",
                "Posterior to the pancreatic neck ascending in the hepatoduodenal ligament.",
                "Supplies ~75% of total hepatic blood flow with nutrient-rich venous blood.",
            ),
            (
                "proper_hepatic_artery",
                None,
                "cardiovascular",
                "abdomen",
                "celiac_arterial",
                "Proper hepatic artery",
                ["hepatic artery proper", "arteria hepatica propria"],
                "Branch of the common hepatic artery supplying oxygenated blood to the liver.",
                "Ascends in the hepatoduodenal ligament medial to the bile duct and anterior to the portal vein.",
                "Supplies ~25% of hepatic blood flow and main oxygenation to biliary ducts.",
            ),
            (
                "common_hepatic_artery",
                None,
                "cardiovascular",
                "abdomen",
                "celiac_arterial",
                "Common hepatic artery",
                ["arteria hepatica communis"],
                "Major branch of the coeliac trunk dividing into gastroduodenal and proper hepatic arteries.",
                "Superior border of the pancreatic body/head.",
                "Arterial supply to liver, gallbladder, stomach, and proximal duodenum.",
            ),
            (
                "cystic_artery",
                None,
                "cardiovascular",
                "abdomen",
                "celiac_arterial",
                "Cystic artery",
                ["arteria cystica"],
                "Primary arterial supply to the gallbladder, typically arising from the right hepatic artery.",
                "Traverses the hepatocystic (Calot) triangle.",
                "Supplies arterial blood to the gallbladder wall and cystic duct.",
            ),
            (
                "inferior_vena_cava",
                None,
                "cardiovascular",
                "abdomen",
                "systemic_venous",
                "Inferior vena cava",
                ["IVC", "vena cava inferior"],
                "Largest systemic vein returning venous blood from lower body and abdomen to right atrium.",
                "Right of abdominal aorta along posterior abdominal wall and posterior liver groove.",
                "Receives hepatic, renal, and lumbar venous return.",
            ),
            (
                "coeliac_trunk",
                None,
                "cardiovascular",
                "abdomen",
                "celiac_arterial",
                "Coeliac trunk",
                ["celiac axis", "truncus coeliacus"],
                "First anterior visceral branch of the abdominal aorta at T12.",
                "Superior to the pancreatic body at the T12 vertebral level.",
                "Gives rise to left gastric, splenic, and common hepatic arteries.",
            ),
            # Respiratory
            (
                "left_lung",
                None,
                "respiratory",
                "thorax",
                "pulmonary",
                "Left lung",
                ["pulmo sinister"],
                "Two-lobed pulmonary organ featuring the cardiac notch and lingula.",
                "Left pleural cavity within the thoracic cage.",
                "Alveolar oxygen uptake and carbon dioxide elimination.",
            ),
            (
                "diaphragm",
                None,
                "respiratory",
                "thorax",
                "thoracoabdominal",
                "Thoracic diaphragm",
                ["diaphragma"],
                "Dome-shaped musculotendinous sheet separating thoracic and abdominal cavities.",
                "Inferior thoracic aperture superior to liver, stomach, and spleen.",
                "Primary inspiratory muscle and anatomical boundary with caval/aortic hiatuses.",
            ),
            # Urinary
            (
                "right_kidney",
                None,
                "urinary",
                "abdomen",
                "retroperitoneum",
                "Right kidney",
                ["ren dexter"],
                "Retroperitoneal bean-shaped excretory organ positioned slightly lower than the left kidney.",
                "Posterior abdominal wall (T12–L3) inferior to the right lobe of the liver.",
                "Filtration of plasma, fluid/electrolyte balance, and endocrine regulation.",
            ),
            (
                "left_kidney",
                None,
                "urinary",
                "abdomen",
                "retroperitoneum",
                "Left kidney",
                ["ren sinister"],
                "Retroperitoneal excretory organ situated adjacent to the spleen and tail of pancreas.",
                "Posterior abdominal wall (T11–L2).",
                "Glomerular filtration, tubular reabsorption, and blood pressure regulation.",
            ),
            # Nervous
            (
                "vagus_nerve",
                None,
                "nervous",
                "thorax",
                "autonomic",
                "Vagus nerve (CN X)",
                ["cranial nerve X", "hepatic branch of vagus"],
                "Tenth cranial nerve providing major parasympathetic innervation to thoracic and abdominal viscera.",
                "Descends through carotid sheath, posterior mediastinum, and oesophageal hiatus.",
                "Parasympathetic autonomic control and visceral sensory feedback.",
            ),
        ]

        for (
            aid,
            parent_id,
            sys_id,
            region,
            group,
            name,
            synonyms,
            desc,
            loc,
            func,
        ) in structures_spec:
            AnatomyStructure.objects.update_or_create(
                id=aid,
                defaults={
                    "parent_id": parent_id,
                    "system": systems[sys_id],
                    "body_region": region,
                    "structure_group": group,
                    "name": name,
                    "slug": aid.replace("_", "-"),
                    "synonyms": synonyms,
                    "description": desc,
                    "location": loc,
                    "function": func,
                    "review_state": ContentState.PUBLISHED,
                    "version": 1,
                    "clinical_reviewer": REVIEWER_NAME,
                    "review_date": REVIEW_DATE,
                },
            )

        # Negative-test unpublished (draft) and retired structures (Test Plan §4, FR-007, TC-05)
        AnatomyStructure.objects.update_or_create(
            id="draft_accessory_duct",
            defaults={
                "system": systems["digestive"],
                "body_region": "abdomen",
                "structure_group": "hepatobiliary",
                "name": "Draft accessory hepatic duct",
                "slug": "draft-accessory-hepatic-duct",
                "synonyms": ["portal vein draft test"],
                "description": "Unpublished draft entry for negative testing.",
                "review_state": ContentState.DRAFT,
                "version": 1,
            },
        )
        AnatomyStructure.objects.update_or_create(
            id="retired_legacy_vessel",
            defaults={
                "system": systems["cardiovascular"],
                "body_region": "abdomen",
                "structure_group": "portal_venous",
                "name": "Retired legacy portal entry",
                "slug": "retired-legacy-portal-entry",
                "synonyms": ["portal vein"],
                "description": "Retired catalogue record excluded from learner search.",
                "review_state": ContentState.RETIRED,
                "version": 1,
            },
        )

        # Key anatomical relationships (FR-010)
        relations = [
            ("hepatic_portal_vein", "liver", RelationType.SUPPLIES),
            ("proper_hepatic_artery", "liver", RelationType.SUPPLIES),
            ("common_hepatic_artery", "proper_hepatic_artery", RelationType.SUPPLIES),
            ("coeliac_trunk", "common_hepatic_artery", RelationType.SUPPLIES),
            ("cystic_artery", "gallbladder", RelationType.SUPPLIES),
            ("liver", "inferior_vena_cava", RelationType.DRAINS_TO),
            ("diaphragm", "liver", RelationType.SUPERIOR_TO),
            ("liver", "right_kidney", RelationType.ANTERIOR_TO),
            ("liver", "gallbladder", RelationType.SUPERIOR_TO),
            ("vagus_nerve", "liver", RelationType.INNERVATES),
        ]
        for src, dst, rtype in relations:
            StructureRelation.objects.get_or_create(
                source_id=src,
                target_id=dst,
                relation_type=rtype,
            )

    def _seed_model_assets(self, admin: User) -> dict[str, ModelAsset]:
        mapped_ids = [
            "liver",
            "liver_right_lobe",
            "liver_left_lobe",
            "liver_caudate_lobe",
            "gallbladder",
            "common_bile_duct",
            "stomach",
            "pancreas",
            "duodenum",
            "heart",
            "hepatic_portal_vein",
            "proper_hepatic_artery",
            "common_hepatic_artery",
            "cystic_artery",
            "inferior_vena_cava",
            "coeliac_trunk",
            "left_lung",
            "diaphragm",
            "right_kidney",
            "left_kidney",
            "vagus_nerve",
        ]

        full_body = ModelAsset.objects.filter(
            model_id="full_body_ref", model_version="3.2.0"
        ).first()
        if not full_body:
            full_body = register_candidate_asset(
                actor=admin,
                model_id="full_body_ref",
                model_version="3.2.0",
                display_name="PreOp Full-Body Reference Model v3.2",
                anatomical_scope="full_body",
                asset_uri="https://cdn.preopvision.example/models/full_body_ref/3.2.0/full_body.glb",
                source_name="Z-Anatomy",
                source_url="https://github.com/Z-Anatomy/Models-of-human-anatomy",
                source_version_or_commit="v3.2.0-ref",
                creator="Z-Anatomy Contributors",
                acquisition_date=date(2026, 11, 1),
                original_format="blend",
                published_format="glb",
                file_size=48_500_000,
                checksum="sha256:fullbody320refchecksum0000000000000000000000000000000000000001",
                license_identifier="CC-BY-SA-4.0",
                license_url="https://creativecommons.org/licenses/by-sa/4.0/",
                attribution_text="Derived from Z-Anatomy reference dataset under CC BY-SA 4.0.",
                modification_summary="Exported to Draco-compressed GLB preserving semantic node mapping.",
                redistribution_notes="CC BY-SA 4.0 share-alike and attribution preserved.",
                units_and_scale={"unit": "meter", "scale_factor": 1.0},
                coordinate_system={
                    "up": "+Y",
                    "forward": "+Z",
                    "anatomical_orientation": "anterior_facing",
                },
                default_camera={
                    "position": [0.0, 1.0, 2.8],
                    "target": [0.0, 0.9, 0.0],
                    "fov": 45,
                    "near": 0.05,
                    "far": 100.0,
                },
                bounds={"min": [-0.5, 0.0, -0.3], "max": [0.5, 1.8, 0.3]},
            )
            components_list = [
                {
                    "anatomy_id": aid,
                    "scene_node_ids": [f"node_{aid}"],
                    "mesh_ids": [f"mesh_{aid}"],
                    "laterality": (
                        Laterality.RIGHT
                        if "right" in aid or aid == "liver"
                        else (Laterality.LEFT if "left" in aid else Laterality.MIDLINE)
                    ),
                    "capability_flags": {
                        "selectable": True,
                        "highlightable": True,
                        "hideable": True,
                        "isolatable": True,
                        "opacity_adjustable": True,
                        "layer_membership": ["full_body_layer"],
                    },
                }
                for aid in mapped_ids
            ]
            # Text-only structure explicitly marked unsupported in 3D (TC-13)
            components_list.append(
                {
                    "anatomy_id": "ligamentum_teres",
                    "scene_node_ids": [],
                    "mesh_ids": [],
                    "laterality": Laterality.MIDLINE,
                    "capability_flags": {
                        "selectable": False,
                        "highlightable": False,
                        "hideable": False,
                        "isolatable": False,
                        "opacity_adjustable": False,
                    },
                }
            )
            attach_and_validate_manifest(
                asset=full_body,
                actor=admin,
                payload={
                    "components": components_list,
                    "visibility_groups": [
                        {
                            "name": "hepatobiliary_group",
                            "component_ids": [
                                "liver",
                                "liver_right_lobe",
                                "liver_left_lobe",
                                "liver_caudate_lobe",
                                "gallbladder",
                                "common_bile_duct",
                            ],
                        },
                        {
                            "name": "portal_triad_group",
                            "component_ids": [
                                "liver",
                                "hepatic_portal_vein",
                                "proper_hepatic_artery",
                                "common_bile_duct",
                                "cystic_artery",
                            ],
                        },
                        {
                            "name": "cardiopulmonary_group",
                            "component_ids": [
                                "heart",
                                "left_lung",
                                "diaphragm",
                                "inferior_vena_cava",
                                "vagus_nerve",
                            ],
                        },
                        {
                            "name": "abdominal_viscera_group",
                            "component_ids": [
                                "stomach",
                                "pancreas",
                                "duodenum",
                                "common_hepatic_artery",
                                "coeliac_trunk",
                                "right_kidney",
                                "left_kidney",
                            ],
                        },
                    ],
                },
            )
            approve_model_clinical_review(
                asset=full_body,
                actor=admin,
                reviewer_name=REVIEWER_NAME,
                review_date=REVIEW_DATE,
            )
            mark_manual_interaction_tested(asset=full_body, actor=admin)
            publish_model_asset(asset=full_body, actor=admin)

        abdomen = ModelAsset.objects.filter(model_id="abdomen_ref", model_version="3.2.0").first()
        if not abdomen:
            abdomen = register_candidate_asset(
                actor=admin,
                model_id="abdomen_ref",
                model_version="3.2.0",
                display_name="Abdomen Regional Reference Model v3.2",
                anatomical_scope="regional",
                asset_uri="https://cdn.preopvision.example/models/abdomen_ref/3.2.0/abdomen.glb",
                source_name="Z-Anatomy",
                source_url="https://github.com/Z-Anatomy/Models-of-human-anatomy",
                source_version_or_commit="v3.2.0-abdomen",
                creator="Z-Anatomy Contributors",
                acquisition_date=date(2026, 11, 1),
                original_format="blend",
                published_format="glb",
                file_size=24_000_000,
                checksum="sha256:abdomen320refchecksum0000000000000000000000000000000000000002",
                license_identifier="CC-BY-SA-4.0",
                license_url="https://creativecommons.org/licenses/by-sa/4.0/",
                attribution_text="Derived from Z-Anatomy reference dataset under CC BY-SA 4.0.",
                modification_summary="Regional abdominal export.",
                redistribution_notes="CC BY-SA 4.0.",
                units_and_scale={"unit": "meter", "scale_factor": 1.0},
                coordinate_system={
                    "up": "+Y",
                    "forward": "+Z",
                    "anatomical_orientation": "anterior_facing",
                },
                default_camera={
                    "position": [0.0, 0.95, 1.4],
                    "target": [0.0, 0.9, 0.0],
                    "fov": 45,
                    "near": 0.05,
                    "far": 50.0,
                },
                bounds={"min": [-0.35, 0.6, -0.25], "max": [0.35, 1.25, 0.25]},
            )
            abdomen_ids = [
                "liver",
                "liver_right_lobe",
                "liver_left_lobe",
                "liver_caudate_lobe",
                "gallbladder",
                "common_bile_duct",
                "hepatic_portal_vein",
                "proper_hepatic_artery",
                "common_hepatic_artery",
                "cystic_artery",
                "inferior_vena_cava",
                "coeliac_trunk",
                "stomach",
                "pancreas",
                "duodenum",
                "right_kidney",
            ]
            attach_and_validate_manifest(
                asset=abdomen,
                actor=admin,
                payload={
                    "components": [
                        {
                            "anatomy_id": aid,
                            "scene_node_ids": [f"abd_node_{aid}"],
                            "mesh_ids": [f"abd_mesh_{aid}"],
                            "capability_flags": {
                                "selectable": True,
                                "highlightable": True,
                                "hideable": True,
                                "isolatable": True,
                                "opacity_adjustable": True,
                            },
                        }
                        for aid in abdomen_ids
                    ],
                    "visibility_groups": [
                        {
                            "name": "portal_triad_group",
                            "component_ids": [
                                "liver",
                                "hepatic_portal_vein",
                                "proper_hepatic_artery",
                                "common_bile_duct",
                                "cystic_artery",
                            ],
                        },
                        {"name": "abdomen_organs", "component_ids": abdomen_ids},
                    ],
                },
            )
            approve_model_clinical_review(
                asset=abdomen,
                actor=admin,
                reviewer_name=REVIEWER_NAME,
                review_date=REVIEW_DATE,
            )
            mark_manual_interaction_tested(asset=abdomen, actor=admin)
            publish_model_asset(asset=abdomen, actor=admin)

        # Deliberately fused mesh asset for negative tests (Test Plan §4, §7.3 Hard Limitation)
        fused = ModelAsset.objects.filter(model_id="fused_body_ref", model_version="1.0.0").first()
        if not fused:
            fused = register_candidate_asset(
                actor=admin,
                model_id="fused_body_ref",
                model_version="1.0.0",
                display_name="Fused Whole-Body View-Only Reference v1.0",
                anatomical_scope="full_body",
                asset_uri="https://cdn.preopvision.example/models/fused_body_ref/1.0.0/fused.glb",
                source_name="Open Anatomy 3D",
                source_url="https://github.com/MervinR07/open-anatomy-3d",
                source_version_or_commit="v1.0-fused",
                creator="Open Anatomy Contributors",
                acquisition_date=date(2026, 11, 1),
                original_format="glb",
                published_format="glb",
                file_size=12_000_000,
                checksum="sha256:fused100refchecksum000000000000000000000000000000000000000003",
                license_identifier="CC-BY-4.0",
                license_url="https://creativecommons.org/licenses/by/4.0/",
                attribution_text="Open Anatomy 3D (CC BY 4.0).",
                modification_summary="Unsegmented single-mesh whole-body shell for view-only testing.",
                redistribution_notes="CC BY 4.0.",
                units_and_scale={"unit": "meter", "scale_factor": 1.0},
                coordinate_system={
                    "up": "+Y",
                    "forward": "+Z",
                    "anatomical_orientation": "anterior_facing",
                },
                default_camera={
                    "position": [0.0, 1.0, 2.8],
                    "target": [0.0, 0.9, 0.0],
                    "fov": 45,
                    "near": 0.05,
                    "far": 100.0,
                },
                bounds={"min": [-0.5, 0.0, -0.3], "max": [0.5, 1.8, 0.3]},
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

        return {"full_body": full_body, "abdomen": abdomen, "fused": fused}

    def _seed_study_profiles_and_tours(
        self,
        admin: User,
        models_map: dict[str, ModelAsset],
    ) -> dict[str, OrganStudyProfile]:
        full_body = models_map["full_body"]

        portal_preset = ViewPreset.objects.filter(
            name="Portal triad", model_asset=full_body
        ).first()
        if not portal_preset:
            portal_preset = create_view_preset(
                actor=admin,
                name="Portal triad",
                model_asset=full_body,
                camera={"position": [0.18, 0.96, 1.05], "target": [0.05, 0.94, 0.0]},
                visible_ids=[
                    "liver",
                    "hepatic_portal_vein",
                    "proper_hepatic_artery",
                    "common_bile_duct",
                    "cystic_artery",
                ],
                isolated_group="portal_triad_group",
                opacity_by_component={
                    "liver": 40,
                    "hepatic_portal_vein": 100,
                    "proper_hepatic_artery": 100,
                },
            )

        # 1. Full 13-section Liver Study Profile (Test Plan §4, TC-14, TC-15, TC-16)
        liver_profile = OrganStudyProfile.objects.filter(
            structure_id="liver", state=ContentState.PUBLISHED
        ).first()
        if not liver_profile:
            liver = AnatomyStructure.objects.get(id="liver")
            liver_profile = create_study_profile(
                actor=admin,
                structure=liver,
                model_asset=full_body,
                learner_level=LearnerLevel.INTERMEDIATE,
                estimated_study_minutes=60,
                references=DEFAULT_REFERENCES,
            )
            liver_sections: list[tuple[str, str, list[str], ViewPreset | None]] = [
                (
                    StudySectionType.OVERVIEW,
                    "The liver (hepar) is the largest internal organ and gland, weighing approximately 1.5 kg in adults.",
                    ["liver"],
                    None,
                ),
                (
                    StudySectionType.LOCATION_AND_SURFACE_ANATOMY,
                    "Occupies the right upper quadrant (right hypochondrium and epigastrium) beneath ribs 7–11 and the right hemidiaphragm.",
                    ["liver", "diaphragm"],
                    None,
                ),
                (
                    StudySectionType.PARTS_AND_SUBDIVISIONS,
                    "Divided anatomically into right, left, caudate, and quadrate lobes, and functionally into eight Couinaud segments.",
                    [
                        "liver_right_lobe",
                        "liver_left_lobe",
                        "liver_caudate_lobe",
                        "ligamentum_teres",
                    ],
                    None,
                ),
                (
                    StudySectionType.RELATIONS,
                    "Superiorly contacts the diaphragm; posteriorly abuts the IVC and right kidney; inferiorly relates to gallbladder, duodenum, and stomach.",
                    [
                        "diaphragm",
                        "inferior_vena_cava",
                        "right_kidney",
                        "gallbladder",
                        "stomach",
                        "duodenum",
                    ],
                    None,
                ),
                (
                    StudySectionType.ARTERIAL_SUPPLY,
                    "Oxygenated blood arrives via the proper hepatic artery from the common hepatic artery (coeliac trunk), branching into right/left hepatic and cystic arteries.",
                    [
                        "coeliac_trunk",
                        "common_hepatic_artery",
                        "proper_hepatic_artery",
                        "cystic_artery",
                        "ligamentum_teres",
                    ],
                    portal_preset,
                ),
                (
                    StudySectionType.VENOUS_DRAINAGE,
                    "Dual inflow includes the hepatic portal vein (~75% flow); venous outflow drains via right, middle, and left hepatic veins directly into the IVC.",
                    ["hepatic_portal_vein", "inferior_vena_cava"],
                    portal_preset,
                ),
                (
                    StudySectionType.LYMPHATIC_DRAINAGE,
                    "Superficial and deep hepatic lymphatics drain primarily to hepatic nodes at the porta hepatis, coeliac nodes, and posterior mediastinal nodes.",
                    ["liver", "coeliac_trunk"],
                    None,
                ),
                (
                    StudySectionType.INNERVATION,
                    "Autonomic fibres reach the liver via the hepatic plexus containing sympathetic fibres from the coeliac plexus and parasympathetic fibres from the vagus nerve.",
                    ["vagus_nerve", "coeliac_trunk"],
                    None,
                ),
                (
                    StudySectionType.FUNCTION,
                    "Central hub for carbohydrate/lipid/protein metabolism, bile production, plasma protein synthesis, and xenobiotic detoxification.",
                    ["liver", "gallbladder"],
                    None,
                ),
                (
                    StudySectionType.ANATOMICAL_VARIATIONS,
                    "Common arterial variants include a replaced right hepatic artery arising from the superior mesenteric artery (~11–15%) or replaced left hepatic artery from the left gastric artery.",
                    ["proper_hepatic_artery", "common_hepatic_artery"],
                    None,
                ),
                (
                    StudySectionType.SURGICAL_ANATOMY_NOTES,
                    "Educational landmark review: hepatocystic (Calot) triangle bounds the cystic artery; porta hepatis houses the portal triad (duct anterolateral, artery anteromedial, portal vein posterior). Generic reference anatomy only.",
                    [
                        "common_bile_duct",
                        "proper_hepatic_artery",
                        "hepatic_portal_vein",
                        "cystic_artery",
                    ],
                    portal_preset,
                ),
                (
                    StudySectionType.KEY_FACTS_SUMMARY,
                    "Dual blood supply (~75% portal vein, ~25% hepatic artery); eight Couinaud segments; caudate lobe drains directly into IVC.",
                    ["liver", "hepatic_portal_vein", "proper_hepatic_artery"],
                    None,
                ),
                (
                    StudySectionType.REFERENCES,
                    "Standring S. Gray's Anatomy 42nd ed.; Moore KL. Clinically Oriented Anatomy 9th ed. (Accessed 12 Nov 2026).",
                    [],
                    None,
                ),
            ]
            for stype, text, linked, preset in liver_sections:
                upsert_study_section(
                    profile=liver_profile,
                    section_type=stype,
                    body_text=text,
                    linked_structure_ids=linked,
                    view_preset=preset,
                    actor=admin,
                )
            self._publish_profile(liver_profile, admin)

        # 8-step Guided Tour on Liver (Test Plan §4, TC-17)
        if not GuidedTour.objects.filter(
            profile=liver_profile, state=ContentState.PUBLISHED
        ).exists():
            tour = create_guided_tour(
                actor=admin,
                profile=liver_profile,
                title="Hepatobiliary Walkthrough",
                description="Eight-step unscored anatomical orientation from surface landmarks through the portal triad.",
            )
            steps = [
                (
                    1,
                    "Surface orientation",
                    "Locate the liver beneath the right costal margin and diaphragm.",
                    ["liver", "diaphragm"],
                    None,
                ),
                (
                    2,
                    "Anatomical lobes",
                    "Distinguish the right and left lobes separated by the falciform ligament.",
                    ["liver_right_lobe", "liver_left_lobe"],
                    None,
                ),
                (
                    3,
                    "Posterior caudate lobe",
                    "Inspect the caudate lobe (segment I) adjacent to the inferior vena cava.",
                    ["liver_caudate_lobe", "inferior_vena_cava"],
                    None,
                ),
                (
                    4,
                    "Gallbladder fossa",
                    "Locate the gallbladder nestled along the inferior visceral surface.",
                    ["gallbladder", "liver"],
                    None,
                ),
                (
                    5,
                    "Portal triad overview",
                    "Isolate the hepatoduodenal ligament containing portal vein, hepatic artery, and bile duct.",
                    ["hepatic_portal_vein", "proper_hepatic_artery", "common_bile_duct"],
                    portal_preset,
                ),
                (
                    6,
                    "Arterial tree",
                    "Trace the coeliac trunk to the common and proper hepatic arteries and cystic artery.",
                    [
                        "coeliac_trunk",
                        "common_hepatic_artery",
                        "proper_hepatic_artery",
                        "cystic_artery",
                    ],
                    portal_preset,
                ),
                (
                    7,
                    "Posterior & inferior relations",
                    "Review neighboring stomach, duodenum, pancreas, and right kidney.",
                    ["stomach", "duodenum", "pancreas", "right_kidney"],
                    None,
                ),
                (
                    8,
                    "Autonomic innervation",
                    "Review vagal parasympathetic contributions reaching the porta hepatis.",
                    ["vagus_nerve", "liver"],
                    None,
                ),
            ]
            for order, title, text, targets, preset in steps:
                add_tour_step(
                    tour=tour,
                    order=order,
                    title=title,
                    text=text,
                    target_ids=targets,
                    view_preset=preset,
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

        # 2. Additional launch system profiles (AC-07), including Right Kidney with empty sections (TC-07)
        heart_profile = self._ensure_simple_profile(
            admin=admin,
            structure_id="heart",
            model_asset=full_body,
            populate_all=True,
            overview="Four-chambered muscular pump in the middle mediastinum.",
        )
        kidney_profile = self._ensure_simple_profile(
            admin=admin,
            structure_id="right_kidney",
            model_asset=full_body,
            populate_all=False,  # Deliberately leaves sections empty for FR-012 / TC-07 testing!
            overview="Retroperitoneal bean-shaped organ situated inferior to the right lobe of the liver.",
        )
        lung_profile = self._ensure_simple_profile(
            admin=admin,
            structure_id="left_lung",
            model_asset=full_body,
            populate_all=True,
            overview="Two-lobed respiratory organ in the left hemithorax.",
        )
        vagus_profile = self._ensure_simple_profile(
            admin=admin,
            structure_id="vagus_nerve",
            model_asset=full_body,
            populate_all=True,
            overview="Cranial nerve X providing parasympathetic innervation to thoracic and abdominal organs.",
        )

        return {
            "liver": liver_profile,
            "heart": heart_profile,
            "right_kidney": kidney_profile,
            "left_lung": lung_profile,
            "vagus_nerve": vagus_profile,
        }

    def _ensure_simple_profile(
        self,
        *,
        admin: User,
        structure_id: str,
        model_asset: ModelAsset,
        populate_all: bool,
        overview: str,
    ) -> OrganStudyProfile:
        existing = OrganStudyProfile.objects.filter(
            structure_id=structure_id, state=ContentState.PUBLISHED
        ).first()
        if existing:
            return existing
        structure = AnatomyStructure.objects.get(id=structure_id)
        profile = create_study_profile(
            actor=admin,
            structure=structure,
            model_asset=model_asset,
            learner_level=LearnerLevel.INTERMEDIATE,
            estimated_study_minutes=40,
            references=DEFAULT_REFERENCES,
        )
        upsert_study_section(
            profile=profile,
            section_type=StudySectionType.OVERVIEW,
            body_text=overview,
            linked_structure_ids=[structure_id],
            actor=admin,
        )
        if populate_all:
            for sec in profile.sections.exclude(section_type=StudySectionType.OVERVIEW):
                upsert_study_section(
                    profile=profile,
                    section_type=sec.section_type,
                    body_text=f"Clinically reviewed educational summary for {structure.name} — {sec.get_section_type_display()}.",
                    linked_structure_ids=[structure_id],
                    actor=admin,
                )
        self._publish_profile(profile, admin)
        return profile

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

    def _seed_learner_activity(
        self,
        users: dict[str, User],
        profiles_map: dict[str, OrganStudyProfile],
    ) -> None:
        learner = users["learner_progress"]
        educator = users["educator"]
        liver_profile = profiles_map["liver"]
        heart_profile = profiles_map["heart"]
        kidney_profile = profiles_map["right_kidney"]

        # 8 / 13 sections reviewed on Liver -> 62% (TC-18 & Dashboard UI)
        liver_eight = [str(s.id) for s in liver_profile.sections.order_by("order")[:8]]
        upsert_study_progress(
            user=learner,
            profile_id=str(liver_profile.id),
            reviewed_section_ids=liver_eight,
            profile_version=liver_profile.version,
        )
        # 13 / 13 on Heart -> 100%
        heart_all = [str(s.id) for s in heart_profile.sections.order_by("order")]
        upsert_study_progress(
            user=learner,
            profile_id=str(heart_profile.id),
            reviewed_section_ids=heart_all,
            profile_version=heart_profile.version,
        )

        create_bookmark(user=learner, structure_id="liver")
        create_bookmark(user=learner, structure_id="hepatic_portal_vein")

        if not learner.study_notes.filter(structure_id="liver").exists():
            create_study_note(
                user=learner,
                structure_id="liver",
                note_text="Review bare area relations and hepatocystic triangle landmarks before anatomy lab.",
            )

        if not EducatorRecommendation.objects.filter(
            educator=educator, learner=learner, study_profile=kidney_profile
        ).exists():
            create_educator_recommendation(
                educator=educator,
                learner=learner,
                study_profile=kidney_profile,
                note="Review right kidney posterior abdominal wall relations before seminar.",
            )
