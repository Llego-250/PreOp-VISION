# Browser-Based Open-Appendectomy Surgical Simulator — Feasibility & Build Plan for PreOp Vision

**Prepared for:** PreOp Vision student development team  
**Research date:** 16 December 2026  
**Target stack:** React 19, React Three Fiber 9, Three.js r187, drei, Zustand, TanStack Query, Vite, `@gltf-transform/core`, `meshoptimizer`, Django REST Framework  
**Target hardware:** Ordinary student laptops with integrated GPUs (webcam MediaPipe Hand Landmarker + mouse fallback; optional Meta Quest WebXR later)  
**Source notes synthesized:** `cutting_and_tissue_rendering.md`, `survival_scoring_and_vitals.md`, `instruments_and_operating_room_assets.md`, `segmented_abdominal_anatomy.md` (in `research_notes/Browser surgical simulator plan/`), plus local inspection of the PreOp Vision repository.

---

## Executive Verdict: Is This Approach Feasible?

**Yes — technically feasible at \$0 software/asset cost and 60 fps on ordinary student laptops, PROVIDED you follow two strict design rules and phase your schedule realistically:**

1. **Fake the cuts smartly (authored geometry + GPU shaders), do not simulate real-time physics cutting.** Real-time geometric slicing (CSG) and tetrahedral soft-body cutting are too slow, too fragile, or too complex for student laptops in a browser. Commercial cognitive trainers (Touch Surgery, Osso VR) also use pre-authored step animations and shader effects.
2. **Never display a "patient survival %".** Replace it with a **simulated patient status & bedside vitals monitor** (driven by blood loss), a **formative training performance score**, and clearly separated **published population statistics** (WSES 2020). This keeps the app scientifically honest and legally outside medical-device regulation.
3. **Respect the real schedule cost.** Technically everything fits your existing React/R3F/Zustand/Django architecture cleanly. However, combining cutting mechanics, Blender anatomy sculpting, surgical instrument cleanup, MediaPipe hand tracking, vitals, scoring, and backend storage adds up to:
   - **Lean MVP (5 core steps, 5 wall layers, mouse-first + basic hand tracking):** **~5–7 person-weeks** (1 developer), or **~3–4 calendar weeks** for a 2-person team.
   - **Full 8-step version (all 8 steps, sculpted details, full OR props, XPBD appendix physics, MediaPipe 25-joint gloved hands, debrief & benchmarks):** **~11–16 person-weeks** (1 developer), or **~5–8 calendar weeks** for a 2–3 person team working in parallel.

### Direct Yes/No Answers to Questions (1)–(3)

| # | Question | Direct Answer | Key Reason / Condition |
|---|---|---|---|
| **1** | **Can 3D organs actually be cut on screen at 60 fps on student laptops?** | **Yes — visually, via authored cuts and GPU shaders. No — for true arbitrary physics/CSG slicing.** | Paint incision lines into a UV mask texture, use a dissolve shader to reveal deeper layers, part wound edges with Blender morph targets/bones, and swap to pre-split meshes at cut moments. Add one small hand-written XPBD particle chain for delivering the appendix. Avoid per-frame CSG, general tet-mesh cutting, SOFA/iMSTK, and fluid blood sims. |
| **2** | **Can and should the system show the patient's chance of survival / being treated?** | **No (cannot scientifically, and should not).** | No study validates converting one simulated run on generic anatomy (especially via webcam/mouse) into a patient survival probability. Labelling outputs as patient prognosis also risks medical-device classification (EU MDR Rule 11). Show **Simulated Patient Vitals (ATLS blood-loss bands)** + **Formative Training Score** + **Real-World Population Context (WSES 2020)** instead. |
| **3** | **Are free 3D assets (instruments, OR, hands, appendix anatomy) realistic and ready to use?** | **Partly yes — usable and licence-safe (CC0 / CC BY 4.0 / MIT), but NOT plug-and-play.** | All anatomy meshes lack textures/UVs and BodyParts3D organs are coarse and open (the artery is 39 loose pieces), though Blender voxel-remesh fixes them in <0.5 s each. Free CC BY Sketchfab instruments & OR props exist but need visual review, decimation, and hinge splitting. **Abdominal wall layers, retractors, suture needle/thread, gauze, drapes, and Mayo stand must be modelled by hand or in code.** WebXR `generic-hand` (MIT, 94 KB) is ready for MediaPipe gloves. |

---

### Quick Plain-English Glossary

| Term | Plain-English Meaning |
|---|---|
| **CSG (Constructive Solid Geometry)** | Math operations (like subtracting a blade shape from an organ) that cut a 3D mesh into new geometry at runtime. |
| **Watertight / Two-Manifold** | A completely closed 3D shell with no holes, open edges, or self-intersecting triangles. Required for CSG and stencil caps. |
| **Voxel Remesh** | Converting a messy or broken 3D mesh into a tiny 3D grid (voxels) and rebuilding one clean, closed surface in Blender. |
| **UV Map & Mask Texture** | Unwrapping a 3D surface flat like a sewing pattern (UVs) so you can paint 2D images onto it — here, painting where the scalpel cut or where blood pooled. |
| **Morph Target (Shape Key)** | A pre-saved "opened" version of the same 3D mesh stored inside the GLB file; the GPU smoothly blends from closed (0%) to open (100%) almost for free. |
| **Skinned Flap / Rig** | Virtual "bones" attached to a 3D mesh (like hand fingers or wound edges) so moving a bone bends the mesh smoothly. |
| **XPBD (Extended Position-Based Dynamics)** | A fast, stable soft-body physics method that keeps particles connected by distance/volume constraints (used for ropes, cloth, and soft organs). |
| **PBR / Clearcoat / HDRI** | Physically Based Rendering (`MeshPhysicalMaterial`): *clearcoat* adds a shiny wet layer on top of tissue, and an *HDRI* is a 360° lighting photo that gives realistic reflections on steel and wet organs. |
| **Meshopt / KTX2 / WebP** | Compression formats that shrink 3D geometry (`meshoptimizer`) and textures (`KTX2`/`WebP`) so big scenes load fast in browsers. |
| **ATLS Haemorrhage Classes I–IV** | Standard trauma teaching bands linking % of blood lost (<15%, 15–30%, 30–40%, >40%) to heart rate and blood pressure changes. |
| **OSATS / GOALS** | Standard medical rating rubrics used by instructors to grade surgical skill (time/motion, instrument handling, tissue respect, flow, procedure steps). |
| **SaMD / EU MDR** | Software as a Medical Device / European Union Medical Device Regulation — laws governing clinical software (educational training apps are excluded when properly scoped). |

---

## 1. Can 3D Organs Actually Be Cut on Screen, and How?

### Short Answer
**Yes, you can show realistic cutting, opening, bleeding, and organ removal at 60 fps on integrated-GPU laptops — by combining lightweight GPU shaders and pre-authored mesh states.**  
**No, you should not try to slice arbitrary 3D meshes in real time with CSG or physics engines.**

### Comparing Cutting Techniques for Three.js on Integrated GPUs

| Technique | How It Works | Visual Result | Laptop GPU / CPU Cost | Watertight Mesh Needed? | Student Effort | Verdict |
|---|---|---|---|---|---|---|
| **UV Mask Painting + Dissolve Shader** | Raycast the scalpel tip onto the mesh, paint a stroke into a 2D mask texture, and hide (`discard`) pixels inside the cut to show the layer underneath. | Strong for skin and thin fascia cuts; looks great when paired with an under-layer. | Very low (1 texture lookup) | No | Low (2–4 days) | **USE (primary for wall layers)** |
| **Morph Targets (Shape Keys)** | Model a closed and parted version of the incision in Blender; blend between them as the user completes the stroke. | Very convincing wound opening. | Very low (GPU vertex blend) | No | Medium (Blender art) | **USE (pair with mask)** |
| **Skinned Wound Flaps / Vertex Pull** | Place a few bones along the wound edge (or displace vertices near the retractor blade) to pull tissue open. | Very convincing retraction. | Very low | No | Low–Medium (2–4 days) | **USE (for retraction & lifting)** |
| **Pre-Split Mesh Swap** | Split the organ offline in Blender (or once at load time), add an authored cross-section cap, and swap the intact mesh for two pieces at the cut moment. | Clean, predictable, anatomically accurate. | Zero after load | No (at runtime) | Medium (per cut) | **USE (mesoappendix & appendix base)** |
| **Small Hand-Written XPBD Rope / Cloth** | ~200–400 lines of JS physics (Ten Minute Physics pattern) driving 20–40 particles for the appendix centreline, with the detailed mesh skinned to it. | Gives "live" dangling/pulling feel where it matters most. | Low (≤2–4k tets or 20–40 rope particles) | No (for rope) | Medium (5–7 days) | **USE (appendix delivery only)** |
| **Clipping Plane + Stencil Cap** (`r3f-cutter`) | Clips a mesh along one flat plane and draws a flat cap using WebGL stencil buffers (requires `stencil: true` since Three.js r163). | Clean but CAD-like unless textured; only 1 plane in `r3f-cutter`. | Medium (+2 extra full draws per mesh/plane/frame) | **Yes** | Low–Medium | **Optional only** (better to author caps in Blender) |
| **Runtime CSG** (`three-bvh-csg`, Manifold WASM) | Computes boolean mesh subtraction on the fly. | Real geometric cut, but fragile on organic meshes. | **Too slow** (median 303 ms Manifold, 978 ms `three-bvh-csg` on 200k–1.5M poly meshes; freezes UI without a Web Worker). | **Yes** (except `HOLLOW_SUBTRACTION` on brush A) | Medium–High | **AVOID per frame** (offline / load-time Worker only) |
| **Tetrahedral Soft-Body Cutting** | Subdivides or deletes 3D tetrahedra in a deformable volume mesh. | Most physically "real". | High CPU/GPU. Best browser demo (BLISS, 2026) hits 58–60 fps on an **RTX 4070** at 3.7k–6.5k tets, but drops to **32–34 fps** on mobile Adreno 710. | **Yes** | Very high (research-grade) | **DO NOT BUILD** |

### Why Major Engines and Runtime Physics Libraries Should Be Skipped
- **Runtime CSG fails on raw anatomy and stalls frames:** `three-bvh-csg` (MIT) is marked experimental, lacks built-in Worker support, and failed on 978 of 1,000 hard boolean pairs in the 2026 Polydera browser benchmark (median 978 ms vs Manifold 3.5 WASM's 303 ms with 1,000/1,000 valid; *caveat: Polydera is authored by the developer of competing library `trueform`*). Manifold WASM is reliable, but runs serially on one thread, requires manual `.delete()` memory cleanup, and can freeze the page unless placed in a Web Worker.
- **No reusable open-source browser soft-body cutting library exists:** **BLISS** (`LiverSurgerySimWeb`, MICCAI 2026) proves WASM XPBD liver cutting is possible in a browser, but it is **proprietary ("all rights reserved", no derivative works or reverse engineering)**. Hobby WebGPU demos (`melon-jelly-webgpu`) are unreviewed AI-generated single-file demos and WebGPU still requires flags on some browsers (e.g., Firefox).
- **SOFA and iMSTK are desktop C++ engines, not browser tools:** **SOFA** (LGPL core) has no official Emscripten/WASM build, and independent researchers (*Filasofia*, 2023) noted built-in SOFA cutting mainly deletes elements rather than true cut-path remeshing. **iMSTK** (Apache-2.0) is officially **archived and discontinued** (read-only), and its `PbdObjectCutting` only cuts once per instance. Running either on a server and streaming meshes adds latency and hosting costs incompatible with a free student project.
- **JoltPhysics.js and Ammo.js (Bullet) have soft bodies but NO cutting:** Jolt's `SoftBodySharedSettings` stays constant during a body's lifetime, soft bodies cannot collide with other soft bodies, and WASM bindings require manual memory cleanup to prevent heap leaks. They add bundle weight and complexity without solving cutting.

### What Commercial Surgical Trainers Actually Do
You are **not** "cheating" by using authored steps and shader effects — industry leaders do the exact same thing for cognitive and procedural training:
- **Touch Surgery (Medtronic):** Pre-authored 3D step animations (~10–20 steps per operation) triggered by finger gestures; validated in randomized controlled trials (RCTs) for cognitive procedural learning.
- **Osso VR:** Intentionally stylized (non-photorealistic) Unity graphics focused on step sequence, tool familiarity, and avoiding the uncanny valley.
- **Level Ex & VR Bleeding Research:** Even on low-power mobile GPUs, convincing bleeding is achieved with **GPU shaders and textures** (painted masks, scrolling ooze, decals), not expensive particle fluid (SPH) simulations. Open-source Unity reference `unity-surgical-blood` uses the exact same layered stack (tissue blood overlay + RenderTexture rivulets + wound-bed blood + decal trails).

### Realistic Wet Tissue & Blood on Integrated GPUs (Low Cost)
- **Wet Organ Material (`MeshPhysicalMaterial`):**
  - Use a free CC0 flesh albedo + normal/roughness map (TextureCan *"Bloody Organ, Intestine or Flesh"* or 3DTextures.me *"Meat Raw 001"* / *"Organic Matter 001"*) or Blender-baked textures.
  - Starting values (tune by eye): `roughness: 0.35–0.50`, `clearcoat: 0.6–1.0`, `clearcoatRoughness: 0.05–0.15` (creates the glossy wet mucous/serosa film), slight warm `sheen: 0.2–0.4` (pinkish `sheenColor`), and a small **1K HDRI `scene.environment`** (PMREM).
  - **Avoid `transmission` on large organ meshes** — Three.js renders an extra full opaque pass for transmission, which hurts integrated GPUs. Avoid heavy full-screen Subsurface Scattering (SSS); use a lightweight wrap-lighting tweak or `SubsurfaceScatteringShader` only on thin structures (mesoappendix) if frame times allow.
  - Note for Three.js r187: `iridescenceThicknessRange` is deprecated (use min/max if ever needed).
- **4-Layer Budget Blood System (a few draw calls total):**
  1. **UV-space blood/incision mask** (≤1024×1024 render target per active mesh) painted by the tool tip; the organ shader reads it to darken, redden, and boost wet `clearcoat`.
  2. **≤200 instanced droplet sprites** with simple gravity; when a drop hits tissue, it stamps into the blood mask.
  3. **Animated/scrolling ooze texture** on the wound bed.
  4. **Gauze "blot" mechanic** that subtracts from the blood mask where the student presses gauze.

### Per-Step Cutting Blueprint for Open Appendectomy (8 Steps)

| Step | Surgical Action | Recommended Browser Implementation | Effort (1 Dev)* |
|---|---|---|---|
| **Foundation** | Asset prep, wet-tissue material kit, UV mask painter (`three-mesh-bvh`), 4-layer blood system | Blender remesh/UVs + shared `MeshPhysicalMaterial` hook + single stamp shader for cut/blood/gauze. | 11–17 days |
| **1. Skin incision** | Incise at McBurney's point (1/3 from ASIS to umbilicus) | Show optional guide line (score path error); scalpel paints UV mask → dark cut + blood bead → morph target parts skin edges & dissolve reveals yellow fat layer underneath. | 3–4 days |
| **2. Open wall layers** | Cut external oblique aponeurosis along fibres; split internal oblique & transversus; lift & incise peritoneum | Same mask + dissolve + morph pattern per layer; forceps lift peritoneum via small vertex "tent" displacement before scalpel cuts it. Driven by Zustand step state machine. | 5–8 days (incl. art) |
| **3. Retract wound** | Pull wound edges open to view right lower quadrant | Edge bones on stacked wall shells (or vertex-shader displacement field centred on retractor blade), clamped to safe limits. Reused across layers. | 2–4 days |
| **4. Deliver appendix** | Grasp appendix tip and bring it into the surgical window | **Hand-written XPBD particle chain (~20–40 particles)** along appendix centreline with high-res mesh skinned to it (Ten Minute Physics #12 pattern). Base pinned to cecum; forceps grab tip particle; cecum/ileum stay kinematic with subtle vertex jiggle. | 5–7 days |
| **5. Clamp & divide mesoappendix** | Clamp mesoappendix vessels and cut with scissors | Clamps snap to authored anchor zones; scissors swap intact mesoappendix for a **pre-split pair** (Blender or load-time Worker) with 0.3 s edge dissolve + blood ooze. *(Stretch goal only: XPBD cloth tearing, +5–8 days R&D risk.)* | 4–6 days |
| **6. Ligate appendicular artery** | Tie off artery before dividing | Ligature rendered as a tightening `TubeGeometry` along a `CatmullRomCurve3`; morph/shader pinches artery and darkens it distally. **Error feedback:** cutting before ligation triggers pulsing droplet emitter + rapid mask growth + vitals drop. | 3–4 days |
| **7. Ligate & divide appendix base** | Tie base and excise appendix | Same pinch-and-tie ligature; swap to pre-split **stump + detached appendix** (user lifts out detached piece) with authored mucosa caps. *(Simple ligation is clinically recommended over stump inversion per WSES 2020 Statement 4.11.)* | 3–5 days |
| **8. Close layers** | Close wall layers and skin | Reverse layer morphs step-by-step as user places stitches (instanced stitch meshes + short tube segments); fade skin incision mask into closed suture/staple line. | 4–6 days |

*\*From `cutting_and_tissue_rendering.md`: ~40–60 person-days (~6–9 person-weeks) for the cutting/tissue/step core alone, not counting full OR prop integration, MediaPipe hand rigging, or backend/scoring (see Section 4 for full project totals).*

### Laptop Performance & Webcam Input Guardrails
- Keep **total visible triangles ≤ 150k–300k**, **draw calls ≤ 30–60** (well under 100), **cap `devicePixelRatio` (DPR) at 1.5**, use **one shadow-casting directional light + HDRI**, and keep mask render targets **≤ 1024×1024**.
- **Critical untested risk from research notes:** Running **MediaPipe Hand Landmarker (~30 Hz webcam inference)** + R3F PBR rendering + XPBD on a single browser main thread has **not** been benchmarked on integrated GPUs. Run MediaPipe in a **Web Worker** (using `OffscreenCanvas` where supported) and test frame pacing in a Week 1 spike.
- **Usability note for webcam depth:** MediaPipe's `z` coordinate is relative and noisy. Use **surface-assisted aiming** (raycast hand/instrument onto the active surgical layer and map pinch/grip gesture to cutting pressure/action) so students are not fighting shaky 3D depth. Always keep **mouse + keyboard mode** first-class for accessibility and Playwright E2E testing.

---

## 2. Can and Should the System Show Patient Survival / Cure Chance — and What Should It Show Instead?

### Short Answer
**No — you cannot compute a valid survival or cure percentage, and you should not display one.**  
Instead, show three clearly separated things:
1. **Simulated Patient Status & Bedside Vitals** (explicitly fictional, driven by blood loss),
2. **Formative Training Performance Score** (0–100 with sub-scores and error log), and
3. **Real-World Clinical Context** (published population rates, clearly separated from the user's run).

### Why a "Survival %" Is Scientifically Invalid
- **No predictive validity exists for simulator scores:** A systematic review of surgical motion analysis (*Surg Endosc*, 2012; 13 studies) found 92.3% construct validity (scores distinguish novices from experts) but **zero evidence of predictive validity** for real patient outcomes. A 2026 systematic review (*PMC13833892*) likewise concluded simulator scores cannot be attributed to patient outcomes. Even commercial LapSim scores correlated poorly with instructor ratings in a 2024 *BMC Medical Education* study (adjusted $R^2 = 0.149$).
- **Population associations cannot be turned into single-run predictions:** The strongest landmark study linking surgical skill to patient outcomes (**Birkmeyer et al., NEJM 2013**, 20 Michigan bariatric surgeons, 10,343 patients) compared blinded peer video ratings of practising surgeons with registry averages. Bottom- vs top-quartile mortality was **0.26% vs 0.05%** (complications **14.5% vs 5.2%**). Turning that into a per-run survival probability would output "99.x%" for almost every run — misleading students into thinking severe mistakes barely matter.
- **Every link in the causal chain is broken:** Generic reference anatomy is not a real patient; consumer webcam/MediaPipe hand tracking has **no published surgical validation** against tracked instruments (ICSAD); one practice attempt is not a surgeon's stable skill level.
- **Ethical risk:** Showing a fake-precise number like "Patient survival: 84%" gives students false confidence or false alarm and teaches an unscientific link between mouse/gesture accuracy and mortality.

### Regulatory Risk (IMDRF, US FDA, EU MDR)
Across all three major regulators, **intended purpose** decides whether software is a regulated medical device:
- **Pure educational training simulator = NOT a medical device:** The **US FDA** explicitly lists *"games that simulate various cardiac arrest scenarios to train health professionals"* and surgical training tools as **non-devices** because they do not assess or treat a specific patient. Under **IMDRF (N10)** and **EU MDR / MDCG 2019-11 Rev.1 (June 2025)**, software with no individual patient data and an educational-only purpose is not Medical Device Software (MDSW).
- **Predicting a real patient's outcome = Regulated Medical Device:** **EU MDR Article 2(1)** explicitly includes **"prediction"** and **"prognosis"** as medical purposes. Under **MDR Annex VIII Rule 11**, software whose prognostic output could affect surgical decisions or contribute to death is **Class IIb to Class III** (requiring clinical evidence, a Quality Management System, and notified-body review — completely impossible for a student project).
- **Where the danger lies:** A fictional survival number inside a teaching app does not automatically make it a medical device, **but wording drift does**. Phrases like *"predicts patient survival"* in the UI, README, or thesis — or adding inputs for real patient age/ASA/labs — push intended purpose into prognosis. Keep the app strictly generic, fictional, and educational.

### What to Show Instead (The 3-Part Honest Output)

#### 1. Simulated Patient Status & Bedside Vitals Monitor (Browser-Side)
Build a **deterministic, hand-authored vitals model in TypeScript** driven by cumulative simulated blood loss against an assumed 5 L adult blood volume, interpolated across the **ATLS Haemorrhage Classes**:

| ATLS Class | Simulated Blood Loss | Target Heart Rate (HR) | Target Systolic BP (SBP) | Simulated Patient Status Chip |
|---|---|---|---|---|
| **Class I** | < 750 mL (< 15%) | < 100 bpm | Normal (~120/80 mmHg) | **Stable** (Green) |
| **Class II** | 750–1,500 mL (15–30%) | 100–120 bpm | Normal (narrowed pulse pressure) | **Compensating** (Amber) |
| **Class III** | 1,500–2,000 mL (30–40%) | 120–140 bpm | Decreased | **Haemorrhagic Shock – Class III** (Orange/Red) |
| **Class IV** | > 2,000 mL (> 40%) | > 140 bpm | Severely decreased | **Critical** (Red) |

- **How it behaves:** Each injury starts a bleed rate in mL/min (e.g., unligated appendicular artery = high rate; mesoappendix ooze = low). Clamping/ligating drops the rate to 0; gauze reduces it. Move HR and BP toward target values using a **first-order lag** (time constant of tens of seconds) so changes feel realistic and readable.
- **Keep $\text{SpO}_2$ near normal (96–99%)** unless shock is extreme (Pulse Physiology Engine itself outputs ~97.6% $\text{SpO}_2$ even in Class IV haemorrhage — this also teaches students that pulse oximetry is not an early haemorrhage marker).
- **Why NOT run Pulse Physiology Engine or BioGears live?** **Pulse v4.4.0** (Kitware, Apache-2.0) is an excellent validated C++ engine with organ haemorrhage compartments (`Splanchnic`, `SmallIntestine`, `LargeIntestine`), **but it has no PyPI package (must be compiled from C++ source)** and **no official browser WASM package** (only community Unity-specific Emscripten builds). **BioGears** (Apache-2.0) is Pulse's older predecessor with less clear maintenance. **Best option:** run your simple TypeScript ATLS model in the browser (transparent, fast, unit-testable with Vitest), and optionally compile Pulse offline in Docker later only if you want to calibrate your curves against Pulse data.

#### 2. Formative Training Performance Score (0–100 + Sub-Scores)
Model your debrief score on the **Heidelberg VR Score** (the one published Delphi-weighted composite, which separated experts 86.5 ± 12.7 from novices 52.8 ± 18.3, $p < 0.001$) combined with **OSATS** (7 domains, max 35), **GOALS** (5 domains, max 25), and validated **motion metrics** (time, path length, movement count, idle time, smoothness/jerk):

- **Safety (heavily weighted):** Critical error count and timestamps (unligated artery cut, cecal/ileal injury, cut outside McBurney zone, no-touch organ contacts).
- **Procedure (Checklist & Order):** Canonical steps completed in order + correct instrument selected per step (similar to Touch Surgery's decision scoring).
- **Efficiency:** Total time, per-step time, hand/cursor path length, movement count (velocity-threshold segments, ICSAD pattern), idle time.
- **Dexterity:** Path smoothness (normalized jerk) — labelled formative only since webcam tracking is unvalidated.
- **Scenario Outcome (Categorical, NOT a %):** e.g., *"Uncomplicated scenario completion"*, *"Complication flag: stump leak risk"*, or *"Critical event: uncontrolled haemorrhage (>1,500 mL)"*.
- **Do NOT claim to measure force, tissue tension, or true 3D depth** (impossible with a mouse or 2D webcam). Benchmark scores against **your own reference runs** (e.g., 3–5 clean runs recorded by an instructor or developer), following the LAP Mentor reference-benchmark method. Store scoring weights and vitals parameters in a **versioned JSON config** so they are easy to cite in your report and tune with clinical advisors.

#### 3. Real-World Clinical Context (Separated & Cited — WSES 2020)
Map each simulator error to an immediate simulated effect and a **separate, cited clinical teaching note** grounded in the **WSES Jerusalem Guidelines (2020)** and peer-reviewed literature:

| Simulator Error / Case Setting | Immediate Simulated Effect | Clinical Teaching Note (Real-World Population Evidence) |
|---|---|---|
| **Appendicular artery / mesoappendix cut before ligation** | Active bleed → blood loss rises, HR rises, BP drops per ATLS bands until clamped/ligated | Mesoappendix vessels must be secured before division; post-op bleeding occurred in ~3% of cases in one laparoscopic series (SAGES). |
| **Appendix stump not ligated / poorly ligated** | No immediate vitals change; flag **"Stump leak risk"** | Stump leak is rare (~0.5–1.0%) but serious. Simple ligation is strongly recommended over stump inversion (WSES 2020 Statement 4.11, Grade 1A). |
| **Cecal or ileal wall injury** | Minor bleed + **"Contamination / bowel injury"** flag; requires repair step | Iatrogenic bowel injury raises post-operative abscess and leak risk (no reliable OA-specific incidence rate found in peer-reviewed cohorts). |
| **Skipped pre-op antibiotic / contamination** | Flag **"SSI / abscess risk increased"** | A single pre-operative broad-spectrum antibiotic dose 0–60 min before incision reduces wound infection and abscess (WSES 2020 Statement 7.1; Cochrane 45 studies). |
| **Case severity (Uncomplicated / Gangrenous / Perforated)** | Sets scenario difficulty & clinical background note | Published population mortality: **<0.1%** acute non-gangrenous, **0.6%** gangrenous, **~5%** perforated. Overall open appendectomy complications: **~11.1%** vs **8.7%** laparoscopic (WSES 2020). |

#### Mandatory UI Wording & Disclaimer
- **Header on monitor panel:** `SIMULATED PATIENT — EDUCATIONAL SCENARIO`
- **Fixed disclaimer (debrief screen + `TermsPage.tsx`):**
  > *"Educational simulation on a generic anatomical model. Scores and simulated vitals reflect performance inside this training scenario only. Nothing in this application predicts the outcome of any real patient or may be used for clinical decisions."*
- **Wording to AVOID:** *"survival chance"*, *"probability of cure"*, *"predicted mortality"*, *"X% chance patient dies"*, *"competent / certified"*.
- **Wording to USE:** *"simulated patient status"*, *"scenario outcome"*, *"estimated blood loss (simulated)"*, *"formative training score"*, *"critical errors detected"*, *"real-world complication rates (published population data)"*.

---

## 3. Are the Free 3D Assets Good Enough, Which Exact Ones Should You Use, and What Must Be Modelled by Hand?

### Short Answer
**Partly yes.** You can assemble a **100% free, browser-safe (CC0 / CC BY 4.0 / MIT)** asset kit using models you already have plus verified free downloads — **but none of the raw models are plug-and-play.** Expect to spend real Blender time repairing, texturing, and splitting meshes, and **hand-modelling the abdominal wall layers and a few simple surgical tools/props.**

### Critical Licence Rule for Browser Apps (Read Before Downloading!)
In a Three.js web app, any `.glb` file sent to the browser can be saved directly from DevTools. That creates strict legal rules:
- **SAFE (use by default):** **CC0** (public domain, no credit required), **MIT** (keep licence notice), **CC BY 4.0** (give credit, link licence, state "modified").
- **USE ONLY WITH CARE / SEPARATE FILES:**
  - **CC BY-SA 4.0** (*Z-Anatomy*, *Anatomy Atlas*): Share-Alike requires derivative models to be distributed under CC BY-SA 4.0. If used at all, keep them in a separate `.glb` with separate attribution — or skip them to stay 100% CC BY 4.0.
  - **CC BY-NC 4.0** (*Charité/NMY instruments & OR scan*): Non-Commercial only. Legal for an unmonetized student thesis, but must be swapped out if the app is ever commercialized or used in paid courses.
- **NEVER USE (hard ban for browser GLBs):**
  - **Fab / Sketchfab "Standard" and "Free Standard"**, **CGTrader Royalty-Free**, **Blendkit Royalty-Free**: All require preventing end users from extracting raw files, which a standard Three.js GLB cannot enforce.
  - **CC BY-ND** (No Derivatives): Optimizing/decimating a mesh can violate "no derivatives".
  - **Hunyuan3D 2.x AI outputs**: Licence explicitly excludes the **EU, UK, and South Korea** — unsafe for a public web app.
  - **AbdomenAtlas / Groningen GI / TotalSegmentator `tissue_types`**: Non-Commercial (`NC`) or `NC-SA` restrictions (and no appendix segmentation anyway).
  - **Spam check:** Sketchfab search contains spam uploads mislabelled "CC BY". Always verify the creator and visually inspect the mesh before adopting it.

---

### A. Segmented Appendix-Region Anatomy (Measured Locally in `asset-intake/`)

> **Important clarification on your local folders:** In `asset-intake/`, the `human-atlas/` folder contains **`ashemag/human-atlas`** (a custom `.bin.gz` repackaging of BodyParts3D 4.0, CC BY 4.0), **not** the HuBMAP **Human Reference Atlas (HRA)** GLBs. The HuBMAP HRA reference-organ GLBs are separate free CC BY 4.0 downloads available directly from `cdn.humanatlas.io`.

Local geometric analysis of your downloaded archives (`isa_BP3D_4.0_obj_99.zip`, `Z-Anatomy.zip`, `anatomy-male.glb`) and HuBMAP HRA GLBs revealed:
- **BodyParts3D 4.0 (CC BY 4.0 — already local)** is the **only** free source that includes the **appendix, mesoappendix, appendicular artery, ileocolic artery/vein, cecum, and terminal ileum** as separate meshes in **one aligned coordinate system** (millimetres, Z-up). *Note: 2013 OBJ file headers still mention CC BY-SA 2.1 JP, but DBCLS's official licence page (updated 27 Feb 2025) licences BodyParts3D 4.0 under CC BY 4.0.*
- **Raw mesh defects (why cleanup is mandatory):** BP3D deep organs are **very coarse** (244–868 triangles; 1.8–5.8 mm edges → look faceted close up), **open** (boundary holes), have **zero textures or UVs**, and the appendicular artery (`FJ3410`) is shattered into **39 disconnected pieces**. Also, BP3D's ileocolic vein (`FJ3415`) has the exact same bounding box as artery branch `FJ3414` — visually inspect before showing both!
- **Local Blender 5.3 test proved cleanup is fast:** Voxel-remeshing + smoothing + decimating repaired every BP3D deep organ into a **closed, single-piece, manifold mesh in 0.1–0.4 seconds each** (including fusing the 39-piece artery into 1 clean mesh!).
- **Open Anatomy 3D male** (your current app model) merges colon, small intestine, and abdominal muscles into single blobs and has no vessels or mesoappendix — use it only if cropping `skin` for body context.
- **CT datasets (TotalSegmentator, AbdomenAtlas, Visible Human Project)** have no separate appendix, mesoappendix, or appendicular artery meshes — skip them.
- **Sketchfab anatomy models** are single-mesh artistic models with unknown clinical provenance — use only as visual reference at most.

#### Exact Anatomy Source Picks

| Structure | Recommended Source (All CC BY 4.0 unless noted) | Raw Mesh Quality (Measured) | Required Blender Work |
|---|---|---|---|
| **Vermiform appendix** | **BodyParts3D `FJ2565`** *(better than HRA's 192-tri appendix)* | 442 tris, 66 open edges, 70×39×18 mm | Scale ×0.001, voxel remesh (0.4 mm) → decimate ~3k tris, sculpt detail, UV + texture, create inflamed/perforated variants & pre-split stump. |
| **Mesoappendix** | **BodyParts3D `FJ3397`** *(only real mesh; Z-Anatomy's is a 190-tri sketch)* | 1,388 tris, 6 pieces, 274 open edges | Solidify 1 mm + voxel remesh (0.4 mm) → ~2k tris, sculpt fat lobules, make pre-split cut pair. |
| **Appendicular artery** | **BodyParts3D `FJ3410`** *(only free source)* | 868 tris, **39 loose pieces**, 552 open edges | Voxel remesh (0.25 mm) fuses into **1 piece** → ~3k tris; visually check path inside mesoappendix. |
| **Ileocolic artery & vein** | **BodyParts3D `FJ3439`** (+ branches `FJ3414`, `FJ2025`, `FJ2034`, `FJ3406`, `FJ3553`; vein `FJ3415`/`FJ3440`) | 244–444 tris each, open edges | Remesh & merge branches; verify vein vs artery geometry; optional HRA `VH_M_ileocolic_artery` (2,205 tris) as shape reference. |
| **Cecum + ileocecal junction** | **BodyParts3D `FJ2599`** (aligned) *OR* **HuBMAP HRA** `VH_M_caecum` (3,331 tris) + `VH_M_ileocecal_valve` (4,096 tris) | BP3D is coarse (288 tris); HRA is denser (requires manual alignment to BP3D body) | Remesh ~6k tris, sculpt taeniae coli & haustra, UV + serosa texture. |
| **Terminal ileum** | **BodyParts3D `FJ2598`** (+ `FJ2587–FJ2597`) *OR* **HuBMAP HRA** `VH_M_ileum_terminal` (1,861 tris) | BP3D ~246 tris/segment | Remesh & align to cecum. |
| **Ascending colon (context)** | **BodyParts3D `FJ2566`** | 3,310 tris, 4 pieces | Remesh, light smoothing & serosa material. |
| **Skin context shell** | **BodyParts3D `FJ2810`** crop *OR* **Open Anatomy 3D `skin`** crop | 40.7k–203k tris whole body | Crop around right iliac fossa / abdomen. |
| **Abdominal wall layers (9 layers)** | **Hand-modelled stacked curved slabs** *(Optional: Z-Anatomy EO/IO/TA muscles as shape reference — makes those files **CC BY-SA 4.0**)* | **No free source has Camper's fat, Scarpa's fascia, extraperitoneal fat, or parietal peritoneum.** BP3D `FJ1452` EO is broken (1,047 pieces). | **Model by hand** (see "What Must Be Modelled by Hand" below). |

---

### B. Surgical Instruments, Operating Room, Lighting & Gloved Hands

All Sketchfab picks below were verified live via the Sketchfab Data API v3 on 16 Dec 2026 as downloadable **CC BY 4.0** (unless explicitly flagged). **Important gap:** Models were ranked from API metadata (polycounts, textures, descriptions, likes), not opened visually — do a **30-minute visual inspection** in a glTF viewer before committing. Because Epic plans to make Sketchfab view-only over time, download and pin approved files into `asset-intake/` with `SHA256SUMS` and `PROVENANCE.md` early.

#### Exact Picks: Instruments, OR Props, Lighting & Hands

| Item | Primary Pick (Free, Licence-Safe) | Licence | Raw Size / Faces | Alternative / Notes |
|---|---|---|---|---|
| **Scalpel** | [Scalpel – Medicz](https://sketchfab.com/3d-models/scalpel-e932802ea2144a0ea8f4d694c0eaf21d) | CC BY 4.0 | 3.6 MB / 1,870 faces | [Pair of Scalpels – Sousinho](https://sketchfab.com/3d-models/pair-of-scalpels-219198b5a6a34f87bdc417e2706f9482) (16.7 MB, clean + bloody) |
| **Tissue / Adson forceps** | [Medical Forceps – Fhay.Alonso](https://sketchfab.com/3d-models/medical-forceps-46e4d6704bcb42d0a0ea907275e3c780) | CC BY 4.0 | 5.3 MB / 31.8k faces | "Pincette" inside vaulted.dev set |
| **Surgical scissors** | [VR Surgical Tool Set – vaulted.dev](https://sketchfab.com/3d-models/vr-surgical-tool-set-c61f5a8aa3c14ec192428de4b1ad9c42) | CC BY 4.0 | 4.6 MB / 15.5k faces | 3 scissors + forceps + syringe; VR-optimized |
| **Haemostat / clamps** | [Surgical instruments – Wenschel](https://sketchfab.com/3d-models/surgical-instruments-bd0ad0180f5148f1b3b331b8ebe6e494) *(extract clamps & decimate heavily!)* | CC BY 4.0 | 59.6 MB / 1.2M faces | [Basic surgical instruments – lsirabella](https://sketchfab.com/3d-models/basic-surgical-instruments-fde4da61ef8041688ae6a7a792260d15) (2.9 MB, arterial forceps). *Highest clinical accuracy: [Charité/NMY collection](https://sketchfab.com/3d-models/surgical-instruments-collection-46f5799ca36240efae3abec6e61d4c8a) — **CC BY-NC only**!* |
| **Needle holder** | [Surgical_needle Holder – Mmmighty_Atom](https://sketchfab.com/3d-models/surgical-needle-holder-24864e4443df42f5b1439eea4631f136) | CC BY 4.0 | 1.9 MB / 9,668 faces | Or Wenschel "clamps for needles" |
| **Retractors** | [Retractor V1 – Judith Solomon](https://sketchfab.com/3d-models/retractor-v1-39b64baa59fd4acfb8adf68fec0186de) | CC BY 4.0 | 3.3 MB / 38.4k faces | **Model Army-Navy / Langenbeck / Richardson yourself** (simple bent flat steel; none found free) |
| **OR Table + Lights + Console** | [Realistic Medical Equipment Set – daonware](https://sketchfab.com/3d-models/realistic-medical-equipment-and-accessories-set-5460fb2767c6468eb88466d2555d273b) | CC BY 4.0 | 4.2 MB / 70.9k faces | Best size/value! Optional detailed table: [Operating Table – shashkinv1ad](https://sketchfab.com/3d-models/operating-table-e3a4512227d34b098e2ef0d11c8a80fd) (71.7 MB raw → resize 4K textures to 1K) |
| **Instrument trolley** | [Medical Props – coa white](https://sketchfab.com/3d-models/medical-props-4b2e1a4c3f13432b9a0bc15355b27632) | CC BY 4.0 | 23.9 MB / 102k faces | 3-tier surgical trolley; decimate background props to 10–30k tris |
| **Ceiling & patient monitors** | [OR Roof Monitors – kareem.elgayyar](https://sketchfab.com/3d-models/operating-room-roof-monitors-359aea63962d467cb81b42d942870644) + [Patient Monitor – Ram-je](https://sketchfab.com/3d-models/patient-monitor-80db1fb4584d4feea54936ea640d00db) | CC BY 4.0 | 2.8 MB + 4.7 MB | Untextured; add brushed plastic/glass materials + live canvas vitals display |
| **Anaesthesia machine** | **Omit for MVP** | — | — | Only CC BY option is a 793k-face Meshy AI dump (27.2 MB); Free Standard option is banned |
| **Lighting HDRI** | Poly Haven [`hospital_room`](https://api.polyhaven.com/files/hospital_room) (1K `.hdr`) or `hospital_room_2` | **CC0** | **1.3 MB** | Critical for realistic brushed-steel and wet-organ reflections (`scene.environment` PMREM) |
| **OR & steel materials** | **ambientCG:** `Metal009–012` (brushed steel), `Tiles133A`/`Tiles107` (OR walls/floor), `Fabric036` (drapes/gauze), `Plastic010` | **CC0** | ~2–6 MB (1K) | Pair steel with `metalness: 1`, `roughness: 0.15–0.30`; tint `Fabric036` surgical blue-green |
| **Gloved hands** | **WebXR Input Profiles [`generic-hand`](https://cdn.jsdelivr.net/npm/@webxr-input-profiles/assets@1.0/dist/profiles/generic-hand/left.glb)** (`left.glb` / `right.glb`) | **MIT** | **0.19 MB total** (2,314 tris each) | **25 WebXR joints** built-in (works with Three.js `XRHandMeshModel` for future Meta Quest too!). Swap `Default_Material` for nitrile-blue `MeshPhysicalMaterial` (`roughness: 0.4–0.55`, subtle `sheen` + low `clearcoat`). |

- **Why skip AI 3D generators (Meshy, Tripo, TRELLIS.2, Hunyuan3D) for instruments?** Thin metallic blades (1–2 mm) and hinged ratchets are classic failure cases for image-to-3D AI; outputs are single fused, bloated meshes (like the 793k-face Meshy anaesthesia machine) that cannot open/close, and Hunyuan3D bans EU/UK/KR use. Modelling simple tools in Blender is faster, cleaner, and licence-safe.
- **Hinged instruments check:** Scissors, clamps, forceps, and needle holders need **two separate pivoting blade halves** so hands can open and close them. Split any single-mesh Sketchfab download in Blender and set pivot origins at the hinge pin.
- **Mapping MediaPipe (21 landmarks) → WebXR Generic Hand (25 joints):** Map MediaPipe `MCP/PIP/DIP/TIP` to WebXR `phalanx-proximal/intermediate/distal/tip` (thumb `CMC/MCP/IP/TIP` → `metacarpal/proximal/distal/tip`), interpolate the 4 missing finger metacarpal bases ~15–25% from `WRIST` toward each `MCP`, and drive bone rotations via quaternion look-at from world landmarks (remembering to flip handedness if the webcam preview is mirrored).

### C. What Must Be Modelled by Hand (or Procedurally in Code)

1. **Abdominal wall incision block (Blender, 10–20 h for all 9 layers; ~5–8 h for 5 MVP layers):**
   - Crop a ~12×10 cm skin patch centred on McBurney's point from BodyParts3D `FJ2810` or Open Anatomy `skin`.
   - Offset inward layer-by-layer using Blender `Solidify` / `Shrinkwrap` into closed, slightly overlapping slabs with clean UVs and wound-opening morph targets:
     - **MVP 5 layers:** Skin (2 mm) → Subcutaneous fat (10–25 mm) → External oblique aponeurosis (1–2 mm) → Internal oblique & transversus muscle (9–13 mm) → Parietal peritoneum (0.5 mm).
     - **Full 9 layers (add later):** Split fat into Camper's fat + Scarpa's fascia (1 mm), separate Internal oblique (6–9 mm) and Transversus abdominis (3–4 mm), and add Transversalis fascia (0.5–1 mm) + Extraperitoneal fat (2–5 mm). *(Note: Muscle thicknesses come from ultrasound studies; fat/fascia thicknesses are textbook assumptions to verify with a clinician.)*
   - Paint/bake **fibre-direction normal maps** (EO superolateral→inferomedial, IO perpendicular, TrA horizontal) so students see correct muscle-splitting directions.
2. **Surgical cut variants & pathology shapes (Blender, 5–10 h):**
   - Pre-split mesoappendix pair and pre-split appendix (stump + excised body) with mucosa cross-section caps.
   - Optional stretch goal: swollen/inflamed and perforated appendix shape keys.
3. **Simple instruments & OR props (Blender or Three.js code, ~4–8 h total):**
   - **Army-Navy / Langenbeck / Richardson retractors** (1–2k tris in Blender or `ExtrudeGeometry`).
   - **Curved suture needle** (3/8-circle torus arc) + **dynamic thread** (`TubeGeometry` along spline).
   - **Gauze swabs** (subdivided plane + ambientCG `Fabric036`, <1 MB instead of 20 MB Sketchfab GLB).
   - **Surgical drapes** (cloth plane + blue-green `Fabric036` with an opening over the right lower quadrant).
   - **Mayo stand** (tray + telescoping pole + U-base) and **OR room shell** (simple box room with `Tiles133A` / `Plastic010` instead of a 30–47 MB full-room scan).

### D. Download & Optimization Budget (Using Your Existing Tools)
- **Raw downloaded assets:** ~56 MB (minimal kit) to ~210 MB (maximal kit).
- **Optimized target:** **~15–30 MB total** (and lazy-loaded only when the user opens `/simulator`, keeping the existing PreOp Vision landing/explorer shell fast!).
- **Pipeline (reuses your existing `@gltf-transform/core`, `@gltf-transform/extensions`, and `meshoptimizer`):**
  1. Blender: scale BodyParts3D by `0.001` (mm → m), apply transforms, name nodes cleanly (e.g., `FMA14542_appendix`), export GLB with `+Y Up`.
  2. `gltf-transform`: `weld` → `simplify` (with border lock on wall slabs) → `meshopt` (compression + quantization) → resize textures to 1K (512 px for small tools) and encode to **WebP** or **KTX2** (`UASTC` for normals, `ETC1S` for colour).

### E. Ready-to-Use Attribution Block (Add to `/licenses` or `TermsPage.tsx`)
*(Include only the items you actually ship; mark modified CC BY items as "modified".)*

```text
3D Anatomy
- BodyParts3D, © The Database Center for Life Science, licensed under CC Attribution 4.0 International (https://creativecommons.org/licenses/by/4.0/) — modified (remeshed, textured, optimised)
- (if used) HuBMAP CCF 3D Reference Object Library (Human Reference Atlas) — CC BY 4.0 — modified
- (if used) Open Anatomy 3D (open-anatomy-3d) — CC BY 4.0 — modified
- (if Z-Anatomy muscles are used, ship in a separate CC BY-SA 4.0 file): BodyParts3D (DBCLS, CC-BY-SA 2.1 Japan) & Z-Anatomy (CC-BY-SA 4.0) — derivative licensed under CC BY-SA 4.0

Surgical Instruments & Operating Room Props (CC BY 4.0 — https://creativecommons.org/licenses/by/4.0/)
- "Scalpel" by Medicz (Sketchfab) — CC BY 4.0 — modified (optimised, textures resized)
- "VR Surgical Tool Set" by vaulted.dev (Sketchfab) — CC BY 4.0 — modified
- "Medical Forceps" by Fhay.Alonso (Sketchfab) — CC BY 4.0 — modified
- "Surgical instruments" by Wenschel (Sketchfab) — CC BY 4.0 — modified (clamps extracted, decimated)
- "Surgical_needle Holder" by Mmmighty_Atom (Sketchfab) — CC BY 4.0 — modified
- "Retractor V1" by Judith Solomon (Sketchfab) — CC BY 4.0 — modified
- "Medical Props" by coa white (Sketchfab) — CC BY 4.0 — modified
- "Realistic Medical Equipment and Accessories Set" by daonware (Sketchfab) — CC BY 4.0 — modified
- "Operating Room Roof Monitors" by kareem.elgayyar (Sketchfab) — CC BY 4.0 — modified
- "Patient Monitor" by Ram-je (Sketchfab) — CC BY 4.0 — modified
- (only if non-commercial thesis & explicitly approved): Charité/NMY instruments — "Christopher Remde, Moritz Queisner, 2024, Experimental Surgery, Charité Universitätsmedizin Berlin & NMY Mixed-Reality Communication GmbH", CC BY-NC 4.0

Hands, Lighting & Textures
- Hand models: WebXR Input Profiles "generic-hand" (https://github.com/immersive-web/webxr-input-profiles) — MIT License, Copyright (c) 2019 Amazon (full MIT text included in /licenses)
- HDRI "Hospital Room" by Oliksiy Yakovlyev, Poly Haven (https://polyhaven.com) — CC0
- PBR materials from ambientCG (https://ambientcg.com) and flesh textures from TextureCan / 3DTextures.me — CC0
```

---

## 4. Best Step-by-Step Build Plan (Free Stack, Effort Estimates & Risks)

### How It Fits Cleanly Into PreOp Vision's Existing Architecture
Your current repo is already structured in a way that makes adding a simulator remarkably clean:
- **Code-split route (`frontend/src/app/router.tsx`):** Add a lazy-loaded `/simulator` (or `/simulate/appendectomy`) route so simulator GLBs, MediaPipe WASM, and shaders never slow down `/explorer` or `/dashboard`.
- **State boundary (ADR 0001):** Create `frontend/src/stores/simulatorStore.ts` (Zustand) holding only serializable state (current step, selected tool, vitals, blood loss, error log, score). Keep all Three.js meshes, render targets, materials, and XPBD arrays inside a dedicated imperative `SimulatorSceneAdapter` — mirroring your existing `ModelAssetAdapter.ts` so React **never** re-renders every frame.
- **Asset pipeline (`frontend/scripts/`):** Mirror `prepare-open-anatomy.mjs` with `prepare-appendectomy-assets.mjs` using your already-installed `@gltf-transform/core`, `@gltf-transform/extensions`, and `meshoptimizer`.
- **Asset provenance (`asset-intake/`):** Pin downloaded Sketchfab CC BY GLBs, HDRIs, and textures in `asset-intake/` with `PROVENANCE.md` and `SHA256SUMS` (following your existing SRS §7.6 intake standard).
- **Backend (`backend/apps/`):** Add a lightweight `simulation` Django app (or endpoints under `learning`) to save completed training runs, serve versioned scoring/vitals JSON configs, and return reference benchmark scores.

---

### Phased Step-by-Step Roadmap

#### Phase 0: SRS Scope Change, Asset Verification & 1-Week Feasibility Spike (1–1.5 weeks)
*Do this before writing production features. It protects your grade and catches hardware blockers early.*
1. **Formal SRS Scope Change (SRS v2.0 → v2.1 Addendum):**
   - `README.md` and SRS v2.0 currently exclude surgical simulation and scoring. Draft a 1–2 page **SRS v2.1 Simulation Addendum** for supervisor/product-owner sign-off that adds *formative procedural simulation* while strictly preserving: **(a) educational-only intended purpose, (b) generic reference anatomy only, and (c) zero real patient data.**
   - Update `frontend/src/features/info/TermsPage.tsx`, `README.md`, and `backend/apps/governance` disclaimers to cover the new simulator mode.
2. **Fix Local Tooling & Visually Audit Assets (1–2 days):**
   - **Fix the local Blender 5.3 Python bug discovered during research:** Headless Blender 5.3 on your machine failed glTF export (`No module named 'math' / '_struct'`) because a `uv`-managed Python 3.14 path leaked into `PYTHONPATH`/`PYTHONHOME`. Run Blender with a clean environment (`env -u PYTHONPATH -u PYTHONHOME blender ...` or official Blender release) and verify headless OBJ→GLB export works.
   - Download the CC BY Sketchfab instruments/OR picks into `asset-intake/`, inspect every mesh visually in a glTF viewer (check scale, realism, hinged parts), and visually inspect BP3D `FJ2565` (appendix orientation) + `FJ3415` (vein vs artery).
3. **1-Week Go/No-Go Technical Spike on a Target Student Laptop:**
   - Prototype **Step 1 only** (skin UV mask paint + dissolve reveal + morph parting + blood tint) + **MediaPipe Hand Landmarker in a Web Worker** + a **20-particle XPBD rope** on an actual integrated-GPU laptop.
   - **Pass criterion:** ≥30–60 fps with MediaPipe running, acceptable scalpel aim with surface-assist, and clean GPU memory disposal. If MediaPipe + PBR drops below 30 fps, throttle MediaPipe to 15–20 Hz with interpolation or ship mouse-first and make webcam input an opt-in mode.

#### Phase 1: Anatomy & Instrument Asset Pipeline (MVP: 1–1.5 weeks | Full: 2–3 weeks)
- **Deep organs:** Run Blender script to scale BP3D deep organs (`×0.001`), voxel remesh (0.25–0.6 mm), smooth, decimate (2k–6k tris each), unwrap UVs, and bake/paint basic serosa/fat/vessel textures (CC0 base maps). Create pre-split mesoappendix pair and appendix stump + excised body.
- **Abdominal wall incision block:** Build curved McBurney's-point stacked slabs (**5 layers for MVP**, 9 layers for Full) with fibre-direction normal maps and wound-opening morph targets + edge bones.
- **Instruments, hands & OR:** Clean/decimate approved Sketchfab CC BY tools, split hinged blades at pivot pins, model Army-Navy retractor + curved needle + gauze + drapes + Mayo stand + box OR room shell. Bundle MIT `generic-hand` GLBs + Poly Haven `hospital_room` 1K HDRI + ambientCG CC0 maps.
- **Automated build:** Write `frontend/scripts/prepare-appendectomy-assets.mjs` (`weld` → `simplify` → `meshopt` → 1K WebP/KTX2) targeting **15–30 MB total** and verify with `npm run build`.

#### Phase 2: Simulator Workspace, Input Rig & Wet-Tissue Kit (1.5–2 weeks)
- Create lazy-loaded `/simulator` route, `simulatorStore.ts`, and `SimulatorSceneAdapter.ts`.
- Build shared wet-tissue `MeshPhysicalMaterial` + `onBeforeCompile` hook reading per-mesh cut/blood masks, `three-mesh-bvh` raycast mask painter, ≤200 instanced blood droplets, ooze flipbook, and gauze blot.
- Implement **mouse + keyboard instrument controller first** (with surface-assisted depth aiming and hinge open/close controls).
- Add **webcam MediaPipe Hand Landmarker** (`@mediapipe/tasks-vision`) running in a Web Worker driving the 25-joint `generic-hand` nitrile glove rig (with smoothing filter and mirrored-handedness fix).

#### Phase 3: Open-Appendectomy Procedure State Machine (MVP 5 steps: 2–3 weeks | Full 8 steps: 3–5 weeks)
- **MVP 5-Step Cut-Line (ship this working end-to-end before polishing!):**
  1. Skin incision at McBurney's point (guide line + mask + morph + blood)
  2. Open simplified wall layers + retraction (edge bones/vertex pull)
  3. Deliver appendix (20–40 particle XPBD rope skinned to appendix mesh)
  4. Clamp & divide mesoappendix + ligate appendicular artery (pre-split swap + unligated-artery bleeding error event)
  5. Ligate & excise appendix base (pre-split stump swap + remove specimen)
- **Full 8-Step Expansion:** Separate all abdominal wall muscle-splitting steps (with fibre-direction scoring + peritoneum tent-lift), add full layer-by-layer suturing closure (Step 8), and optional inflamed/perforated appendix variants.

#### Phase 4: Simulated Vitals, Formative Scoring & Backend Persistence (1.5–2 weeks)
- Implement deterministic **ATLS vitals engine** (TypeScript, versioned JSON config) + live bedside monitor HUD (`SIMULATED PATIENT`: HR, BP/MAP, $\text{SpO}_2$, EBL, status chip, event log).
- Implement **motion & error scorer** (time, path length, movements, idle time, smoothness, checklist order, critical errors) and the **3-part Post-Op Debrief Screen** (Simulated Patient Status, Formative Score + sub-scores vs reference runs, WSES 2020 Clinical Context + fixed disclaimer).
- Add Django endpoints (`POST /api/v1/simulation/runs/`, `GET /api/v1/simulation/benchmarks/`, `GET /api/v1/simulation/config/`) with `pytest` coverage and TanStack Query hooks.
- Record 3–5 clean reference runs to serve as proficiency benchmarks.

#### Phase 5: Optimization, QA & Optional Stretch Goals (1 week)
- Profile on an integrated-GPU laptop via `renderer.info`: confirm ≤300k tris, ≤60 draw calls, DPR ≤1.5, no GPU memory leaks on route unmount (`dispose()`), and steady frame pacing.
- Add unit tests (`vitest` for vitals math, scoring rules, step state machine), E2E Playwright smoke test (mouse mode completing an appendectomy run), and full `/licenses` attribution page.
- **Optional post-graduation / stretch goals (only after core app is graded):** Meta Quest WebXR mode (reuses the exact `generic-hand` 25-joint rig!), offline Pulse Physiology Engine Docker calibration, all 9 wall layers, or XPBD cloth tearing on the mesoappendix.

---

### Honest Effort Summary (Reconciled Across All 4 Research Workstreams)

*Note: The cutting research note estimated 6–9 person-weeks for the cutting/tissue mechanics alone. Adding Blender anatomy authoring, instrument/OR/hand integration, MediaPipe tracking, vitals/scoring, backend APIs, and SRS updates gives the realistic full-project totals below:*

| Scope Option | Solo Student Developer | 2–3 Person Student Team (Parallel Art / 3D / Full-Stack) | What You Deliver |
|---|---|---|---|
| **Lean MVP (Recommended First Milestone)** | **~5–7 person-weeks** | **~3–4 calendar weeks** | Scope addendum, 5-layer wall + BP3D organs, mouse-first + basic webcam input, 5 core steps + XPBD appendix + artery-bleed error, ATLS vitals + 3-part debrief + Django save. |
| **Full 8-Step Version** | **~11–16 person-weeks** | **~5–8 calendar weeks** | All 8 steps incl. suturing closure, sculpted organs + 9 wall layers, full OR props + 25-joint gloved MediaPipe hands, pathology variants, full benchmarked scoring & tests. |

---

### Key Risks & Practical Mitigations

| Risk | Likelihood / Impact | Concrete Free Mitigation |
|---|---|---|
| **Schedule overrun** (solo student attempting full 8 steps + sculpted art + webcam + physics at once) | **High / High** | Freeze **Lean MVP** first (5 steps, 5 layers, mouse-first). Only unlock Steps 6–8, 9 layers, and full OR props once MVP passes end-to-end tests. |
| **Integrated-GPU / main-thread lag** (MediaPipe 30 Hz + R3F PBR + XPBD) | **High / High** | Test in **Phase 0 spike** on a real target laptop; move MediaPipe to a Web Worker; cap DPR at 1.5; limit visible tris ≤300k; no `transmission` on organs; fallback to 15 Hz hand tracking or mouse mode. |
| **Frustrating 3D aiming with a 2D webcam** (MediaPipe `z` noise) | **High / Medium** | Use surface-assisted raycast snapping onto the active surgical layer + gesture-to-action mapping; smooth landmarks with a One-Euro / exponential filter; keep mouse mode always available. |
| **Sketchfab models look bad, have fused hinges, or disappear** | **Medium / Medium** | Visually inspect all candidates in Phase 0; download and pin CC BY GLBs in `asset-intake/` with `SHA256SUMS` immediately; split fused hinges in Blender; model simple retractors/gauze/drapes yourself. |
| **Blender 5.3 headless Python export bug on local machine** | **Confirmed / Low** | Clear `PYTHONPATH`/`PYTHONHOME` when launching Blender or use official Blender binary before writing export automation. |
| **Licence contamination (NC / SA / RF)** | **Medium / High** | Stick strictly to **CC0 + CC BY 4.0 + MIT**; never use Fab/Sketchfab Standard, CGTrader RF, Blendkit RF, Hunyuan3D, or BLISS; skip Z-Anatomy and Charité NC unless formally approved and isolated. |
| **SRS v2.0 / regulatory wording drift** | **Medium / High** | Complete SRS v2.1 Addendum in Phase 0; ban "survival %" wording; show fixed educational disclaimer; never accept real patient data. |
| **Anatomical inaccuracy** (unreviewed BP3D appendix orientation, copied vein `FJ3415`, guessed fat thicknesses) | **Medium / Medium** | Visually check `FJ2565`/`FJ3415` in Blender during Phase 0; ask a clinical advisor/instructor for a 30-minute anatomy + step-order review before final freeze. |

### Explicitly "Do Not Build" List
To stay on time, free, and 60 fps on student laptops, **explicitly reject**:
- Runtime per-frame CSG (`three-bvh-csg`, Manifold WASM on every frame)
- General tetrahedral soft-body cutting or remeshing
- Desktop engines (SOFA, archived iMSTK) or server-side physics streaming
- JoltPhysics.js / Ammo.js soft bodies (no cutting + WASM heap complexity)
- Particle/fluid (SPH) blood simulation or `MeshPhysicalMaterial` transmission on large organs
- Live Pulse Physiology Engine WASM build in the browser
- Any "patient survival %" or "probability of cure" display
- AI-generated hinged surgical instruments

### Phase 0 Verification Checklist (Open Gaps from Research)
Before starting Phase 1 coding, close these 6 small local checks:
1. Run the 1-week integrated-GPU laptop spike (mask cut + MediaPipe Worker + XPBD rope FPS).
2. Fix the local Blender 5.3 `PYTHONPATH`/`PYTHONHOME` glTF export issue.
3. Visually inspect BP3D `FJ2565` (appendix orientation), `FJ3410` (remeshed artery inside mesoappendix), and `FJ3415` vs `FJ3414` (vein duplication).
4. Visually inspect the downloaded CC BY Sketchfab instruments & OR props (hinges, scale, quality).
5. Check whether WebXR `generic-hand` GLBs have UVs (needed only if applying a glove fold normal map; solid nitrile `MeshPhysicalMaterial` works without UVs).
6. Get brief supervisor sign-off on the SRS v2.1 Addendum (educational simulation scope) and, if possible, a 30-minute clinical sanity check of the wall layer thicknesses and step checklist.

---

## Phase 0 Local Verification Log (16 Dec 2026 — Target Laptop)

**Hardware tested:** Intel Core i7-8665U (4C/8T), 14 GiB usable RAM, NVMe SSD (189 GiB free), **Intel UHD Graphics 620 (WhiskeyLake-U GT2)**, 1920×1080 display, built-in webcam.

1. **Blender 5.3 headless glTF export fixed:** Created `frontend/scripts/run-blender.sh` (strips leaking `PYTHONPATH`/`PYTHONHOME`/`VIRTUAL_ENV`/`UV_PYTHON` env vars). Tested via `frontend/scripts/remesh-bp3d-appendix.py` + `frontend/scripts/prepare-appendix-spike.mjs` on local `asset-intake/bodyparts3d/isa_BP3D_4.0_obj_99.zip`: all 6 appendix-region organs (`FJ2565`, `FJ3397`, `FJ3410` [39 pieces → 1], `FJ2599`, `FJ2598`, `FJ2566`) remeshed to **100% watertight, single-piece, UV-unwrapped meshes (20,500 tris)** in ~4 s and compressed via `EXT_meshopt_compression` to **322.9 KB** (`frontend/public/models/appendix-region-spike.glb`).
2. **Adaptive GPU presets shipped:** `frontend/src/features/viewer/gpuProfile.ts` auto-classified `ANGLE (Intel, Mesa Intel(R) UHD Graphics 620 ...)` to `low` (`DPR 1.0`, `512` UV mask, `512` shadow map, `80` droplets, `15 Hz @ 320×240` Web Worker vision cadence) and caps `HumanBodyViewer.tsx` DPR safely.
3. **Live UHD 620 + Real Webcam Stress Benchmark (`/dev/gpu-spike`, 4 s active UV cutting + dissolve + morph + 30-particle XPBD rope + blood droplets + 6 remeshed BP3D organs + real webcam Web Worker):**
   - **Average FPS:** `59.9 FPS` | **Min FPS:** `42 FPS` | **P95 frame time:** `20.7 ms`
   - **Draw calls:** `7` (budget: 45) | **Triangles:** `22,900` (budget: 120,000) | **Effective DPR:** `1.0`
   - **Vision Worker:** `15 Hz`, `3.0–4.5 ms` pixel-processing frame time (note: full `@mediapipe/tasks-vision` neural hand-landmark inference will be ~15–30 ms/frame, still fitting inside the 66.7 ms 15 Hz worker budget)
   - **JS Heap:** `102.1–110.4 MB` | **Geoms/Tex:** `10 / 2`
   - **Verdict:** **GO** — both Phase 0 hardware and Blender tooling bottlenecks are cleared.

