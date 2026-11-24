# Mock API (MSW)

Serves the `/api/v1` contract in the browser (dev) and in Vitest until the Django
API implements every endpoint. Enabled by `VITE_API_MOCKING=enabled` (see `.env.development`).

- **Demo sign-in:** `learner@example.org` / `preop-demo-2026`
- **Reset data:** run `localStorage.removeItem('pv.mockdb.v1')` in the console, then reload.
- **Content is demo content, not clinically reviewed.** The reviewer placeholder
  `[Clinical reviewer]` stays until decision D-06 names a reviewer.
- `data/manifest.open-anatomy-3d-male.json` and `data/study3d.open-anatomy.json` are written by
  `npm run model:open-anatomy` from the backend's authored mapping and study 3D content, so mock and
  live mode serve the same Open Anatomy 3D model (CC BY 4.0), presets and layers.
