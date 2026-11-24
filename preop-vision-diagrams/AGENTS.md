# AGENTS.md — PreOp Vision

Read this file and `docs/architecture/*` before writing any code. The SRS v2.0 and the Software Testing Plan are the source of truth; requirement IDs (FR-, NFR-, ASSET-, AC-, TC-) must be cited in commits and PRs.

## Product in one line
A browser-based study workspace for reviewing GENERIC human anatomy, organ by organ, before a procedure. Educational only. Not a simulator. Not patient-specific.

## Stack (do not change without an ADR)
- Backend: Django + Django REST Framework + PostgreSQL. Optional Celery/Redis for manifest validation only.
- Frontend: React + TypeScript + Vite. Three.js + React Three Fiber + Drei. ONE of Zustand / Redux Toolkit.
- Assets: GLB / glTF 2.0 from S3-compatible storage + CDN.
- Tests: Pytest, Vitest, React Testing Library, Playwright.

## Diagrams (read in order)
1. `01-scope-boundary.md` — what is in / out of scope
2. `02-architecture.md` — containers and data flow
3. `03-data-model.md` — entities and versioning
4. `04-frontend-state.md` — components and single source of truth
5. `05-capability-gating.md` — when a 3D control is allowed
6. `06-state-machines.md` — content lifecycle, tour runner, model load
7. `07-sequences.md` — study profile, progress, notes, asset intake
8. `08-screen-flow.md` — screens, routes, APIs, roles

## ALWAYS
- Route every selection through one `setSelected(anatomyId)` action.
- Read 3D capabilities only from the model manifest.
- Disable unsupported controls with a visible reason; keep text content readable.
- Snapshot viewer state before a preset or tour; restore it exactly on revert/exit.
- Scope `/users/me/*` to the authenticated user server-side.
- Enforce publish/alter permissions server-side and write an AuditEvent.
- Pin profiles, tours and presets to an exact immutable model version.
- Show "Not provided in this content set" for missing content (FR-012).
- Show the educational-use notice in the workspace and on Surgical anatomy sections.
- Dispose GPU resources on model replace/unmount; cap device pixel ratio.
- Externalise UI strings; meet keyboard access and WCAG 2.2 AA contrast.
- Write tests mapped to the TC-xx cases before marking a feature done (§13.3).

## NEVER
- Build surgical practice, simulation, scoring, cutting, instruments, haptics.
- Accept MRI/CT/US/DICOM or any image upload; store patient data.
- Add AI diagnosis or surgical recommendations.
- Infer anatomy IDs or capabilities from mesh names or external filenames.
- Fake an operation on a fused/unmapped mesh.
- Assign an anatomy ID when an unmapped mesh is clicked.
- Store Three.js objects in global state or re-render React every frame.
- Accept a user ID from the client for `/users/me/*` resources.
- Render notes as HTML or allow >5,000 characters.
- Log passwords, tokens, note text or search input.
- Serve GLB files through Django workers.
- Mutate published content in place — create a new version.
- Build UI that only looks like it works ("a decorative control without a working state transition is not accepted").

## Open decisions — ask, do not guess
D-01 guest access · D-02 model package/licence · D-03 launch systems · D-04 launch organs · D-06 clinical reviewer · D-07 reference device · D-08 hosting/CDN · scope of "Learning Resources" screen · Admin console UI.

## Build order (SRS §14 + feasibility gates §12.2)
0 Asset audit (Gate A) → 1 Platform foundation → 2 3D viewer (Gate B, D) → 3 Catalogue → 4 Component controls → 5 Organ study MVP (Gates C, E) → 6 QA & release.
