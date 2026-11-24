# PreOp Vision — Frontend

A browser workspace for studying generic human anatomy in 3D, one organ at a time (SRS v2.0). It is educational only: no simulation, no scoring, and no patient data.

**Stack:** React 19, TypeScript, Vite, Three.js with React Three Fiber and Drei, Zustand plus TanStack Query (see [ADR 0001](../docs/adr/0001-frontend-state-management.md)), React Router, react-i18next, Zod, MSW, Vitest with React Testing Library, and Playwright.

## Quick start

```bash
cd frontend
npm install
npm run dev            # http://localhost:5173, served by the in-browser mock API
```

Sign in with the demo account `learner@example.org` / `preop-demo-2026`, or create an account.

| Script | Purpose |
|---|---|
| `npm run dev` | Dev server. Mocking is on via `.env.development` (`VITE_API_MOCKING=enabled`). |
| `VITE_API_MOCKING=disabled VITE_API_PROXY=http://localhost:8000 npm run dev` | Dev server against the Django API. |
| `npm run build` | Typecheck and production build. MSW and the mock data are excluded. |
| `npm test` | Unit, component and contract tests (Vitest). |
| `npm run test:e2e` | Playwright journey and responsive tests. Use `PW_CHROMIUM_PATH=…` to reuse an installed Chromium. |
| `npm run lint` / `npm run typecheck` | ESLint (including jsx-a11y and react-hooks) / TypeScript. |
| `npm run model:placeholder` | Regenerates the placeholder GLB and its manifest. |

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

The client matches `/backend` as it is today:
- **Auth:** `auth/login|register|logout|token/refresh`, plus `users/me` and `users/me/change-password`.
- **Errors:** the `{error: {code, message, details}}` envelope and its stable codes.
- **Lists:** DRF page pagination.
- **Catalogue:** `anatomy/systems|structures|tree`.
- **Manifests:** `models/{id}/manifest` in `build_manifest_document()` shape.

**JWT storage (§11.2).** The access token is kept in memory only. The refresh token goes in `sessionStorage`, or `localStorage` when "Keep me signed in" is ticked. Refreshes are rotated and single-flight, and the refresh token is revoked on sign-out.

Recommended backend follow-up: issue the refresh token as an HttpOnly cookie.

### Endpoints the backend still needs

These are mocked in `src/mocks/handlers.ts`, and their schemas are in `src/api/schemas.ts`.

- **SRS §8.3 (not built yet):**
  - `GET /study-profiles`, `GET /study-profiles/{id}`
  - `GET /tours?structure=`, `GET /tours/{id}`
  - `GET|PUT /users/me/study-progress[/{profile_id}]`
  - `GET|POST|DELETE /users/me/bookmarks`
  - `GET|POST|PATCH|DELETE /users/me/notes`
- **Proposed, needed by the accepted mockups but not defined in the SRS:**
  - `GET|DELETE /users/me/activity` (history)
  - `GET /users/me/study-time?range=week`
  - `GET /users/me/recommendations`
  - `GET /learning-resources`
  - `GET /anatomy/terms?structure=`
  - `content_set_version` in `/meta`
  - An active-sessions endpoint
  - Allowed values for `default_view_preference`

## Placeholders and open decisions

- **3D model (D-02).** `public/models/fullbody-ref-v3.2.glb` is generated stylised geometry, not anatomy. It has 37 mapped components and 15 visibility groups, so every control has something real to act on. To swap in the licensed asset, publish its manifest; no code change is needed. Meshopt decoding is bundled. Add a Draco decoder if the approved asset needs it.
- **Organ images.** `src/assets/anatomy/*.png` are the supplied renders. Organs without art fall back to an icon.
- **Clinical content (D-06).** The mock study content is demo text and is **not clinically reviewed**. The reviewer shows as `[Clinical reviewer]`.
- **Not built.**
  - The admin console has no design yet.
  - Guest access follows D-01 (off by default).
