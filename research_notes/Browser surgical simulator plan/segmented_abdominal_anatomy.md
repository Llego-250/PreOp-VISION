# Segmented abdominal anatomy for a browser open-appendectomy simulator: sources, mesh quality, realism workflow

Research date: 16 Dec 2026. Web sources were read on that date.

**How the local measurements were made.** The files were the copies already in `asset-intake/`, plus the Human Reference Atlas GLBs downloaded from `cdn.humanatlas.io`.
- **Edge checks.** Vertices were welded first. Then each edge was counted by how many triangles use it:
  - *Boundary edge:* used once. This means a hole or open rim, so the mesh is not watertight.
  - *Non-manifold edge:* used more than twice.
  - *Components:* the number of disconnected pieces.
- **Tools.** OBJ files were measured with a numpy script. Z-Anatomy was measured with headless Blender 5.3 bmesh, with auto-run scripts disabled. GLB files were measured with `@gltf-transform/core` plus the meshopt decoder.
- **Citations.** These measurements are cited as "local measurement" with the file path. The scripts were throwaway and are not kept.

---

## Q1. Which free sources provide each structure as a separate mesh (coverage and licence)?

### Takeaway
No single free source covers the whole open-appendectomy field.
- **BodyParts3D 4.0 (CC BY 4.0)** is the only source with appendix, mesoappendix, appendicular artery, ileocolic artery, cecum/ileocecal junction and terminal ileum all as separate meshes in one co-registered body.
- **Human Reference Atlas (HRA, CC BY 4.0)** has a better-made cecum, ileocecal valve and terminal ileum, plus an ileocolic artery. It has no mesoappendix and no appendicular artery.
- **Z-Anatomy (CC BY-SA 4.0, share-alike)** is the only free source with external oblique, internal oblique, transversus abdominis and transversalis fascia as separate meshes.
- **No source has** Camper's fat, Scarpa's fascia, extraperitoneal fat or parietal peritoneum. These have to be modelled by hand.

### Cited Findings

**Per-structure coverage matrix.** Counts are triangles. "bnd" is the number of boundary (open) edges, and 0 means closed. Sources for every cell are given in the bullets below the table.

| Structure | BodyParts3D 4.0 (CC BY 4.0) | Z-Anatomy (CC BY-SA 4.0) | HRA ref. organs, male (CC BY 4.0) | Open Anatomy 3D male (CC BY 4.0) | TotalSegmentator (CT masks) |
|---|---|---|---|---|---|
| Vermiform appendix | FJ2565, 442 tris, bnd 66 | "Vermiform appendix", 442 tris, closed | `VH_M_vermiform_appendix`, 192 tris, bnd 8 | `appendix`, 400 tris, closed | none |
| Mesoappendix | FJ3397, 1,388 tris, 6 pieces (sheet) | "Meso-appendix", 190 tris (sheet + Solidify modifier) | none | none | none |
| Appendicular artery | FJ3410, 868 tris, 39 pieces, bnd 552 | not found | not found | none | none |
| Ileocolic artery (+ branches) | FJ3439, 244 tris; branches FJ3414, FJ2025, FJ2034, FJ3406, FJ3553; ileocolic vein FJ3415/FJ3440 | not found | `VH_M_ileocolic_artery`, 2,205 tris, bnd 63; `VH_M_ileocolic_vein` | none | none |
| Cecum | FJ2599 is the one element for both "cecum" (PART-OF tree) and "ileocecal junction" (IS-A tree): 288 tris, bnd 26 | not found (only "Ascending colon", 539 tris) | `VH_M_caecum`, 3,331 tris, bnd 59; `VH_M_ileocecal_valve`, 4,096 tris, closed | merged into `colon` (2,028 tris) | merged into `colon` |
| Terminal ileum | "distal part of ileum" = FJ2587–FJ2598 (11 elements, about 230 tris each); FJ2598 lies next to the cecum | not found | `VH_M_ileum_terminal`, 1,861 tris, bnd 33 | merged into `small_intestine` | merged into `small_bowel` |
| Skin | FJ2810, 203,382 tris, 100 pieces (whole body) | not found | separate "skin" reference organ (not inspected) | `skin`, 40,676 tris, closed | `skin` (task `body`, open licence) |
| Subcutaneous fat (Camper) | none | none | separate "adipose" reference organ (not inspected) | none | `subcutaneous_fat` (task `tissue_types`, needs a licence; free for non-commercial use) |
| Scarpa's fascia | none | none (closest is "Investing abdominal fascia", open sheet, 5,618 faces) | none | none | none |
| External oblique / aponeurosis | right side only (FJ1452): 111,826 tris, 1,047 pieces, bnd 16,128 | "External abdominal oblique muscle.l/.r", 29,622 tris, closed | none | merged into one `abdominal_muscles` mesh | `external_oblique_left/right` (T4–L4 only) |
| Internal oblique | none | 28,869 tris, bnd 5 | none | merged | `internal_oblique_left/right` |
| Transversus abdominis | none | 34,328 tris, closed | none | merged | none |
| Transversalis fascia | none | "Transversalis fascia", 2,175 faces (open sheet) | none | none | none |
| Parietal peritoneum | none (BP3D's peritoneum concepts only map to mesenteries FJ3396–FJ3398) | not found | none | none | none |

- **BodyParts3D ID mapping.**
  - FJ2565 = appendix, FJ3397 = mesoappendix, FJ3410 = appendicular artery, FJ3439 = ileocolic artery, FJ3415/FJ3440 = ileocolic vein, FJ2587–FJ2598 = distal part of ileum, FJ1452 = right external oblique (FJ1452M = left), FJ2810 = skin.
  - FJ2599 is listed as "ileocecal junction" in the IS-A tree and as "cecum" in the PART-OF tree.
  - FJ2574–FJ2576 (named in the brief as "ileum") are "zone of ileum", not the terminal ileum.
  - BodyParts3D has no internal oblique, transversus abdominis, rectus abdominis or transversalis fascia element.
  - Sources: [local: isa_element_parts.txt / partof_element_parts.txt](file:///home/Llego/Documents/course/ST/Final/PreOp-VISION/asset-intake/bodyparts3d/) and [local OBJ archive](file:///home/Llego/Documents/course/ST/Final/PreOp-VISION/asset-intake/bodyparts3d/isa_BP3D_4.0_obj_99.zip).
- **BodyParts3D package size.** The IS-A archive has 2,234 OBJ files and the PART-OF archive has 1,258 — [local: isa/partof_BP3D_4.0_obj_99.zip](file:///home/Llego/Documents/course/ST/Final/PreOp-VISION/asset-intake/bodyparts3d/)
- **BodyParts3D licence.** The licence is CC BY 4.0. The required credit is "BodyParts3D, © The Database Center for Life Science licensed under CC Attribution 4.0 International". The page was last updated 2025/02/27 — [DBCLS licence page](https://dbarchive.biosciencedbc.jp/en/bodyparts3d/lic.html).
  - The 2013 OBJ headers still say "Creative Commons Attribution-Share Alike 2.1 Japan" — [local: FJ2565.obj header](file:///home/Llego/Documents/course/ST/Final/PreOp-VISION/asset-intake/bodyparts3d/isa_BP3D_4.0_obj_99.zip)
- **Z-Anatomy coverage.**
  - The main template holds 4,569 mesh objects.
  - Present: "Vermiform appendix", "Meso-appendix", "Ascending colon", "Transverse colon", "Mesocolon", "Greater omentum", "External/Internal abdominal oblique muscle", "Transversus abdominis muscle", "Rectus abdominis muscle", "Transversalis fascia", "Investing abdominal fascia", "Linea alba" and "Inguinal ligament".
  - A name search found no caecum/cecum, ileum, peritoneum, skin, appendicular artery or ileocolic artery object.
  - Source: [local: Z-Anatomy.zip → Startup.blend](file:///home/Llego/Documents/course/ST/Final/PreOp-VISION/asset-intake/z-anatomy/Z-Anatomy.zip)
- **Z-Anatomy licence.** "All the code and content shared by 'Z-Anatomy' is under Creative Commons Attribution-ShareAlike 4.0 International License … You must distribute any derivative work … under the same license." — [local: z-anatomy/License.txt](file:///home/Llego/Documents/course/ST/Final/PreOp-VISION/asset-intake/z-anatomy/License.txt)
  - Its attribution block credits "BodyParts3D - The Database Center for Life Science - CC-BY-SA 2.1 Japan" and "Z-Anatomy - The libre 3D atlas of anatomy - CC-BY-SA 4.0".
  - It also lists adapted third-party models with NC terms: "Kidney … CC-BY-NC 4.0" and "Anatomy of the Inner Ear … CC-BY-NC-SA 4.0". Neither is in the abdominal wall — [same file](file:///home/Llego/Documents/course/ST/Final/PreOp-VISION/asset-intake/z-anatomy/License.txt).
- **Z-Anatomy origin.** It is derived from BodyParts3D, by Gauthier Kervyn (3D/anatomy) and Marcin Zielinski (Python). The source repo is github.com/Z-Anatomy/Models-of-human-anatomy, and Z-Anatomy.zip has been unchanged since 2024-06-07 — [local: z-anatomy/PROVENANCE.md](file:///home/Llego/Documents/course/ST/Final/PreOp-VISION/asset-intake/z-anatomy/PROVENANCE.md)
- **HRA large intestine.**
  - The male large intestine (v1.3, created 2024-06-15) has 10 separate meshes, including `VH_M_caecum`, `VH_M_vermiform_appendix`, `VH_M_ileocecal_valve` and `VH_M_ascending_colon`.
  - The small intestine (v1.2) includes `VH_M_ileum_terminal`.
  - There are no textures and one material per file: `colon_mat` and `sm_intestine`.
  - Files: [large-intestine-male v1.3 GLB](https://cdn.humanatlas.io/digital-objects/ref-organ/large-intestine-male/v1.3/assets/3d-sbu-m-large-intestine.glb), [small-intestine-male v1.2 GLB](https://cdn.humanatlas.io/digital-objects/ref-organ/small-intestine-male/v1.2/assets/3d-vh-m-small-intestine.glb). The file list came from the [HRA reference-organ API](https://apps.humanatlas.io/api/v1/reference-organs).
  - The HRA portal says the large intestine has 11 structures for each sex — [HRA 3D Reference Library](https://humanatlas.io/3d-reference-library).
  - The Uberon appendix term lists `3d-sbu-f-large-intestine.glb` and `3d-sbu-m-large-intestine.glb` as depicting it — [EBI OLS UBERON:0001154](https://ebi.ac.uk/ols4/ontologies/uberon/classes/http:/purl.obolibrary.org/obo/UBERON_0001154)
- **HRA vessels.** The HRA male blood vasculature (v1.3, 18 MB, 416,538 tris in total) includes `VH_M_ileocolic_artery`, `VH_M_ileocolic_vein`, the right, middle and left colic arteries and the superior mesenteric artery. It has no appendicular artery — [blood-vasculature-male v1.3 GLB](https://cdn.humanatlas.io/digital-objects/ref-organ/blood-vasculature-male/v1.3/assets/3d-vh-m-blood-vasculature.glb)
- **Other HRA reference organs.** The list includes "skin", "adipose" and "omentum" reference organs. They were not inspected — [HRA reference-organ API](https://apps.humanatlas.io/api/v1/reference-organs)
- **HRA licence.** "All HRA 3D reference objects are released under Attribution 4.0 International (CC BY 4.0)." Each release has its own citation — [humanatlas.io](https://humanatlas.io/3d-reference-library); [HuBMAP CCF Portal](https://hubmapconsortium.github.io/ccf/pages/ccf-3d-reference-library.html); [HuBMAP FAQ](https://docs.hubmapconsortium.org/faq)
- **HRA provenance.** The male large intestine model was "provided by Arie Kaufman, Stony Brook University, modified to fit into the VH male body". The organs are "developed by a specialist in 3D medical illustration and approved by organ experts" — [bioRxiv 2021 HRA paper](https://www.biorxiv.org/content/10.1101/2021.05.31.446440v1.full)
- **Open Anatomy 3D.** The male model has 128 meshes. Each region is a single mesh: `appendix`, `colon`, `small_intestine`, `abdominal_muscles` (all abdominal muscles merged) and `skin`. There are no vessels or mesoappendix in this region — [local: anatomy-male.glb](file:///home/Llego/Documents/course/ST/Final/PreOp-VISION/asset-intake/open-anatomy-3d/anatomy-male.glb)
  - The credit line is "Anatomy: BodyParts3D © The Database Center for Life Science (CC BY 4.0); female organs: Human Reference Atlas … (CC BY 4.0); female body: MakeHuman (CC0). Modified by open-anatomy-3d …, CC BY 4.0." — [local: ATTRIBUTION.md](file:///home/Llego/Documents/course/ST/Final/PreOp-VISION/asset-intake/open-anatomy-3d/ATTRIBUTION.md)
- **TotalSegmentator classes.**
  - It has no appendix, cecum, ileum or peritoneum class.
  - `colon` and `small_bowel` are in the open `total` task.
  - `abdominal_muscles` (open) has rectus_abdominis, external_oblique and internal_oblique, "only segments within T4-L4". There is no transversus abdominis.
  - `skin` is in the open `body` task.
  - `subcutaneous_fat` is in `tissue_types`, which needs a licence: "free licenses available for non-commercial usage".
  - Outputs are masks. `--preview` makes a PNG render, and there is no mesh export.
  - Source: [TotalSegmentator README](https://raw.githubusercontent.com/wasserth/TotalSegmentator/master/README.md)
- **TotalSegmentator licences.** The PyPI package is Apache-2.0 and covers 117 CT classes — [PyPI](https://pypi.org/project/TotalSegmentator/). The restricted v2 subtasks are named on the [3D Slicer forum](https://discourse.slicer.org/t/totalsegmentator-v2/32470). The CT dataset is reported as CC BY 4.0 by a secondary dataset record — [salnus dataset record](https://www.salnus.com/datasets/totalsegmentator). This was not checked on Zenodo.
- **AbdomenAtlas.**
  - AbdomenAtlas 1.1 has 25 classes, including `colon` and `intestine`, under **CC BY-NC-SA 4.0** — [AbdomenAtlas GitHub](https://github.com/MrGiovanni/AbdomenAtlas)
  - Its colon label "should include the entire wall and lumen of the cecum, appendix, ascending colon…", so the appendix is not a separate label — [AbdomenAtlas paper](https://arxiv.org/html/2407.16697)
  - AbdomenAtlas 3.0 Mini is also cc-by-nc-sa-4.0 — [Hugging Face](https://huggingface.co/datasets/AbdomenAtlas/AbdomenAtlas3.0Mini)
- **Sketchfab (via the public API, downloadable models).**
  - "Appendix" by jkane326: CC Attribution, 24,400 tris, 4 textures, 1 material, published 2019, no description — [Sketchfab](https://sketchfab.com/3d-models/appendix-94bba75bfd444c30ad6fac9d42887b6b)
  - "APENDICE, en 3d": CC Attribution, 15,352 tris, 0 textures — [Sketchfab](https://sketchfab.com/3d-models/apendice-en-3d-5ec286da84db4364b75d9f8e5dc9c238)
  - "Appendix" by sunnyboy2002 ("Cecum and terminal ileunm with appendix"): **not downloadable, no licence** — [Sketchfab](https://sketchfab.com/3d-models/appendix-8aa01460597a4a70bbbe259c5c478ac7)
  - "…acute_appendicitis_": CC Attribution, exactly 50,000 tris, 3 textures, 2024 — [Sketchfab](https://sketchfab.com/3d-models/79b2e034e1e44490a969907815a6f53b)
  - The Groningen gastrointestinal tract labels the caecum and appendix but is **CC BY-NC-SA** (NC + SA) — [AnatomyTOOL](https://anatomytool.org/content/groningen-3d-model-gastrointestinal-tract)
- **NIH 3D.** Models are under a Creative Commons licence or public domain, set per model — [re3data](https://www.re3data.org/repository/r3d100013737), [UW BCRF note](https://bcrf.biochem.wisc.edu/2024/11/21/free-nih-bioart-2d-and-nih-3d/). The HRA collection is mirrored there (e.g. 3DPX-021005, Large Intestine, Male) — [NIH 3D HRA collection](https://3d.nih.gov/collections/hra)
- **Visible Human Project.** "As of 2019, a license is no longer required". The NLM licence was replaced by Terms and Conditions that require acknowledgement of NLM. Data are images (CT/MRI/cryosection), not meshes — [NLM Getting the Data](https://www.nlm.nih.gov/research/visible/getting_data.html); [NLM VHP](https://nlm.nih.gov/research/visible/visible_human.html)

### Inferences
- **Best co-registered set.** BodyParts3D is the only free source where the appendix, mesoappendix, appendicular artery, ileocolic artery, cecum and terminal ileum come from one body in one coordinate frame. The bounding boxes overlap where expected: appendix x −88…−19 mm, mesoappendix −83…−20 mm, cecum/ICJ −80…−51 mm, artery −56…−23 mm. This makes BP3D the natural "spine" for the deep structures.
- **Z-Anatomy's appendix is BodyParts3D-derived.** It has the same 442-triangle count and the same 70×39×18 mm extents as FJ2565, but closed. Its Meso-appendix (190 tris) is a redrawn, simplified sheet.
- **Open Anatomy's appendix is also BP3D-derived** (400 tris, closed). Open Anatomy adds no new segmentation for this region.
- **HRA as a cecum/ileum upgrade.** The HRA meshes are cleaner and denser for the cecum and terminal ileum, and they separate the ileocecal valve. But they come from a different body (Visible Human male) and each organ is its own file. Mixing them with BP3D needs manual alignment (see Gaps).
- **CT-segmentation sources are not usable here.** TotalSegmentator, AbdomenAtlas and VHP give organ-level or colon-level labels with no appendix, mesoappendix or appendicular artery. Their output is voxel masks: they would need marching cubes plus smoothing, and the abdominal-wall masks are partly restricted (subcutaneous fat) or incomplete (no transversus).
- **Sketchfab is not a good fit.** Its CC-BY appendix models are single-object artistic models with unknown anatomical provenance. The "acute appendicitis" model's hash-like name and exact 50,000-triangle count suggest an AI-generated, auto-decimated export (unverified). Use them at most as visual references.
- **Licence flags.** NC: AbdomenAtlas, Groningen GI model, TotalSegmentator `tissue_types` (free licence for non-commercial use only). SA: Z-Anatomy, AbdomenAtlas, Groningen. No ND licence was found among the candidates.

### Gaps
- **Anatomography.** I found no current source describing it. It is understood to be the DBCLS web viewer for BodyParts3D, so it would give the same meshes, but this was not verified.
- **HRA "skin", "adipose" and "omentum" reference organs** were not downloaded or inspected. The adipose model might give a subcutaneous fat shell; this is unknown.
- **Possible missed Z-Anatomy objects.** The Z-Anatomy name search may miss oddly named objects, such as a caecum or peritoneum under another name. An outliner check in Blender would settle it.
- **Sketchfab models** were not downloaded. It is unknown whether they hold separate cecum/ileum/mesoappendix objects or how accurate they are.
- **TotalSegmentator dataset licence** (CC BY 4.0) is from a secondary source only.

---

## Q2. Mesh quality per source: stair-stepping, polycount, watertightness, accuracy, textures

### Takeaway
- **BodyParts3D:** the deep meshes are anatomically placed but very coarse (240–870 triangles; mean edge 1.8–5.8 mm) and **open**, with boundary edges. The appendicular artery is 39 loose pieces. None can be used for CSG as-is.
- **HRA:** the cecum and ileum are 5–10× denser but still have open rims, and the HRA appendix is the coarsest of all (192 tris).
- **Z-Anatomy:** the oblique and transversus muscles are dense (about 29–34k tris) and closed.
- **Textures:** no source has textures or real UVs.
- **Fix:** a voxel remesh in Blender turned every BP3D structure into a closed, single-piece, manifold mesh in under 0.5 s each (see Q4).

### Cited Findings
- **BodyParts3D, measured from the OBJ files** (mm):

  | FJ | Structure | Verts | Tris | Boundary edges | Non-manifold | Pieces | Bbox (mm) | Mean edge (mm) |
  |---|---|---|---|---|---|---|---|---|
  | FJ2565 | Appendix | 244 | 442 | 66 | 0 | 1 | 70×39×18 | 3.78 |
  | FJ3397 | Mesoappendix | 812 | 1,388 | 274 | 0 | 6 | 63×40×45 | 2.23 |
  | FJ3410 | Appendicular artery | 733 | 868 | 552 | 0 | 39 | 32×36×67 | 1.78 |
  | FJ3439 | Ileocolic artery | 136 | 244 | 24 | 0 | 2 | 26×15×29 | 3.55 |
  | FJ3414 | Ascending br. of inf. br. of ileocolic a. | 262 | 358 | 184 | 0 | 1 | 46×19×34 | 2.91 |
  | FJ3415 | Ileocolic vein | 275 | 444 | 120 | 0 | 1 | 46×19×34 | 2.70 |
  | FJ2599 | Ileocecal junction / cecum | 156 | 288 | 26 | 0 | 1 | 28×34×53 | 5.43 |
  | FJ2598 | Distal ileum (segment next to cecum) | 129 | 246 | 10 | 0 | 1 | 22×23×42 | 5.08 |
  | FJ2566 | Ascending colon | 1,812 | 3,310 | 370 | 0 | 4 | 63×55×186 | 4.48 |
  | FJ1452 | Right external oblique | 63,907 | 111,826 | 16,128 | 0 | 1,047 | 137×182×418 | 2.11 |
  | FJ2810 | Skin (whole body) | 102,467 | 203,382 | 1,512 | 0 | 100 | 667×292×1719 | 6.25 |

  Source: [local: isa_BP3D_4.0_obj_99.zip](file:///home/Llego/Documents/course/ST/Final/PreOp-VISION/asset-intake/bodyparts3d/isa_BP3D_4.0_obj_99.zip)
- **Z-Anatomy, measured in Blender** (metres, so it is already scaled; no modifiers unless stated):
  - "Vermiform appendix": 223 v / 442 f, closed, 1 piece, 0.070×0.039×0.018 m, material "Intestine", no UVs.
  - "Meso-appendix": 118 v / 190 f, 44 boundary edges, carries a Solidify modifier.
  - "External abdominal oblique muscle.l": 14,811 v / 29,622 f, closed, materials "Internal rotator" and "Tendon", no UVs.
  - "Internal abdominal oblique muscle.l": 28,869 f, 5 boundary edges.
  - "Transversus abdominis muscle.l": 34,328 f, closed.
  - "Rectus abdominis muscle.l": 20,604 f, closed.
  - "Transversalis fascia": 2,175 faces, 253 boundary edges (open sheet).
  - "Investing abdominal fascia.l": 5,618 faces, 390 boundary edges, 1 non-manifold edge.
  - "Ascending colon": 539 tris. "Transverse colon": 258 faces with Subdivision + Solidify modifiers.
  - Source: [local: Z-Anatomy.zip → Startup.blend](file:///home/Llego/Documents/course/ST/Final/PreOp-VISION/asset-intake/z-anatomy/Z-Anatomy.zip)
- **HRA, measured.**
  - `VH_M_caecum`: 1,694 v / 3,331 tris, 59 boundary edges.
  - `VH_M_vermiform_appendix`: 101 v / 192 tris, 8 boundary edges.
  - `VH_M_ileocecal_valve`: 4,096 tris, closed, the only mesh with UV and tangent data.
  - `VH_M_ileum_terminal`: 1,861 tris, 33 boundary edges.
  - `VH_M_ileocolic_artery`: 2,205 tris, 63 boundary edges.
  - The exporter is "babylon.js glTF exporter for Autodesk MAYA 2023.2". No textures. Units are metres (transverse colon extent 0.22 m).
  - Sources: [large-intestine GLB](https://cdn.humanatlas.io/digital-objects/ref-organ/large-intestine-male/v1.3/assets/3d-sbu-m-large-intestine.glb), [small-intestine GLB](https://cdn.humanatlas.io/digital-objects/ref-organ/small-intestine-male/v1.2/assets/3d-vh-m-small-intestine.glb), [blood-vasculature GLB](https://cdn.humanatlas.io/digital-objects/ref-organ/blood-vasculature-male/v1.3/assets/3d-vh-m-blood-vasculature.glb)
- **Open Anatomy 3D, measured.**
  - `appendix`: 400 tris, closed. `colon`: 2,028 tris, closed. `small_intestine`: 2,248 tris, closed.
  - `abdominal_muscles`: 22,564 tris, 36 non-manifold edges. `skin`: 40,676 tris, 1 non-manifold edge.
  - No UVs. Uses EXT_meshopt_compression and KHR_mesh_quantization.
  - Source: [local: anatomy-male.glb](file:///home/Llego/Documents/course/ST/Final/PreOp-VISION/asset-intake/open-anatomy-3d/anatomy-male.glb)
- **Sketchfab models.** The jkane326 appendix has 24,400 tris and 4 textures. APENDICE has 15,352 tris and no textures — [Sketchfab API / pages above](https://sketchfab.com/3d-models/appendix-94bba75bfd444c30ad6fac9d42887b6b)
- **CSG needs closed meshes.** three-bvh-csg: "All brush geometry must be two-manifold - or water tight with no triangle interpenetration". It also warns that "resulting geometry may not be correctly completely two-manifold" — [three-bvh-csg](https://github.com/gkjohnson/three-bvh-csg)

### Inferences
- **No stair-stepping in the atlas meshes.** BP3D, Z-Anatomy and HRA are polygonal atlas meshes, so the voxel stair-stepping question applies only to CT-derived masks (TotalSegmentator/AbdomenAtlas/VHP). Their problem is the opposite: **facets**. A 3.8 mm mean edge on a 70 mm appendix will look faceted at surgical close-up unless remeshed and smoothed or subdivided.
- **None of the deep BP3D structures can go into CSG unchanged.** Open rims (appendix base, cecum ends, ileum ends) and the fragmented artery (39 pieces) break the two-manifold requirement. The BP3D external oblique (1,047 pieces, 16k open edges) is unusable as a cuttable layer.
- **The ileocolic vein looks copied from the artery.** FJ3415 has exactly the same bounding box as FJ3414 (46×19×34 mm), which suggests the vein path was copied from the artery branch. Check visually before showing both.
- **Z-Anatomy muscles are close to CSG-ready but need cutting down.** They are already closed (the internal oblique needs 5 holes filled). They need cropping to the incision region and decimating: 30k tris for a whole muscle is more than an incision patch needs.
- **Materials are not realistic in any source.** HRA and BP3D have a single flat material. Z-Anatomy's materials are colour-coded by function, not realistic. Realism has to come from your own UVs/textures or procedural shaders.

### Gaps
- **Anatomical accuracy** of each mesh against surgical anatomy (e.g. mesoappendix shape, appendix position variant) was not checked by a clinician. The only accuracy statements found are the HRA "approved by organ experts" and BP3D's README description of an "adult human male" whole-body model.
- **Self-intersection** was not tested. Only boundary edges and non-manifold edges were counted.

---

## Q3. Abdominal wall layers: if no source has them, how are layered walls modelled, and what is a realistic approach?

### Takeaway
- **The layer order is well documented:** skin → Camper's fatty layer → Scarpa's membranous layer → external oblique (aponeurosis at McBurney's point) → internal oblique → transversus abdominis → transversalis fascia → extraperitoneal fat → parietal peritoneum.
- **No free 3D source has all of them.** Z-Anatomy covers EO/IO/TA and transversalis fascia only.
- **Physical trainers use stacked flat layers.** For a browser simulator the realistic approach is a local "incision block": a set of stacked, closed slab meshes (one per layer), shaped to the skin curvature around McBurney's point.
  - Thicknesses come from ultrasound data, and each slab gets fibre-direction textures.
  - Optionally, use Z-Anatomy muscle geometry as the shape reference. This makes the result CC BY-SA.

### Cited Findings
- **Layer list.** "From superficial to deep" the anterolateral wall has 9 layers: skin, Camper fascia, Scarpa fascia, external oblique, internal oblique, transversus abdominis, transversalis fascia, extraperitoneal fat, parietal peritoneum — [StatPearls: Abdominal Wall (NBK551649)](https://www.ncbi.nlm.nih.gov/books/NBK551649/)
- **Superficial fascia.** It is a single layer above the umbilicus and splits below it into Camper's (fatty) and Scarpa's (membranous). Vessels and nerves run between them — [StatPearls: Abdominal Wall](https://www.ncbi.nlm.nih.gov/books/NBK551649/)
- **Scarpa's fascia.** It lies "deep to the Camper fascia and superficial to the external oblique", is "most prominent in the lower abdomen" and is less developed in the midline — [StatPearls: Scarpa Fascia (NBK553137)](https://www.ncbi.nlm.nih.gov/sites/books/NBK553137/)
- **McBurney / gridiron steps.**
  - The incision is one-third of the way from the ASIS to the umbilicus.
  - "Expose the external aponeurosis in a superolateral to inferomedial fashion along its fibers".
  - "divide the internal oblique perpendicular to the direction of the fibers to expose the transverse abdominal muscle, which is divided in a similar fashion to expose the peritoneum. Grasp the peritoneum with forceps … incise it with a scalpel."
  - Source: [StatPearls: Appendectomy (NBK580514)](https://www.ncbi.nlm.nih.gov/books/NBK580514/)
  - The gridiron dissection goes through "external oblique, internal oblique, transversus abdominus, transversalis fascia, and peritoneum" — [StatPearls: Surgical Access Incisions (NBK541018)](https://www.ncbi.nlm.nih.gov/books/NBK541018/)
- **Physical trainers stack layers.**
  - Applied Medical's "first entry" wall is stacked: skin → fat (polyurethane foam) → anterior rectus sheath → rectus layers → posterior rectus sheath → transversalis fascia → peritoneum — [EP3025322A1](https://patents.google.com/patent/EP3025322A1/en)
  - Laparoscopic trainer patents describe earlier walls as "layers of different types of flat foam and/or silicone sheets" — [US 11030922](https://image-ppubs.uspto.gov/dirsearch-public/print/downloadPdf/11030922)
  - A commercial open-appendicectomy trainer advertises "anatomically correct abdominal wall layers", a mesoappendix, and a blood-filled appendicular artery — [SiMPEDIA Open Appendicectomy](https://simpediamed.co.uk/products/gi/openapp/)
- **No VR example found.** No virtual or VR open-appendectomy simulator was found that documents separate digital wall layers. One VR open-surgery project chose appendectomy with haptics and soft-tissue physics but gives no layer detail — [ResearchGate: Medical Training Simulation in VR](https://www.researchgate.net/publication/351176676_Medical_Training_Simulation_in_Virtual_Reality)
- **Muscle thickness at rest (ultrasound).**
  - About TrA 3.3, IO 8.5 and EO 7.7 mm in one cohort — [PMC8194289](https://pmc.ncbi.nlm.nih.gov/articles/PMC8194289/)
  - Healthy liver donors: EO 4.5±1.8, IO 6±2.4, TrA 3.2±1 mm. The column labelling in that table is ambiguous — [PMC12276042](https://pmc.ncbi.nlm.nih.gov/articles/PMC12276042/)
  - Ordering TrA < EO < IO < rectus in 156 healthy adults — [PubMed 27553830](https://pubmed.ncbi.nlm.nih.gov/27553830/)
- **Z-Anatomy covers part of the wall.** It has closed external oblique (29.6k tris), internal oblique (28.9k), transversus (34.3k) and rectus meshes, plus open-sheet transversalis fascia and investing fascia — [local: Startup.blend](file:///home/Llego/Documents/course/ST/Final/PreOp-VISION/asset-intake/z-anatomy/Z-Anatomy.zip)

### Inferences
- **Recommended model: the incision block.** Build a local block about 12×10 cm centred on McBurney's point instead of a whole-body wall.
  1. Take the skin surface patch from BP3D FJ2810 or Open Anatomy `skin` (both CC BY 4.0).
  2. Make each deeper layer by offsetting the patch inward along its normals: Blender Solidify with an offset, or Shrinkwrap onto the previous layer.
  3. Example thicknesses (adult, average BMI): skin 2 mm; Camper's fat 10–25 mm (a parameter for BMI); Scarpa's 1 mm; EO aponeurosis 1–2 mm (at McBurney's point the EO is aponeurotic); IO 6–9 mm; TrA 3–4 mm; transversalis fascia 0.5–1 mm; extraperitoneal fat 2–5 mm; peritoneum 0.5 mm.
  4. Give each layer a slightly overlapping lateral rim so cuts never expose a gap.
  5. Each slab is a closed box-like mesh with its own node name/ID. This meets the CSG two-manifold rule and makes "which structure was cut" detection trivial: raycast or brush-intersection against the named node.
- **Fibre direction belongs in the textures/normal maps, not the geometry.** Use EO inferomedial ("superolateral to inferomedial"), IO roughly perpendicular to EO, and TrA roughly horizontal. That way the muscle-splitting step reads correctly, and students can be scored on cutting along versus across fibres.
- **Licence choice when using Z-Anatomy.** If you crop the Z-Anatomy EO/IO/TA meshes for those three slabs instead of offsetting the skin, they are more realistic, but those files become CC BY-SA 4.0 adaptations. Keep them in a separate GLB with their own attribution so the rest of the asset set stays CC BY 4.0. Whether combining them in one app counts as an adaptation is a legal judgement for the course or owner.
- **Thin layers as two-sided sheets.** Very thin layers (Scarpa's, transversalis fascia, peritoneum) can be closed slabs about 0.5–1 mm thick. Rendering them as two-sided sheets with alpha or translucency also works if CSG is applied only to thicker layers.

### Gaps
- **Thickness sources.** No source was found for typical skin, Camper's-fat, Scarpa's or extraperitoneal-fat thickness at McBurney's point. The thickness values above for those layers are assumptions to be checked by a clinician or against a CT.
- **Software methods.** No published browser or VR open-appendectomy simulator describing its digital layer structure was found. The stacked-slab approach rests on physical-trainer designs and general CSG constraints.

---

## Q4. Realism workflow in Blender (free): remesh, smoothing, subdivision, sculpt, UVs, PBR textures, vessel colour, wet look; hours per organ

### Takeaway
- **Remesh, smooth and decimate.** A voxel remesh, then a light smooth, then decimate to a budget turns the coarse, open BP3D meshes into closed, single-piece, CSG-ready meshes in under a second each. This was tested on this machine.
- **Surface detail.** Realism then comes from sculpted or baked surface detail and simple UVs, plus CC0 PBR maps (ambientCG, Poly Haven) or procedural noise baked to textures.
- **Browser shading.** In the browser, `MeshPhysicalMaterial` with clearcoat gives the wet look. Translucency has to be faked: the three.js SSS example shader or transmission/volume. GLTFLoader does not support `KHR_materials_diffuse_transmission`.

### Cited Findings
- **Local Blender 5.3 test.** Each mesh was imported as OBJ, scaled ×0.001 (mm→m), voxel-remeshed (adaptivity 0), smoothed (factor 0.5, 5 iterations), then decimated. Results:

  | Structure | Original | After voxel remesh | After decimate | Time |
  |---|---|---|---|---|
  | Appendix FJ2565 | 442 tris, 66 open edges | voxel 0.4 mm → 43,796 tris, closed, 1 piece | 3,000 tris, still closed, 0 non-manifold | 0.2 s |
  | Cecum/ICJ FJ2599 | 288 tris, 26 open edges | voxel 0.6 mm → 27,400 tris, closed | 6,000 tris, closed | 0.1 s |
  | Mesoappendix FJ3397 | 1,388 tris, 6 pieces, 274 open edges | Solidify 1 mm + voxel 0.4 mm → 65,528 tris, closed, 1 piece | 2,000 tris, closed | 0.4 s |
  | Appendicular artery FJ3410 | 868 tris, 39 pieces, 552 open edges | voxel 0.25 mm → 26,948 tris, closed, **1 piece** | 3,000 tris, closed | 0.1 s |

  Source: [local: BP3D OBJ inputs](file:///home/Llego/Documents/course/ST/Final/PreOp-VISION/asset-intake/bodyparts3d/isa_BP3D_4.0_obj_99.zip)
- **Texture sources (CC0).**
  - ambientCG: "All ambientCG assets are provided under the Creative Commons CC0 1.0 Universal License". Credit is not required — [ambientCG licence](https://docs.ambientcg.com/license/)
  - Poly Haven textures, HDRIs and models are CC0. You may not claim authorship or re-license them — [summary of Poly Haven licence](https://www.lilachbullock.com/where-to-get-free-textures/) (secondary; official page is polyhaven.com/license)
- **Wet look.** three.js says clearcoat is for "wet surfaces", which need "a clear, reflective layer on top of another layer", and that `MeshPhysicalMaterial` "has a higher performance cost, per pixel" — [three.js MeshPhysicalMaterial.js](https://github.com/mrdoob/three.js/blob/master/src/materials/MeshPhysicalMaterial.js)
  - A tutorial reuses one normal map for both `normalMap` and `clearcoatNormalMap`, and says to always provide an `envMap` with physical materials — [Codrops](https://tympanus.net/codrops/2021/10/27/creating-the-effect-of-transparent-glass-and-plastic-in-three-js/)
- **Subsurface scattering example.** three.js ships `webgl_materials_subsurface_scattering`, a "Fast subsurface scattering in Blinn-Phong shading" demo. It uses `SubsurfaceScatteringShader` via `ShaderMaterial`, with uniforms `thicknessMap`, `thicknessColor`, `thicknessDistortion`, `thicknessAmbient`, `thicknessAttenuation`, `thicknessPower` and `thicknessScale` — [three.js example source](https://raw.githubusercontent.com/mrdoob/three.js/dev/examples/webgl_materials_subsurface_scattering.html)
- **GLTFLoader extensions.** The supported list includes KHR_materials_clearcoat, _sheen, _transmission, _volume, _ior, _specular, _diffuse_roughness, EXT_materials_bump, EXT_meshopt_compression, KHR_mesh_quantization, KHR_texture_basisu and EXT_texture_webp. **KHR_materials_diffuse_transmission is not in the list** — [GLTFLoader.js (dev)](https://raw.githubusercontent.com/mrdoob/three.js/dev/examples/jsm/loaders/GLTFLoader.js)
- **Diffuse transmission explained.** The extension models light "diffusely transmitted through an infinitely thin material", such as leaves or paper — [Khronos KHR_materials_diffuse_transmission](https://github.com/KhronosGroup/glTF/tree/main/extensions/2.0/Khronos/KHR_materials_diffuse_transmission)

### Inferences
- **Per-organ steps in Blender** (all free):
  1. Import the OBJ and scale by 0.001.
  2. *Closed organs:* voxel remesh at about 1/100–1/150 of the organ's smallest dimension (0.3–0.6 mm). *Sheets* (mesoappendix, fascia): Solidify 0.5–1 mm first.
  3. Smooth or Corrective Smooth to remove the remesh's slight graininess.
  4. In Sculpt mode, add surface detail:
     - taeniae coli converging on the appendix base;
     - haustral folds on the cecum;
     - fine serosal vessels as Draw-brush strokes;
     - mesoappendix fat lobules;
     - appendix inflammation variants (swelling, fibrin) as shape keys or separate meshes.
  5. Make a low-poly target with Decimate or QuadriFlow at the budget in Q5. Smart UV Project is enough for organic organs.
  6. Bake normal and AO maps from the sculpt to the low-poly mesh in Cycles.
  7. Paint or bake a base-colour map. The palette:
     - serosa pink-salmon;
     - mesentery fat yellow;
     - arteries bright red, veins dark blue-purple;
     - fascia/aponeurosis pearly white;
     - muscle deep red with fibre streaks.
     Base it on procedural Noise/Voronoi or CC0 ambientCG maps.
- **Wet look in three.js.** Use `MeshPhysicalMaterial` with roughness 0.35–0.5, clearcoat 0.6–1.0, clearcoatRoughness 0.05–0.15, the baked normal map reused for `clearcoatNormalMap`, sheen for a soft rim on fat, and a small HDRI from Poly Haven as `envMap`.
- **Translucency.** Use the SSS example shader or a thickness-map hack only on thin parts (mesoappendix, vessels near the surface). Transmission makes three.js render the scene an extra time, so avoid it on integrated GPUs.
- **Estimated hours.** No published per-organ time figures were found; these are my estimates for a student working in Blender:
  - Pipeline fix (remesh, smooth, decimate, export, check closed): about 0.5 h per structure.
  - "Hero" organs (appendix plus variants, cecum, terminal ileum), sculpt + UV + bake + texture: 3–6 h each.
  - Mesoappendix and vessels: 1–3 h each.
  - Abdominal-wall incision block (9 slabs, fibre textures): 10–20 h.
  - three.js material and lighting tuning: 8–15 h.

### Gaps
- **Blender manual.** The Remesh modifier pages returned HTTP 403, so the claims are backed by the local test rather than quoted manual text.
- **Organ textures.** No CC0 library dedicated to organ or tissue textures was found. ambientCG and Poly Haven are general-purpose, so organ realism will mostly come from your own baking and painting.
- **Hours** are estimates. No sourced benchmark exists.
- **Local tooling issue.** On this machine, headless Blender 5.3 failed to export glTF and import GLB. Its Python add-ons raised "No module named 'math' / '_struct'", and the traceback points at a uv-managed CPython 3.14. OBJ import and modifiers worked. The likely cause is a PYTHONPATH/PYTHONHOME or site setting leaking into Blender. Fix that, or use the official Blender build, before automating the export.

---

## Q5. Conversion to the web: OBJ (mm, Z-up) → GLB (m, Y-up), simplification, triangle budgets for integrated GPUs

### Takeaway
1. In Blender, scale by 0.001 and apply it, keep Z-up in the scene, and export GLB with "+Y Up". The glTF exporter does the axis swap.
2. Then use gltf-transform (weld → simplify → meshopt/quantise → webp/KTX2 textures), which the frontend already depends on.
3. For integrated-GPU laptops, aim for about 30–60 draw calls and about 150–300k triangles in view at most. That leaves each hero organ 3–10k triangles and each cuttable wall slab 1–4k (before cuts).

### Cited Findings
- **gltf-transform commands.** The CLI includes `weld` ("Merge equivalent vertices"), `simplify`, `meshopt`, `draco`, `optimize` (e.g. `gltf-transform optimize input.glb output.glb --compress draco --texture-compress webp`), `webp`, `etc1s`/`uastc` (KTX + Basis), `resize`, `dedup`, `prune` and `center`. Defaults "may not be ideal for all scenes" — [gltf-transform CLI](https://gltf-transform.dev/cli)
- **simplify().** It is "based on meshoptimizer". "For best results, apply a weld operation before simplification". The example is `weld()` then `simplify({ simplifier: MeshoptSimplifier, ratio: 0.75, error: 0.001 })` — [gltf-transform simplify](https://gltf-transform.dev/modules/functions/functions/simplify)
- **meshoptimizer options.**
  - The target error is relative: `1e-2` means keeping error under about 1% of mesh extents.
  - `meshopt_SimplifyLockBorder` stops collapses on mesh borders.
  - `meshopt_simplifyWithAttributes` keeps normals/UVs better.
  - `meshopt_simplifySloppy` ignores topology and gives worse quality.
  - Run vertex-cache/fetch optimisation after simplifying; quantisation has "minimal controlled impact".
  - Source: [meshoptimizer README](https://raw.githubusercontent.com/zeux/meshoptimizer/master/README.md)
- **Project tooling.** The frontend already lists `@gltf-transform/core` and `@gltf-transform/extensions` (^4.5.1) and `meshoptimizer` (^1.3.0), and has a `model:open-anatomy` build script — [local: frontend/package.json](file:///home/Llego/Documents/course/ST/Final/PreOp-VISION/frontend/package.json)
- **Budgets (blogs and guides, not official three.js docs).**
  - "<100 draw calls and <100,000 vertices if you can" (credited to a three.js maintainer). About 100 draw calls on mobile, a few hundred on desktop — [Utsubo 100 tips](https://www.utsubo.com/blog/threejs-best-practices-100-tips)
  - Over 300 draw calls → instancing/batching — [Bersus](https://bersus.io/insights/creative-dev/threejs-optimizing-instancing-and-batching/)
  - Keep a total scene under 500k tris for broad compatibility. Integrated GPUs have a slower GPU and tighter thermals. These two points came from search results that drew on the guides below; which guide makes each one was not confirmed — [Lightweight three.js guide](https://goodhandover.co.uk/guides/threejs-webgl-performance-guide/); [Why is my three.js scene slow](https://threejsresources.com/blog/why-is-my-three-js-scene-slow)
  - `renderer.info` reports draw calls and triangles. Halving pixelRatio tests whether the GPU is fill-bound — [threejsresources](https://threejsresources.com/blog/why-is-my-three-js-scene-slow)
- **Physical material cost.** `MeshPhysicalMaterial` costs more per pixel than other three.js materials — [three.js source](https://github.com/mrdoob/three.js/blob/master/src/materials/MeshPhysicalMaterial.js)

### Inferences
- **Suggested pipeline:**
  1. Blender: scale by 0.001, apply transforms, give each object a stable FMA-based name (e.g. `FMA14542_appendix`), and export one GLB per structure group with +Y Up and no compression.
  2. `gltf-transform weld` → `simplify --ratio … --error 0.001` (lock borders on wall slabs so the layers stay flush).
  3. Re-check that the meshes are closed after simplifying. Decimation in the local test kept them closed, but meshopt simplify is a separate tool.
  4. Finish with `meshopt` (compression + quantisation), then `webp` or `uastc` for textures at 1K–2K maximum.
- **Draw calls.** A close-up appendectomy field has about 15–25 structures:
  - appendix, mesoappendix, appendicular artery, ileocolic artery/vein, cecum, terminal ileum, ascending colon;
  - 9 wall slabs;
  - a skin context shell.
  At one material each that is well under 100 draw calls. Physical materials and high pixel ratio are the bigger risk on integrated GPUs: cap DPR at about 1.5 and keep to one directional light plus the env map.
- **Simplify before CSG.** CSG cost grows with brush triangle count. Keep cuttable slabs low-poly (1–4k) and add detail with normal maps.

### Gaps
- **OBJ input.** The CLI page does not say whether gltf-transform reads OBJ, so use Blender (or obj2gltf, not checked here) for the OBJ→glTF step.
- **Hardware data.** No authoritative, hardware-specific triangle budget for Intel/AMD integrated GPUs was found. The figures above come from blogs and community guides.

---

## Q6. Recommendation: best source per structure, what to model by hand, total effort, attribution

### Takeaway
- **Deep structures:** use BodyParts3D 4.0 (CC BY 4.0) as the single co-registered base. Optionally swap in the HRA cecum, ileocecal valve and terminal ileum for denser shapes after alignment.
- **Wall muscles:** use Z-Anatomy for the muscle shapes only if CC BY-SA on those files is acceptable.
- **Model by hand:** the incision-block wall layers (Camper's, Scarpa's, extraperitoneal fat, peritoneum, and fascia slabs).
- **Effort:** realistic total about 45–80 hours.

### Cited Findings
- **BP3D has the full deep set.** It holds appendix, mesoappendix, appendicular artery, ileocolic artery and branches, ileocolic vein, cecum/ICJ and distal ileum as separate elements — [local: element lists](file:///home/Llego/Documents/course/ST/Final/PreOp-VISION/asset-intake/bodyparts3d/isa_element_parts.txt)
- **HRA adds denser bowel pieces** (cecum, ileocecal valve, terminal ileum and ileocolic artery) under CC BY 4.0 — [HRA GLBs](https://cdn.humanatlas.io/digital-objects/ref-organ/large-intestine-male/v1.3/assets/3d-sbu-m-large-intestine.glb); [humanatlas.io](https://humanatlas.io/3d-reference-library)
- **Z-Anatomy has the wall muscles** (EO/IO/TA/transversalis fascia) under CC BY-SA 4.0 — [local: License.txt](file:///home/Llego/Documents/course/ST/Final/PreOp-VISION/asset-intake/z-anatomy/License.txt)
- **Required or expected attribution text:**
  - **BodyParts3D:** "BodyParts3D, © The Database Center for Life Science licensed under CC Attribution 4.0 International" — [DBCLS](https://dbarchive.biosciencedbc.jp/en/bodyparts3d/lic.html)
  - **Z-Anatomy:** "BodyParts3D - The Database Center for Life Science - CC-BY-SA 2.1 Japan" plus "Z-Anatomy - The libre 3D atlas of anatomy - CC-BY-SA 4.0". The derivative must be CC BY-SA 4.0 — [local: License.txt](file:///home/Llego/Documents/course/ST/Final/PreOp-VISION/asset-intake/z-anatomy/License.txt)
  - **HRA:** CC BY 4.0, with a per-release citation (e.g. "HuBMAP CCF 3D Reference Object Library", Browne et al. for v1.1; Schlehlein et al. for later releases) — [HuBMAP CCF Portal](https://hubmapconsortium.github.io/ccf/pages/ccf-3d-reference-library.html)
  - **Open Anatomy 3D** (if used for skin/context): the credit line in its ATTRIBUTION.md — [local](file:///home/Llego/Documents/course/ST/Final/PreOp-VISION/asset-intake/open-anatomy-3d/ATTRIBUTION.md)
  - **VHP-derived data** (if any): acknowledge the National Library of Medicine — [NLM](https://www.nlm.nih.gov/research/visible/getting_data.html)
  - **ambientCG / Poly Haven:** CC0, no credit required — [ambientCG](https://docs.ambientcg.com/license/)

### Inferences
- **Best source per structure:**

  | Structure | Recommended source | Why | Work needed |
  |---|---|---|---|
  | Appendix | BP3D FJ2565 | co-registered with mesoappendix and artery; HRA version is coarser (192 tris) | remesh 0.4 mm, sculpt, plus inflamed/perforated variants by hand |
  | Mesoappendix | BP3D FJ3397 | only real source (Z-Anatomy's is a 190-tri simplification) | Solidify + remesh, fat lobules |
  | Appendicular artery | BP3D FJ3410 | only source | remesh 0.25 mm to fuse 39 pieces; check the path runs inside the mesoappendix edge; add the recurrent branch if needed |
  | Ileocolic artery/vein | BP3D FJ3439 + branches (same frame); HRA `VH_M_ileocolic_artery` as a shape reference | co-registration | remesh, merge branches |
  | Cecum + ICJ | BP3D FJ2599 for co-registration; **or** HRA `VH_M_caecum` + `VH_M_ileocecal_valve` for shape quality | BP3D cecum is only 288 tris | if HRA: scale, rotate and align to the BP3D appendix base, then remesh |
  | Terminal ileum | BP3D FJ2598 (+FJ2587–2597); or HRA `VH_M_ileum_terminal` | same trade-off | as above |
  | Ascending colon (context) | BP3D FJ2566 | co-registered | remesh, light detail |
  | Skin (context + incision layer) | BP3D FJ2810 crop, or Open Anatomy `skin` crop | CC BY 4.0, whole-body context | crop around the right iliac fossa |
  | Camper's fat, Scarpa's, EO aponeurosis, IO, TrA, transversalis fascia, extraperitoneal fat, peritoneum | **hand-modelled stacked slabs** (Z-Anatomy EO/IO/TA as optional shape reference, which makes them CC BY-SA) | no free source has all of them as separate meshes | 10–20 h |

- **Total effort estimate** (not sourced; my estimate): 45–80 h.
  - Pipeline and conversion scripting: 5–8 h.
  - Deep structures, 7–8 meshes: 15–25 h.
  - Wall incision block: 10–20 h.
  - Pathology variants: 5–10 h.
  - three.js materials and lighting: 8–15 h.
  - QA (closed-mesh checks, anatomical review): 3–5 h.
- **Hand-modelled set:** all of the wall layers except optional Z-Anatomy muscle shapes; pathological appendix variants; any recurrent appendicular branch or accessory arteries; and the posterior or retrocaecal positions if the simulator varies the appendix position.
- **Licence strategy:** keep everything CC BY 4.0 (BP3D, HRA, Open Anatomy, CC0 textures) by default. Use Z-Anatomy only in a separately attributed CC BY-SA GLB, or not at all. Avoid AbdomenAtlas, the Groningen model and TotalSegmentator `tissue_types` (NC terms).

### Gaps
- **Aligning HRA with BP3D.** The HRA and BP3D bodies differ (Visible Human male vs the BP3D male), and each HRA organ GLB has its own local frame. The CCF placement transforms that would put the HRA cecum and ileum into BP3D space were not retrieved, so alignment would be manual.
- **Clinical review.** No clinician has reviewed whether BP3D's appendix position and mesoappendix shape suit a typical gridiron approach. Which of the textbook positions (retrocaecal, pelvic, etc.) the FJ2565 mesh represents was not checked.
- **HRA attribution string.** The exact HRA v1.3 citation string for the large intestine was not retrieved. The per-release citation comes from the HRA site's digital-object pages.
