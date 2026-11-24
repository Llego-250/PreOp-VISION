# ADR 0001 — Frontend shared state: Zustand + TanStack Query

- **Status:** Accepted
- **Date:** 24 Nov 2026
- **Requirements:** SRS §9.1 ("choose one shared-state library … and document the decision"), §9.3, §9.4, FR-021, NFR-003

## Context

The workspace has to keep one selected anatomy ID in sync across the 3D viewer, information panel, structure tree, study guide and status notch within 300 ms (FR-021, NFR-003). It also has to snapshot and restore viewer state for presets and tours (FR-042). Three.js objects must never sit in serialisable global state, and React must not re-render on every animation frame (§9.4).

The SRS lets us pick one of Zustand, Redux Toolkit or React Context.

## Decision

1. **Zustand** holds client and UI state:
   - `stores/anatomyStore.ts` (`AnatomyStore`) holds the selected ID, model identity and capability index, load state, visibility, isolation, opacity and camera pose. All selection goes through one action, `setSelected(id, source)`.
   - `stores/studyStore.ts` (`StudyStore`) holds the open profile, active section, applied preset, tour step and the pre-study snapshot.
2. **TanStack Query** holds server state: catalogue, manifests, profiles, tours, progress, bookmarks and notes. Mutations update optimistically, which keeps NFR-003 fast.
3. **`ModelAssetAdapter`** is the only place Three.js objects live. It subscribes to the Zustand store outside React (`store.subscribe`) and applies changes to materials imperatively, so React never re-renders per frame.

## Why Zustand and not Redux Toolkit or Context

- **Selectors without providers.** The R3F canvas and the DOM panels read the same store, and components re-render only for the slice they select. Context would re-render every consumer on each change.
- **Subscription outside React.** The adapter and camera rig react to store changes without rendering, which §9.4 needs.
- **Small surface.** About 1 kB, with typed actions and no boilerplate, which suits a small team. Redux Toolkit adds ceremony without a benefit we need here.
- **Server cache stays separate.** TanStack Query handles caching, retries and invalidation, so no hand-written server cache lives in Zustand.

## Consequences

- Only serialisable data goes into the stores. Code review checks for `Object3D`, `Mesh` and `Material` types in `stores/`.
- Snapshot and restore are pure store operations, unit-tested in `stores/stores.test.ts` (TC-16, TC-17).
- Changing library later needs a new ADR (AGENTS.md: "do not change without an ADR").
