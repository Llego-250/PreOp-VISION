# PreOp Vision

An educational 3D anatomy study workspace and formative surgical training simulator (open appendectomy) for healthcare students and clinicians using generic reference anatomy only (SRS v2.0 + [SRS v2.1 Simulation Addendum](docs/SRS-v2.1-simulation-addendum.md)). Educational use only — no clinical decision support, no real patient survival predictions, and no patient data.

## Architecture

- **[backend/](backend/README.md)** — Django 5.2 + Django REST Framework + SimpleJWT + PostgreSQL (8 modular apps: `common`, `accounts`, `governance`, `anatomy`, `assets`, `study`, `learning`, `simulation`).
- **[frontend/](frontend/README.md)** — React 19 + TypeScript + Vite + Three.js / React Three Fiber + Zustand + TanStack Query + Zod.
- **3D reference assets** — `frontend/public/models/fullbody-ref-v3.2.glb` (explorer anatomy) and `frontend/public/models/appendectomy-field-v1.glb` (remeshed BodyParts3D 4.0 appendix-region organs + 5-layer McBurney abdominal wall stack), served directly by Vite/CDN rather than streamed through Django workers.

## Running Backend + Frontend Together

### 1. Start the Django Backend (`http://127.0.0.1:8000`)

```bash
cd backend
cp -n .env.example .env
# Edit .env with your PostgreSQL credentials (or omit DATABASE_URL/POSTGRES_* for local SQLite dev)
.venv/bin/python manage.py migrate
.venv/bin/python manage.py seed_preop_data
.venv/bin/python manage.py runserver 127.0.0.1:8000
```

### 2. Start the Frontend (`http://localhost:5173`)

In a second terminal:

```bash
cd frontend
npm install
npm run dev
```

Vite automatically proxies `/api/*` and `/health/*` to `http://127.0.0.1:8000` (configured in `frontend/.env.development` and `frontend/vite.config.ts`). To run the frontend standalone with in-browser MSW mocks instead, use `npm run dev:mock`.

## Seeded Demo Credentials

| Role | Email | Password |
|---|---|---|
| Learner (default demo) | `learner@example.org` | `preop-demo-2026` |
| Learner (local) | `learner@preop.local` | `PreOpVision!2026` |
| Clinician | `clinician@preop.local` | `PreOpVision!2026` |
| Educator | `educator@preop.local` | `PreOpVision!2026` |
| Content Admin | `content.admin@preop.local` | `PreOpVision!2026` |
| System Admin | `system.admin@preop.local` | `PreOpVision!2026` |

## Verification Commands

```bash
# Backend checks & test suite
cd backend
.venv/bin/python manage.py check
.venv/bin/pytest --cov=apps
.venv/bin/ruff check .

# Frontend checks & test suite
cd frontend
npm run typecheck
npm run lint
npm test
npm run build

# Spike GPU
cd /home/Llego/Documents/course/ST/Final/PreOp-VISION/frontend
npm run dev:mock
```