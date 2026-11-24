# PreOp Vision — Frontend

A browser workspace for studying generic human anatomy in 3D, one organ at a time (SRS v2.0). It is educational only: no simulation, no scoring, and no patient data.

**Stack:** React 19, TypeScript, Vite, Three.js with React Three Fiber and Drei, Zustand plus TanStack Query (see [ADR 0001](../docs/adr/0001-frontend-state-management.md)), React Router, react-i18next, Zod, MSW, Vitest with React Testing Library, and Playwright.

## Quick start

```bash
cd frontend
npm install
npm run dev            # http://localhost:5173, proxied to the live Django API at http://127.0.0.1:8000
```

To run standalone without the Django backend (in-browser MSW mock API):

```bash
npm run dev:mock
```

Sign in with the demo account `learner@example.org` / `preop-demo-2026` (seeded by `python manage.py seed_preop_data`), or create an account.

| Script | Purpose |
|---|---|
| `npm run dev` | Dev server connected to the live Django backend via Vite proxy (`VITE_API_MOCKING=disabled`, `VITE_API_PROXY=http://127.0.0.1:8000`). |
| `npm run dev:mock` | Dev server using the in-browser MSW mock API (`VITE_API_MOCKING=enabled`). |
| `npm run build` | Typecheck and production build. MSW and the mock data are excluded. |
| `npm test` | Unit, component and contract tests (Vitest). |
| `npm run test:e2e` | Playwright journey and responsive tests against the mock API. Use `PW_CHROMIUM_PATH=…` to reuse an installed Chromium. |
| `npm run test:e2e:live` | Playwright journey and responsive tests against the live Django API (`E2E_LIVE_BACKEND=1`). |
| `npm run lint` / `npm run typecheck` | ESLint (including jsx-a11y and react-hooks) / TypeScript. |
| `npm run model:open-anatomy` | Rebuilds the Open Anatomy 3D GLB (materials) and resolves preset cameras from mesh bounds. |

## Screens and routes

| Mockup | Route | Notes |
|---|---|---|
| Landing Page | `/` | Public. |
| Login / Sign UP | `/signin`, `/signup` | JWT auth against `apps/accounts`. |
| Dashboard | `/dashboard` | Continue studying, weekly study time, coverage by system, educator recommendations. |
| Digestive system | `/explorer` | Workspace **body** view: notch, information panel, viewer, structure tree. |
| section.board | `/explorer?view=organ&profile=…` | **3D organ viewer**: layers, presets, guided tour. |
| Study guide | `/explorer?view=guide&profile=…&section=…` | **Anatomy details**: 13 sections, linked chips, notes. |
| Explorer (Liver) | `/study/:profileId` | Organ overview. |
| Library | `/library?q=…` | Search and filters, kept in the URL. |
| Learn | `/learn` | Not defined in the SRS; built from the accepted mockup. |
| Bookmarks | `/bookmarks?tab=bookmarks\|notes\|history` | |
| Profile | `/settings` | |

The three workspace views are states of **one route** with **one mounted viewer**, so switching views never reloads the model or resets the camera (FR-001, FR-026).

## Source layout

```
src/
  api/          HTTP client (JWT refresh, error envelope, snake↔camel), Zod schemas, endpoints, query hooks
  app/          router, providers, paths, config
  components/   ui/ (neumorphic design system), layout/ (shell, top nav, global search), icons/
  features/
    viewer/     HumanBodyViewer, ModelAssetAdapter, CameraRig, Hotspots, capability gating
    explorer/   workspace page; body/ organ/ guide/ panels; status notch; drawers
    study/      organ overview, section renderer, structure chips
    auth, landing, dashboard, library, learn, bookmarks, settings
  stores/       AnatomyStore, StudyStore (Zustand)
  mocks/        MSW handlers and demo content (dev and tests only)
  i18n/         every UI string, one namespace per feature (NFR-014)
  styles/       design tokens and global CSS
```

## How the key SRS rules are implemented

- **One selection (FR-008/021, AC-02).** All selection goes through `useAnatomyStore.setSelected(id, source)`. The notch, panels, tree, guide and viewer all read that one value.
- **Capability gating (§2.4, FR-023/024/034/035).** `features/viewer/capabilities.ts` reads capabilities only from the manifest. Disabled controls stay focusable (`aria-disabled`) and expose their reason through a tooltip and `aria-describedby`. Clicking an unmapped opaque mesh never assigns an ID.
- **Three.js isolation (§9.3/9.4).** `ModelAssetAdapter` owns every scene object, applies store changes imperatively, and disposes GPU resources. Rendering is on demand and device pixel ratio is capped at 1.75.
- **Presets and tours (FR-040–042).** The first preset or tour snapshots the viewer; revert or exit restores it exactly, including from a disabled-3D tour step.
- **Content governance.** Missing content shows "Not provided in this content set" (FR-012). Surgical anatomy shows the reviewer, date, version and educational notice (FR-046). Content pinned to another model version keeps its text and disables 3D with a reason (FR-047).
- **Notes (FR-044/045).** Plain text only (never rendered as HTML), 5,000-character limit, with the patient-data warning shown in the editor.
- **Accessibility and layout (NFR-006, §4.3).**
  - Contrast: text colours are checked to WCAG 2.2 AA.
  - Keyboard: the structure tree is an ARIA tree with roving focus, and search is an ARIA combobox.
  - Layout: three columns at 1280 px and wider; side panels become drawers below 1280 px; one column below 768 px.

## Backend alignment

The frontend is integrated end-to-end with `/backend` over `/api/v1/` (proxied by Vite in development):
- **Meta & health:** `GET /health/`, `GET /api/v1/meta/` (including `content_set_version`).
- **Auth & profile:** `auth/login`, `auth/register`, `auth/logout`, `auth/token/refresh`, `users/me`, `users/me/change-password`.
- **Errors & pagination:** unified `{error: {code, message, details}}` envelope with stable SRS §8.4 codes and DRF page pagination.
- **Catalogue:** `anatomy/systems`, `anatomy/structures`, `anatomy/structures/{id}`, `anatomy/tree`, `anatomy/terms`.
- **Manifests:** `models/{id}/manifest` (referencing the GLB under `/models/`, served directly by Vite/CDN, never streamed by Django).
- **Organ study & tours:** `study-profiles`, `study-profiles/{id}`, `tours`, `tours/{id}`, `learning-resources`.
- **Learner workspace (`/users/me/*`):** `study-progress`, `study-progress/{profile_id}`, `bookmarks`, `notes`, `activity`, `study-time`, `recommendations`.

**JWT storage (§11.2).** The access token is kept in memory only. The refresh token goes in `sessionStorage`, or `localStorage` when "Keep me signed in" is ticked. Refreshes are rotated and single-flight, and the refresh token is revoked on sign-out.

Recommended backend follow-up: issue the refresh token as an HttpOnly cookie and add an active-sessions listing endpoint.

## Placeholders and open decisions

- **3D model (D-02).** The only model is **Open Anatomy 3D · male** (`open-anatomy-3d-male` v0.1.0-pv2, CC BY 4.0). The generated placeholder has been removed. Every view uses it: the body view, the organ viewer and the study guide; all study profiles and tours are pinned to that exact version (ASSET-010).
  - **What's mapped:** 28 catalogue structures. Organs are whole meshes, so liver lobes, the portal vein, the hepatic arteries, the bile ducts and the plexuses are text-only. Layers and tour steps say "not separately modelled" for those rather than faking them.
  - **Single source:**
    - Mapping: `backend/apps/assets/data/open_anatomy_3d_male.json`.
    - Study 3D content (presets, liver layers and hotspots): `backend/apps/study/data/open_anatomy_study_3d.json`.
  - **Rebuilding:**
    1. Run `npm run model:open-anatomy`. It rebuilds the GLB from `asset-intake/open-anatomy-3d/`, fills in the checksum and bounds, computes preset cameras from mesh bounds, and mirrors both files into `src/mocks/data/`.
    2. Run `python manage.py seed_preop_data`, or `register_open_anatomy_model [--dev-publish]`.
    3. Any change to the GLB or its mapping needs a new `model_version`; published versions are immutable.
  - **FR-047:** if a profile pins an unpublished version, the viewer falls back to the latest version and disables 3D with a reason.
- **Organ images.** `src/assets/anatomy/*.png` are the supplied renders. Organs without art fall back to an icon.
- **Clinical content (D-06).** The mock study content is demo text and is **not clinically reviewed**. The reviewer shows as `[Clinical reviewer]`.
- **Not built.**
  - The admin console has no design yet.
  - Guest access follows D-01 (off by default).
