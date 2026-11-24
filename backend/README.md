# PreOp Vision — Backend API (Django + DRF)

Educational 3D Human Anatomy Study Workspace backend built with **Django 5.2**, **Django REST Framework**, **PostgreSQL**, **drf-spectacular (OpenAPI 3.0)**, and **Pytest** using Test-Driven Development (TDD).

> **Educational-use boundary (SRS §1.3, §2.2):** PreOp Vision is an educational anatomy study tool using generic reference anatomy. It is **not** a surgical simulator, patient-specific planning platform, medical device, or clinical imaging/DICOM system.

## Modular Architecture

```
backend/
├── config/                  # Settings (base, development, testing, production) & root URLs
├── apps/
│   ├── common/              # Normative SRS constants, unified error handler, pagination, log redaction, seed command
│   ├── accounts/            # Custom UUID User, 5 RBAC roles/permissions, JWT+Session auth, 5-attempt lockout
│   ├── governance/          # Content lifecycle state machine, ContentReview, immutable AuditEvent
│   ├── anatomy/             # AnatomySystem, immutable-ID AnatomyStructure + versions, relations, synonym search, tree
│   ├── assets/              # ModelAsset, ModelComponent, VisibilityGroup, manifest validator (ASSET-001..010)
│   ├── study/               # OrganStudyProfile (13 ordered sections), ViewPreset, unscored GuidedTour, compatibility
│   └── learning/            # /users/me progress, coverage math, bookmarks, private plain-text notes, educator views
├── docs/adr/                # Architecture Decision Records
└── tests/                   # Unit & integration pytest suite traced to FR/ASSET/AC/TC IDs
```

## Quick Start

### 1. Environment & Dependencies

```bash
cd backend
cp .env.example .env

# Using uv (recommended)
uv sync --python 3.12

# Or using standard venv + pip
python3.12 -m venv .venv
.venv/bin/pip install -r requirements.txt
```

### 2. Database Migrations & Reference Seed Data

Set `POSTGRES_DB`, `POSTGRES_USER`, `POSTGRES_PASSWORD`, `POSTGRES_HOST`, and `POSTGRES_PORT` in `.env` for PostgreSQL (recommended per SRS §8.1), or leave `POSTGRES_DB` unset for local SQLite development.

```bash
.venv/bin/python manage.py migrate
.venv/bin/python manage.py seed_preop_data
```

### 3. Run Development Server & OpenAPI Docs

```bash
.venv/bin/python manage.py runserver
```

- Health check: `GET /health/`
- Workspace notices & feature flags: `GET /api/v1/meta/`
- OpenAPI 3.0 schema: `GET /api/v1/schema/`
- Swagger UI: `GET /api/v1/docs/`
- ReDoc: `GET /api/v1/redoc/`

### 4. Run Test Suite, Coverage & Linter

```bash
# Full pytest suite with coverage gate (>= 80% per Software Testing Plan §3)
.venv/bin/pytest --cov=apps --cov-report=term-missing

# Lint check
.venv/bin/ruff check apps config tests
```

## API Endpoint Summary (SRS §8.3)

| Area | Method | Endpoint | Access |
|---|---|---|---|
| System | `GET` | `/health/`, `/api/v1/meta/`, `/api/v1/schema/`, `/api/v1/docs/` | Public |
| Auth | `POST` | `/api/v1/auth/register/`, `/login/`, `/logout/`, `/token/refresh/` | Public / Authenticated |
| Profile | `GET/PATCH/DELETE` | `/api/v1/users/me/`, `POST /api/v1/users/me/change-password/` | Authenticated (self) |
| Anatomy | `GET` | `/api/v1/anatomy/systems`, `/structures`, `/structures/{id}`, `/tree` | Auth (or Guest if D-01 enabled) |
| 3D Models | `GET` | `/api/v1/models/`, `/api/v1/models/{id}/manifest`, `/resolve-mesh` | Auth (or Guest if D-01 enabled) |
| Study | `GET` | `/api/v1/study-profiles`, `/study-profiles/{id}`, `/tours`, `/tours/{id}` | Auth (or Guest if D-01 enabled) |
| Learning | `GET/PUT` | `/api/v1/users/me/study-progress`, `/study-progress/{profile_id}` | Authenticated (self) |
| Learning | `GET/POST/DELETE` | `/api/v1/users/me/bookmarks`, `/bookmarks/{id}` | Authenticated (self) |
| Learning | `GET/POST/PATCH/DELETE` | `/api/v1/users/me/notes`, `/notes/{id}`, `GET /notes/export` | Authenticated (self) |
| Learning | `GET` | `/api/v1/users/me/dashboard` | Authenticated (self) |
| Educator | `GET/POST` | `/api/v1/educator/recommendations/`, `GET /learners/coverage/` | Educator |
| Content Admin | `GET/POST/PUT/PATCH` | `/api/v1/admin/anatomy/*`, `/models/*`, `/study-profiles/*`, `/tours/*`, `/view-presets/`, `/reviews/` | Content Admin |
| System Admin | `GET/PUT/POST` | `/api/v1/admin/users/`, `/users/{id}/roles/`, `/users/{id}/unlock/`, `/audit-events/` | System Admin |
