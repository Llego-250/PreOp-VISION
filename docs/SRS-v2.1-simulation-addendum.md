# PreOp Vision — SRS v2.1 Scope-Change Addendum: Educational Surgical Training Simulator

- **Document status:** Proposed Addendum to SRS v2.0 (for Supervisor / Product-Owner sign-off)
- **Date:** 16 December 2026
- **Scope change:** Adds a lazy-loaded, educational **Browser Surgical Training Simulator** (starting with **Open Appendectomy**) to PreOp Vision while preserving all SRS v2.0 non-clinical safety boundaries.

---

## 1. Intended Purpose & Regulatory Boundary (Unchanged Core Guarantee)

PreOp Vision remains **strictly educational training software on generic reference anatomy**:

- **Intended purpose:** Help healthcare students learn surgical anatomy, canonical procedure step order, instrument choice, and recognition of intraoperative complications in a safe, fictional scenario.
- **Zero real patient data:** No patient identifiers, clinical parameters (age, ASA, labs, DICOM/CT uploads), or individual treatment records may be entered or stored (preserves SRS v2.0 NFR-008 and §2.2).
- **No prognosis or survival probabilities:** The simulator **must never** output a "patient survival %", "chance of cure", or clinical prediction. Under IMDRF (N10), US FDA (*Policy for Device Software Functions*, educational exclusion), and EU MDR (Art. 2(1) / MDCG 2019-11 Rev.1), educational simulation without individual patient data is **not** a medical device. Outputs are explicitly labelled `SIMULATED PATIENT — EDUCATIONAL SCENARIO` and `Formative Training Score`.

## 2. Functional Additions (SIM-001 to SIM-007)

| ID | Requirement |
|---|---|
| **SIM-001** | **Lazy-loaded workspace route (`/simulator`):** Mounted inside the authenticated shell without increasing initial bundle cost for `/dashboard` or `/explorer` (NFR-001). |
| **SIM-002** | **Open Appendectomy 8-step state machine:** Skin incision at McBurney's point → opening abdominal wall layers → wound retraction → appendix delivery (XPBD soft rope) → clamping & dividing mesoappendix → ligating appendicular artery → ligating & dividing appendix base (simple ligation per WSES 2020 Statement 4.11) → layered closure, plus gauze blotting and optional pre-op prophylactic antibiotic checklist item (WSES 2020 Statement 7.1). |
| **SIM-003** | **Authored real-time tissue cutting & wet rendering:** UV-space cut/blood mask painting, dissolve reveal, Blender morph-target wound parting, pre-split organ swaps, instanced blood droplets, and wet `MeshPhysicalMaterial` tuned for integrated student laptop GPUs (auto-detected via `gpuProfile.ts`: DPR 1.0, ≤120k tris, ≤45 draw calls on Intel UHD 620). |
| **SIM-004** | **Dual input (mouse/keyboard primary, webcam opt-in):** The whole procedure can be completed with the mouse, or with the keyboard alone (tool hotkeys 1–8 plus the "Operate on a structure" buttons). Optional webcam hand tracking runs MediaPipe Hand Landmarker in a dedicated module Web Worker (`handTracking/handTracker.worker.ts`), so inference never runs on the render thread. The page sends at most `mediaPipeFps` camera frames per second (15 on the low tier), one frame in flight at a time. The tracked hand aims the active instrument and operates with a pinch. Low-tier GPUs use MediaPipe's CPU delegate so the GPU stays with the 3D scene. Measured results are in §4. |
| **SIM-005** | **Deterministic simulated vitals monitor:** Browser-side ATLS Haemorrhage Class I–IV blood-loss model (5 L reference blood volume, first-order lag on HR/SBP/DBP/MAP, near-normal SpO2 until critical shock, live event log). |
| **SIM-006** | **3-part honest post-op debrief:** (1) Categorical Simulated Patient Status + peak EBL, (2) Formative Training Score (0–100 + Heidelberg 5 sub-scores: Safety, Procedure, Efficiency, Dexterity, Outcome + timestamped error list vs reference benchmarks), (3) Separated, cited WSES 2020 population complication rates + mandatory educational disclaimer. |
| **SIM-007** | **Private run persistence (`/api/v1/users/me/simulation-runs/` & `/api/v1/simulation/config/`):** Stores completed formative runs per authenticated user (`CASCADE` delete on account deletion, SRS §11.3) and serves versioned scoring/vitals rules from Django. |

## 3. Architecture & Asset Licensing Guardrails

- **State boundary (ADR 0001):** `simulatorStore.ts` holds serializable UI/procedure/vitals state only; Three.js scene objects, UV canvases, instanced pools, and XPBD arrays live inside an imperative `SimulatorSceneAdapter` and are disposed on unmount.
- **Asset licensing:** All simulator 3D models and textures must be **CC0**, **MIT**, or **CC BY 4.0** (BodyParts3D 4.0 deep organs + original procedural instruments/wall layers/OR props). Fab/Sketchfab Standard/Free Standard, Royalty-Free anti-extraction licences, and Hunyuan3D 2.x are prohibited. All attributions appear in `TermsPage.tsx`.

## 4. SIM-004 Measurement (16 December 2026)

- **Set-up:** Intel Core i7-8665U with UHD 620; Chromium headless using the real GPU (ANGLE on OpenGL); Chromium's fake camera (a test pattern, so no hand is found and palm detection runs on every frame); low-tier preset (320×240, 15 Hz target, CPU delegate); 10-second windows; script `frontend/scripts/measure-webcam-worker.mjs` (Playwright).
- **Baseline:** the same page with webcam off renders at **44.9 fps**.

| | Render rate | Frame gap p95 | Long tasks in 10 s | Inference per frame | Tracking rate |
|---|---|---|---|---|---|
| Before: MediaPipe on the main thread | 25.8 fps | 83 ms | 120 (8.3 s) | 53–101 ms | up to 15 Hz |
| After: MediaPipe in the Web Worker | 51 fps | 33 ms | 4 (0.2 s) | 184 ms (p95 211 ms) | 4.9 Hz |
| Worker with the GPU delegate (rejected) | 27.6 fps | 67 ms | 12 (1.3 s) | 85 ms | 8.6 Hz |

- **Under heavy background CPU load** (load average 13–15 on 8 threads; two alternating runs each), the main-thread version fell to **4.2–4.6 fps**, with long tasks filling about 9.7 s of every 10 s. The worker version held **33–37 fps**.
- **Conclusion:** the worker removes hand inference from the render thread, which roughly doubles the frame rate and removes almost all long tasks.
- **Open issue — tracking rate:** on this laptop the CPU-delegate tracking rate is 3.7–4.9 Hz, below the 15 Hz target, because inference in the worker is slower than on the main thread. The cause is not yet profiled; candidates are the ES-module WASM build and converting the ImageBitmap inside the worker. The GPU delegate is faster but halves the render rate on the UHD 620, so it stays limited to the balanced and high tiers.
- **Regression test:** `frontend/e2e/simulator.spec.ts` ("webcam mode runs hand tracking in a Web Worker and keeps rendering") checks that the worker starts and answers, and that the page keeps rendering.
