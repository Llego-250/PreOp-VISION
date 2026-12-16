# PreOp Vision — Master Software Testing Plan

> **Educational anatomy study tool · Generic reference anatomy · Not for patient-specific planning**

---

## Document Control

| Field | Value |
|---|---|
| **Product** | PreOp Vision — 3D Human Anatomy Study Workspace |
| **Document Title** | Master Software Testing Plan |
| **Document ID** | `PV-STP-2.0` |
| **Version / Date** | `2.0` / 24 November 2026 |
| **Status** | Pre-Execution Baseline (all execution statuses initialized to `Not run`) |
| **Baseline References** | PreOp Vision SRS v2.0 (24 Nov 2026); Architecture Diagrams `01`–`08`; ADR `0001`; UI Design Baseline (12 core screens + 2 public info pages) |
| **Standards Alignment** | IEEE 829-2008 (Software and System Test Documentation) & ISO/IEC/IEEE 29119-3 |
| **Audience** | Test Lead, QA Testers, Backend & Frontend/3D Engineers, Clinical Reviewer, Product Owner, System Administrators |
| **Normative Terms** | `SHALL` = mandatory · `SHOULD` = recommended · `MAY` = optional |

### Revision History

| Version | Date | Author | Summary of Changes |
|---|---|---|---|
| `1.0` | 24 Nov 2026 | `@WB` | Initial 9-page testing plan covering 7 sections and 24 core test cases (`TC-01`–`TC-24`). |
| `2.0` | 24 Nov 2026 | QA / Test Engineering | Full IEEE 829 / ISO 29119-3 upgrade: aligned stack (`Vitest` replacing Jest, `open-anatomy-3d-male v0.1.0-pv2` 28-structure model, `Porta hepatis region` preset, mapped-vs-text-only `TC-11`/`TC-13` correction); resolved schedule date & phase-overlap contradictions; added exact browser matrix (§3.3), Suspension & Resumption Criteria, Severity vs. Priority matrix, Defect Lifecycle, RBAC verification matrix, complete 100% Requirement Traceability Matrix (`47 FR`, `10 ASSET`, `14 NFR`, `14 AC`, `5 Gates`), and expanded detailed test suite (`TC-01`–`TC-42`). |

### Approval & Sign-Off

| Role | Name | Decision | Signature / Date |
|---|---|---|---|
| **Test Lead** | *(Assigned Test Lead)* | Pending | |
| **Backend Engineering Lead** | *(Assigned Backend Lead)* | Pending | |
| **Frontend / 3D Lead** | *(Assigned Frontend Lead)* | Pending | |
| **Clinical Reviewer** | *(Appointed Clinical Reviewer — D-06)* | Pending | |
| **Product Owner** | *(Product Owner)* | Pending | |

---

## Table of Contents

1. [Introduction & Test Objectives](#1-introduction--test-objectives)
2. [Scope: Features to Be Tested & Excluded](#2-scope-features-to-be-tested--excluded)
3. [Test Strategy, Levels & Approach](#3-test-strategy-levels--approach)
4. [Test Environment, Browser Matrix, Hardware & Test Data](#4-test-environment-browser-matrix-hardware--test-data)
5. [Pass/Fail, Entry, Exit, Suspension & Resumption Criteria](#5-passfail-entry-exit-suspension--resumption-criteria)
6. [Comprehensive Test Case Specification (`TC-01`–`TC-42`)](#6-comprehensive-test-case-specification-tc-01tc-42)
7. [Requirement Traceability Matrix (RTM)](#7-requirement-traceability-matrix-rtm)
8. [Test Schedule & Milestones](#8-test-schedule--milestones)
9. [Roles, Responsibilities & Communication](#9-roles-responsibilities--communication)
10. [Defect Management, Triage & Quality Metrics](#10-defect-management-triage--quality-metrics)
11. [Risk Management & Mitigation Plan](#11-risk-management--mitigation-plan)
12. [Test Deliverables & Configuration Management](#12-test-deliverables--configuration-management)
- [Appendix A — Role-Based Access Control (RBAC) Verification Matrix](#appendix-a--role-based-access-control-rbac-verification-matrix)
- [Appendix B — Pre-Execution Readiness Checklist](#appendix-b--pre-execution-readiness-checklist)

---

## 1. Introduction & Test Objectives

### 1.1 Purpose & Testing Window
This Master Software Testing Plan (`PV-STP-2.0`) defines the verification scope, strategy, environment, deterministic test data, criteria, schedule, roles, defect workflow, risk mitigations, and complete traceable test case suite for **PreOp Vision v2.0**.

Execution spans **seven working days**, from **Thursday 26 November 2026 to Friday 4 December 2026** (excluding the Saturday 28 – Sunday 29 November weekend), concluding with the Final Test Summary Report on Friday 4 December 2026. Because this document is a pre-execution baseline, every test case status is initialized to `Not run`.

### 1.2 Product Under Test
**PreOp Vision** is a browser-based educational workspace for studying generic human anatomy in 3D, one organ at a time, prior to a procedure.

- **Backend (`backend/`):** Python 3.12, Django 5.2, Django REST Framework 3.18, SimpleJWT 5.5 (with token rotation and refresh blacklist), `django-filter`, `drf-spectacular` (OpenAPI 3.0), and PostgreSQL, organized across seven modular apps: `common`, `accounts`, `governance`, `anatomy`, `assets`, `study`, and `learning`.
- **Frontend (`frontend/`):** React 19, TypeScript 6, Vite 8, Three.js 0.187, React Three Fiber 9, Drei 10, Zustand 5 + TanStack Query 5 (per ADR `0001`), React Router 8, Zod 4, and `react-i18next`.
- **3D Reference Asset:** `open-anatomy-3d-male` (`v0.1.0-pv2`, CC BY 4.0, 8.55 MB / 8,548,068 bytes, SHA-256 checksummed, 28 mapped anatomical structures across 18 visibility groups), delivered statically from Vite/CDN rather than streamed through Django workers.

### 1.3 Primary Test Objectives
1. Verify **100% compliance** with all mandatory SRS v2.0 requirements: 47 Functional Requirements (`FR-001`–`FR-047`), 10 Asset Ingestion Requirements (`ASSET-001`–`ASSET-010`), 14 Non-Functional Requirements (`NFR-001`–`NFR-014`), 14 Release Acceptance Criteria (`AC-01`–`AC-14`), and 5 Feasibility Gates (`Gate A`–`Gate E`).
2. Confirm that **single-source-of-truth selection synchronization** holds across the 3D viewer, left information panel, right structure tree, organ study guide, and contextual status notch within `<= 300 ms` locally (`FR-004`, `FR-021`, `NFR-003`).
3. Confirm strict **manifest-driven capability gating** (`§2.4`, `§7.3`, `FR-023`–`FR-024`, `FR-034`–`FR-035`): never infer anatomy IDs or capabilities from mesh names, and disable unmapped 3D controls with an accessible reason while keeping text content readable.
4. Enforce **security, privacy, and RBAC boundaries** across all five SRS roles (`§3.1`, `FR-044`–`FR-045`, `AC-10`, `AC-11`, `NFR-007`, `NFR-008`, `NFR-011`, `§11.3`).
5. Validate **non-functional quality budgets**: TTI `<= 3 s`, model interactive `<= 10 s` (p95 on 50 Mbps, GLB `<= 80 MB`), rendering `>= 30 FPS` at 1080p with zero GPU memory leaks, WCAG 2.2 AA accessibility, responsive breakpoints (`1440 / 1024 / 375 px`), and cross-browser WebGL2 parity.
6. Prove that **educational-use safety boundaries** hold unconditionally and that every excluded SRS §2.2 capability is absent from the production build, API schema, and database models (`AC-01`, `AC-13`, `TC-24`).

> **Safety & Educational-Use Boundary (SRS §1.3):** PreOp Vision is an educational anatomy study tool using generic reference anatomy. It is not a surgical simulator, surgical navigation system, patient-specific planning platform, or medical device. Generic reference models must never be presented as an individual patient's anatomy, and no real patient health information (PHI) may be entered or stored anywhere in the application or test environment.

### 1.4 Reference Documents
- PreOp Vision Software Requirements Specification, Version 2.0 (24 November 2026) — `PreOp_Vision_SRS_v1.0.pdf`
- Architecture & State Specifications (`preop-vision-diagrams/architecture/01`–`08`)
- ADR `0001` — Frontend State Management (`docs/adr/0001-frontend-state-management.md`)
- PreOp Vision UI Design Baseline (`PreOp _ image UI/` — 12 application screens + public `/help` and `/terms` pages)
- Testing Plan Assignment Brief
- IEEE Std 829-2008 & ISO/IEC/IEEE 29119-3 Software Testing Standards

---

## 2. Scope: Features to Be Tested & Excluded

### 2.1 Test Items & Application Route Coverage Matrix

| # | UI Design Screen | Application Route | Primary Verification Scope | Notes |
|---|---|---|---|---|
| 1 | Landing Page | `/` | Public marketing shell, educational-use notice, no out-of-scope claims | Public |
| 2 | Sign In | `/signin` | JWT login, 5-attempt lockout (`HTTP 423`), safe `next` redirect | Public-only |
| 3 | Sign Up | `/signup` | Registration, password policy, terms consent, admin self-assign block | Public-only |
| 4 | Dashboard | `/dashboard` | Continue studying, weekly study time, per-system coverage, educator recommendations | Authenticated |
| 5 | Digestive System / Body Explorer | `/explorer` | Intact 3D reference model, top nav, notch, info panel, structure tree | **Single persistent route** (FR-001) |
| 6 | 3D Organ Viewer (`section.board`) | `/explorer?view=organ&profile=…` | Layer controls, hide/isolate/opacity, view presets, 8-step guided tour | Same `/explorer` route (model preserved) |
| 7 | Anatomy Details (`Study guide`) | `/explorer?view=guide&profile=…&section=…` | 13 ordered study sections, linked 3D chips, reviewed toggles, private notes | Same `/explorer` route (model preserved) |
| 8 | Organ Overview (`Explorer — Liver`) | `/study/:profileId` | Organ metadata, review date/version, 13-section outline, coverage & version banner | Authenticated |
| 9 | Search & Library | `/library?q=…` | Name/synonym/system search, published-only filter, URL-persisted query | Authenticated |
| 10 | Learning Resources | `/learn` | Resource filtering, glossary terms, deep links to 3D tours/explorer | Built from mockup; PO scope confirmation tracked in Appendix B |
| 11 | Bookmarks & History | `/bookmarks?tab=bookmarks\|notes\|history` | Private bookmarks, plain-text notes (`<= 5,000 chars`), study history | Authenticated (self-scoped) |
| 12 | Profile & Settings | `/settings` | Profile edit, password change, preferences, confirmed account deletion | Authenticated |
| 13 | Help & Support *(Public Info)* | `/help` | Accessible signed in or out, keyboard/navigation help | Public |
| 14 | Terms, Privacy & Credits *(Public Info)* | `/terms` | Educational-use terms, privacy notice, CC BY 4.0 Open Anatomy 3D attribution | Public (`ASSET-002`) |
| — | Admin Console *(API-Only Scope)* | `/api/v1/admin/*` | Content lifecycle, review/publish/retire, asset intake, user unlock/roles, audit logs | Admin UI not yet designed; 100% verified via REST API tests |

### 2.2 In-Scope Functional & Technical Areas

| Area | In-Scope Capabilities | Primary Test Cases |
|---|---|---|
| **Accounts, Auth & RBAC** | Sign up, sign in, sign out, JWT refresh rotation & revocation, 5-attempt lockout (15 min) + System Admin unlock, 5 SRS roles, Educator coverage view, confirmed account deletion & cascading note removal | `TC-01`, `TC-02`, `TC-25`, `TC-26`, `TC-27` |
| **Workspace, Catalogue & Search** | Single-route Explorer, top nav & status notch (`<= 300 ms`), independent panel collapse, 4-level hierarchy (`region → system → group → structure`), search by name/synonym/system, published-only filtering, related structures, FR-012 fallback | `TC-03`–`TC-07`, `TC-28`, `TC-29` |
| **3D Viewer & Resilience** | Default full-body framing, orbit/zoom/pan/fullscreen/reset, visual highlight, Restore Full Body, manifest-only hit testing, unmapped mesh rejection, loading progress, mid-load error/retry, WebGL2 unavailable fallback | `TC-08`–`TC-10`, `TC-30`, `TC-31` |
| **Capability-Gated Component Controls** | Per-component hide/show, group-based isolate/restore, opacity (`10–100%`, step `<= 10%`, default `100%`), multi-mesh atomic operations, disabled controls with tooltip reasons for text-only & fused-mesh assets | `TC-11`–`TC-13`, `TC-32` |
| **Organ Study Profiles & Guided Tours** | `"Study this organ"` entry points, 13 fixed sections (§6.2), linked 3D vs text-only structure chips, one-action apply/revert View Presets, unscored ordered Guided Tours with state restoration, reviewed marks & coverage math (`8/13 = 62%`) | `TC-14`–`TC-18` |
| **Personal Study Data & Governance** | Self-scoped `/users/me/*` bookmarks & notes (IDOR prevention), plain-text `<= 5,000` char & XSS enforcement, PII warning, Surgical Anatomy review metadata & notice, model-version incompatibility gating, Draft→InReview→Approved→Published→Retired lifecycle & `AuditEvent` logs | `TC-19`–`TC-21`, `TC-33` |
| **3D Asset Ingestion & Validation** | Provenance & checksum capture (`ASSET-001`), licensing & attribution (`ASSET-002`/`003`), visual/geometry QA (`ASSET-004`), manifest node/capability validation (`ASSET-005`–`007`), GLB optimization/Meshopt parity (`ASSET-008`/`009`), immutable version pinning (`ASSET-010`) | `TC-34` |
| **Non-Functional Quality** | Performance SLAs (`NFR-001`–`004`), GPU DPR tiering & memory disposal (`R-08`), responsive breakpoints (`§4.3`), exact browser matrix (`§3.3`), WCAG 2.2 AA & keyboard accessibility (`NFR-006`), OWASP security (`NFR-007`), log redaction (`NFR-011`), backup/restore & CDN delivery (`NFR-005`/`010`/`012`/`013`), i18n (`NFR-014`) | `TC-22`, `TC-23`, `TC-35`–`TC-41` |
| **Compliance & UAT** | Verification of zero out-of-scope features (`§2.2`), educational-use notices (`AC-13`), Clinical Reviewer sign-off, 3–5 user guided UAT walkthroughs (`Gates A–E`) | `TC-24`, `TC-42` |

### 2.3 Out-of-Scope Features (Negative Boundary Verification)
Per SRS §2.2, the following capabilities are **explicitly excluded** from PreOp Vision v2.0. Testing verifies solely that **none** of them appear in the production UI, routes, API endpoints, OpenAPI schema, or database models (`TC-24`, `AC-01`):
1. Surgical practice, operation rehearsal, procedural simulation, or scored quizzes/exams.
2. Tissue cutting, suturing, cautery, bleeding, tearing, or deformable-organ physics. *(Note: the development-only route `/dev/gpu-spike` is gated by `import.meta.env.DEV` and is verified absent from production builds.)*
3. Surgical instrument placement, haptic/force-feedback hardware, robotics, or OR integration.
4. MRI, CT, ultrasound, or DICOM upload, processing, or segmentation.
5. Patient-specific reconstruction, EHR/patient records, PACS integration, or clinical data exchange.
6. AI diagnosis, automated segmentation, or clinical/surgical recommendations.
7. Intraoperative navigation, patient registration, or instrument tracking.
8. Any claim implying a generic reference model represents an individual patient's anatomy.
9. Multi-user collaborative manipulation of a single live 3D scene.

### 2.4 Capability-Gating & Asset-Dependent Testing Rule (SRS §2.4 & §7.3)
The active reference asset (`open-anatomy-3d-male v0.1.0-pv2`) contains **28 independently mapped whole-organ structures** across **18 visibility groups**. Sub-organ structures and fine vessels/nerves not separately segmented in this GLB (including liver lobes, hepatic portal vein, proper hepatic artery, bile ducts, and hepatic plexus) are explicitly modeled as **text-only**. Component-control tests (`TC-11`, `TC-12`) target verified mapped components (e.g., `liver`, `gallbladder`, `stomach`, `inferior-vena-cava`, `aorta`), while unmapped structures and `fused_body_ref v1.1.0` verify strict capability gating (`TC-13`).

---

## 3. Test Strategy, Levels & Approach

### 3.1 Risk-Based, Feature-Slice Overlapping Strategy
Testing progresses bottom-up across eight levels from isolated unit verification to user acceptance. To fit the seven-working-day window without compromising quality gates, **level gating operates per feature slice and build rather than stalling the whole calendar**:
- **CI Merge Gate:** Automated unit tests (`pytest` with `>= 80%` backend coverage gate + `Vitest`) and static analysis (`ruff`, `tsc`, `eslint` with `jsx-a11y`) **must pass before any build deploys to the staging test server**.
- **Controlled 1-Day Overlap:** Once a feature slice passes unit and API contract checks, System (`TC-01`–`TC-34`), 3D/Visual, and Non-Functional tracks overlap by one working day.
- **Priority-First Execution:** High-priority test cases execute first at every level so all critical risk findings are surfaced by **Wednesday 2 December 2026**, leaving Thursday–Friday for UAT, fix verification, and full regression.

### 3.2 Test Levels Matrix

| Level | Test Scope | Approach | Tools & Frameworks | Target / Gate |
|---|---|---|---|---|
| **1. Unit** | Django models, domain services, validators, RBAC permissions, log filters; React components, Zustand stores (`AnatomyStore`, `StudyStore`), `ModelAssetAdapter`, capability gating, coverage math, GPU tier classifier | Automated TDD suite authored by developers; runs on every PR/push | `pytest 9.1.1`, `pytest-django 4.8`, `pytest-cov 5.0`, `factory-boy`, `ruff`; `Vitest 5.1.0`, React Testing Library, `jsdom`, `TypeScript 6`, `ESLint + jsx-a11y` | `>= 80%` backend line coverage (`fail_under = 80`), `100%` pass |
| **2. Integration & Contract** | REST API endpoints (`/api/v1/*`), DB constraints & transactions, OpenAPI 3.0 schema parity, frontend Zod schema & MSW contracts, viewer ↔ info panel ↔ tree ↔ guide ↔ notch sync, manifest loading | Automated DRF `APIClient` + Vitest/MSW contract tests + live backend integration checks | `pytest + DRF APIClient`, `Vitest + MSW 3.0.4 + Zod 4`, OpenAPI schema validator | `100%` API & contract pass |
| **3. Asset Ingestion & Governance QA** | Asset provenance, licensing, SHA-256 integrity, Blender geometry/laterality audit, manifest-to-GLB node validation, Meshopt parity, content review lifecycle & `AuditEvent` trail | Automated manifest/GLB tests + structured manual asset QA checklist | `register_open_anatomy_model`, `prepare-open-anatomy.mjs`, Blender inspection, `pytest` asset suite | `100%` `ASSET-001`–`010` compliance |
| **4. System (Functional & E2E)** | Complete user journeys across all 12+2 pages (`TC-01`–`TC-34`), auth/lockout, search, study profiles, tours, bookmarks/notes, negative/failure scenarios | Automated Playwright E2E specs (mock & `E2E_LIVE_BACKEND=1`) + scripted manual & exploratory sessions | `Playwright 1.65.0`, manual execution sheet | `100%` High-priority pass; `>= 95%` overall |
| **5. 3D & Visual Regression** | Model framing, selection highlight, hide/isolate/restore, opacity blending, preset camera transitions, tour camera steps, responsive layout visual checks | Playwright screenshot comparisons against approved reference renders + manual visual QA | Playwright screenshots, Chrome DevTools WebGL / Rendering tools | Zero visual clipping, zero obscuring highlights |
| **6. Non-Functional** | Load/TTI/sync latency (`NFR-001`–`003`), FPS & GPU memory disposal (`NFR-004`, `R-08`), WCAG 2.2 AA (`NFR-006`), security & OWASP (`NFR-007`), log redaction (`NFR-011`), exact browsers (`§3.3`), responsive (`§4.3`), backup/restore (`NFR-012`), i18n (`NFR-014`) | Quantitative benchmarking against SRS thresholds + automated/manual audits | Lighthouse, Chrome Performance & Memory profiler, `axe DevTools`, OWASP ZAP, Playwright multi-browser, `pg_dump/pg_restore` | All SRS §10 budgets met |
| **7. Acceptance (UAT)** | End-to-end 8-step organ study journey from learner & clinician viewpoints; clinical review of terminology, laterality, relations, surgical notes & disclaimers | Guided UAT sessions with 3–5 representative users + Clinical Reviewer audit | UAT task scripts, feedback forms, defect tracker, formal sign-off | Signed Clinical & PO UAT acceptance |
| **8. Regression** | Re-execution of automated suites + targeted manual smoke after every defect fix and nightly during the 7-day cycle | Continuous CI execution on every push/nightly + pre-release smoke pass | GitHub Actions CI *(upgrade from legacy stub required per Appendix B)*, Playwright E2E | Zero regressions on previously passed TCs |

### 3.3 Test Design Techniques
- **Equivalence Partitioning:** Valid vs. invalid registration inputs, published vs. draft vs. retired catalogue entries, mapped vs. text-only vs. fused-mesh structures.
- **Boundary Value Analysis:** Login failures (`4` vs. `5` attempts), opacity slider (`10%`, `100%`, `10%` steps; reject `0%` / `105%`), study notes (`0`, `5,000`, `5,001` chars), responsive breakpoints (`1280` vs. `1279`, `768` vs. `767`, `375 px`).
- **State Transition Testing:** Content Lifecycle (`Draft → InReview → Approved → Published → Retired / NewVersionDraft`), `GuidedTourRunner` (`Idle → Snapshotting → Step / StepDisabled3D → Restoring → Idle`), and Viewer Model Load (`CheckWebGL2 → FetchManifest → Loading → Ready / Error → Retry → Disposing`).
- **Decision Table Testing:** 6-actor × 13-permission RBAC matrix (Appendix A) and manifest capability-gating matrix.
- **Negative & Failure-Injection Testing:** Unmapped mesh clicks, broken manifests, missing licenses, HTML/XSS note injection, IDOR cross-user API requests, mid-load GLB network aborts, Slow 3G throttling, expired/revoked JWTs, and disabled WebGL2 contexts.
- **Session-Based Exploratory Testing:** Time-boxed 45-minute charters on 3D camera/preset chaining and mobile drawer ergonomics.

### 3.4 Existing Automated Test Baseline Inventory

| Suite | Runner & Stack | Automated Cases | Scope Covered |
|---|---|---|---|
| **Backend Unit** (`backend/tests/unit/`) | `pytest 9.1.1` + `pytest-django` | **27** tests (7 files) | `accounts`, `anatomy`, `assets`, `common` (constants, errors, pagination, log redaction), `governance`, `learning`, `study` |
| **Backend Integration** (`backend/tests/integration/`) | `pytest` + DRF `APIClient` | **35** tests (9 files) | Auth/RBAC APIs, Catalogue/Synonym APIs, Asset/Manifest APIs, Open Anatomy GLB node parity, Study/Tour APIs, Learning IDOR isolation, Governance pipeline, Frontend contract, TC-24 compliance & seeding |
| **Frontend Unit & Component** (`frontend/src/**/*.test.ts*`) | `Vitest 5.1.0` + RTL + `MSW 3.0.4` | **92** production tests (18 files) *(+ 2 dev-spike tests excluded from prod scope)* | API Zod contracts, AppShell, Auth, Bookmarks, Dashboard, Explorer, Info pages, Landing, Learn, Library, Settings, Organ Overview, `ModelAssetAdapter`, `capabilities`, `gpuProfile`, coverage math, search match, Zustand stores |
| **Frontend E2E** (`frontend/e2e/journey.spec.ts`) | `Playwright 1.65.0` | **4** tests (1 full journey + 3 viewports × Chromium/Firefox/WebKit) | End-to-end study journey (`TC-06`, `14`, `16`, `17`, `18`, `AC-10`) + responsive zero-overflow (`TC-22` at 1440 / 1024 / 375 px) |
| **Total Automated Baseline** | | **158** production tests | Reproducible baseline ready for CI execution on Test Day 1 |

---

## 4. Test Environment, Browser Matrix, Hardware & Test Data

### 4.1 Dedicated Staging / Test Environment
All testing runs on an isolated staging test server that mirrors production architecture — **never on live production infrastructure or real user data**:
- **Backend Server:** Django 5.2 + DRF + SimpleJWT on Python 3.12 behind HTTPS/TLS reverse proxy; PostgreSQL 16 test database reset and seeded fresh via `python manage.py migrate && python manage.py seed_preop_data` before each cycle.
- **Frontend Build:** Production Vite bundle (`npm run build`, ensuring `import.meta.env.DEV === false` and excluding MSW mocks and `/dev/gpu-spike`) served over HTTPS.
- **3D Asset Origin:** Static/CDN file server delivering `/models/open-anatomy-3d-male-v0.1.0-pv2.glb` directly (verifying SRS §8.2 / NFR-013 non-Django delivery).
- **Isolated Mock Mode:** `npm run dev:mock` (MSW 3.0.4) used strictly for deterministic frontend unit/component tests and rapid mock E2E checks; full release sign-off requires `E2E_LIVE_BACKEND=1` against the live staging stack.

### 4.2 Exact Supported Browser & WebGL2 Matrix (SRS §3.3)
Per SRS §3.3 (*"Exact versions are listed in the release test plan"*), release verification targets the exact latest two stable versions per supported browser family as of the November 2026 baseline:

| Browser | Exact Target Versions | OS Platforms | WebGL2 | Automation / Execution |
|---|---|---|---|---|
| **Google Chrome** | **155**, **156** *(verified headless engine: Chrome for Testing `156.0.8078.4`)* | Windows 11, Linux, macOS | Required | Playwright Chromium + Manual |
| **Microsoft Edge** | **155**, **156** | Windows 11 | Required | Manual + Chromium channel |
| **Mozilla Firefox** | **154**, **155** | Windows 11, Linux, macOS | Required | Playwright Firefox + Manual |
| **Apple Safari** | **26.0**, **26.1** | macOS (Sequoia / Tahoe) | Required | Playwright WebKit + Manual macOS Safari |
| **Negative Baselines** | Internet Explorer (Unsupported); Chromium `--disable-webgl2` | Windows / Linux | Absent | Verifies unsupported-browser & WebGL2 graceful fallback (`TC-31`) |

### 4.3 Reference Hardware, GPU Tiers & Network Profiles (SRS §4.3, §10, D-07)

| Device Profile | Viewport / Resolution | Hardware & GPU Tier | Expected `maxDpr` | Primary Verification Focus |
|---|---|---|---|---|
| **Reference Desktop** | `1920×1080` (`>= 1280 px`, 3 columns) | 6-core CPU, 16 GB RAM, Discrete GPU (RTX 3060 / RX 6600 class — `high` tier) | `1.75` | `NFR-001` (`<= 3 s`), `NFR-002` (`<= 10 s`), `NFR-004` (`>= 30 FPS`, 60 FPS goal), primary 3D & visual baselines |
| **Minimum Laptop** | `1440×900` / `1366×768` | 4-core CPU, 8 GB RAM, Integrated GPU (Intel UHD 620 `low` tier; Iris Xe / Apple M1–M2 `balanced` tier) | `1.0` (`low`) / `1.35` (`balanced`) | Low-GPU performance risk mitigation (`R-03`), DPR capping, smooth orbit/opacity without OOM |
| **Tablet** | `1024×768` (`768–1279 px`) | iPad / Android tablet or emulated touch viewport | Device native (capped) | Collapsible side drawers (`§4.3`), touch orbit & pinch zoom (`FR-017`/`018`), zero horizontal scroll |
| **Mobile Phone** | `375×812` (`< 768 px`) | Mobile browser / Playwright mobile viewport | Device native (capped) | Single-column viewer with drawers/tabs (`§4.3`), zero horizontal scroll (`TC-22`) |

**Network Profiles:**
1. **SLA Benchmark Profile:** `50 Mbps` downlink, `20 ms` RTT (mandatory for `NFR-001` & `NFR-002`).
2. **Throttled Profile:** Slow 3G (`400 kbps`, `400 ms` RTT) to verify measurable loading states (`FR-027`).
3. **Fault-Injection Profile:** Request abort / offline toggle mid-GLB transfer to verify error banner, Retry button, and context preservation (`FR-028`, `TC-10`).

### 4.4 Deterministic Test Data Specification (`seed_preop_data`)
All staging test data is generated idempotently via `python manage.py seed_preop_data` and contains **zero real patient data (`NFR-008`)**:

- **7 Seeded Accounts Across All 5 Roles** *(staging-only credentials configured via environment secrets/fixtures)*:
  - `learner@preop.local` (Learner — fresh, zero history)
  - `learner@example.org` (Learner — demo profile with Liver `8/13 = 62%` v2 progress, bookmarks, notes, 7-day study time)
  - `learner.progress@preop.local` (Learner — multi-organ progress for Dashboard & Educator views)
  - `clinician@preop.local` (Clinician — pre-procedure review workflow)
  - `educator@preop.local` (Educator — linked to learners for coverage view & recommendations; no access to learner notes)
  - `content.admin@preop.local` (Content Administrator — authoring, review submission, publishing, retiring, asset intake)
  - `system.admin@preop.local` (System Administrator — account/role management, unlock, audit log inspection)
- **Anatomy Catalogue:** 6 published body systems (`cardiovascular`, `respiratory`, `digestive`, `urinary`, `nervous`, `musculoskeletal`); **65 curated structures** (**63 published**, **1 draft**, **1 retired**); approved synonyms (e.g., `"portal vein"` → `hepatic-portal-vein`, `"hepar"` → `liver`); parent-child hierarchies, relations, and glossary terms.
- **3D Assets & Negative Fixtures:**
  - `open-anatomy-3d-male` `v0.1.0-pv2` (CC BY 4.0, 8.55 MB, SHA-256 `80b210fa…`, **28 mapped components**, **18 visibility groups**).
  - `fused_body_ref` `v1.1.0` (deliberately fused-mesh negative asset — view-only, all component controls disabled).
  - Broken manifest & missing-license fixtures (unit/API negative tests for `ASSET-003` and manifest validation).
- **Organ Study Profiles & Guided Tours:**
  - **7 published profiles:** Liver (complete 13 sections, 8 presets including `Porta hepatis region`, 9 layers [5 mapped, 4 text-only], v2 studied vs. v3 published), Right kidney (contains deliberate empty sections for `FR-012`/`TC-07`), Heart, Stomach, Left lung, Gallbladder, and Pancreas — plus an older-model-version fixture for `FR-047`/`TC-21`.
  - **3 unscored guided tours:** Hepatobiliary / Liver walkthrough (**8 steps**), Kidney (7 steps), and Pancreas (9 steps).

---

## 5. Pass/Fail, Entry, Exit, Suspension & Resumption Criteria

### 5.1 Test Case Status Definitions
- **Not run:** Pre-execution baseline; test has not yet been executed on the target build.
- **Pass:** All steps executed as specified and every expected result matched without workaround.
- **Fail:** Any expected result was not met, an unhandled error occurred, or an SRS requirement was violated; a linked Defect ID is mandatory.
- **Blocked:** Execution cannot proceed due to an unresolved prerequisite defect, missing asset, or environment outage.
- **Skipped:** Formally deferred with Test Lead approval (never permitted for High-priority cases).

### 5.2 Entry Criteria
Testing begins on **Thursday 26 November 2026** only when all entry gates are satisfied:
1. Release candidate deployed cleanly to the dedicated HTTPS staging test server.
2. PostgreSQL staging database migrated and seeded cleanly with `seed_preop_data`.
3. Validated `open-anatomy-3d-male v0.1.0-pv2` GLB asset (matching SHA-256 checksum) and `fused_body_ref v1.1.0` are accessible from the static/CDN asset origin.
4. Automated unit test suites pass in CI (`pytest` with `>= 80%` backend line coverage; `Vitest` 100% pass; `ruff`, `tsc`, `eslint` clean) after upgrading the legacy `.github/workflows/django.yml` workflow (see Appendix B).
5. Smoke test passes: `/health/` returns `200`, login succeeds, `/explorer` renders the default full-body model without console errors.

### 5.3 Suspension Criteria (Stop-the-Line Triggers)
Test execution for the affected level (or the entire cycle) is **immediately suspended** if any of the following occur:
1. Staging deployment fails smoke verification or the backend returns persistent `HTTP 5xx` errors.
2. A **Critical security/privacy defect** is discovered (e.g., cross-user private notes leak, RBAC bypass allowing non-admin publishing, or password/token exposure in logs).
3. The default reference model (`open-anatomy-3d-male`) fails to load or crashes WebGL2 across primary desktop browsers, blocking `> 20%` of High-priority test cases.
4. Staging database corruption or asset CDN outage invalidates test data integrity.
5. An unapproved out-of-scope feature (e.g., surgical simulation or patient-upload control) appears in the production build.

### 5.4 Resumption Criteria
Suspended testing resumes only after:
1. Root cause is fixed, code-reviewed, and deployed to staging with an updated commit SHA.
2. Automated CI unit and API integration suites pass (`100%` pass, `>= 80%` backend coverage).
3. Smoke verification and the specific failed/blocking test cases are re-executed and confirmed **Pass** by QA.

### 5.5 Release Exit Criteria & Mandatory Feasibility Gates
Release sign-off on **Friday 4 December 2026** requires meeting **every** quantitative threshold below (aligned with SRS §12.2 Gates A–E & §13.1 AC-01..AC-14):

| Criterion | Quantitative Release Gate |
|---|---|
| **High-Priority Test Execution** | `100%` of High-priority test cases executed and **Passed** |
| **Overall Test Pass Rate** | `>= 95%` of all 42 test cases **Passed**; `0` untriaged failures |
| **Open Defects** | `0` open **Critical** defects; `0` open **High** defects |
| **Backend Automated Coverage** | `>= 80%` line coverage across `backend/apps/` (`pytest-cov`) |
| **Performance SLAs** | Shell TTI `<= 3 s` (`NFR-001`); GLB `<= 80 MB` & interactive `<= 10 s` p95 (`NFR-002`); local sync `<= 300 ms` p95 (`NFR-003`); `>= 30 FPS` at 1080p & zero GPU memory leaks (`NFR-004`, `R-08`) |
| **Accessibility & Compatibility** | `0` Critical/Serious `axe` violations, WCAG 2.2 AA contrast & full keyboard flow (`NFR-006`); all 8 exact browser versions & 3 responsive viewports pass (`§3.3`, `§4.3`) |
| **Asset & Compliance Gates** | `100%` `ASSET-001`–`010` verified (`Gate A`); `>= 20` mapped structures synced (`AC-02`, actual `28`); `0` out-of-scope features (`AC-01`, `TC-24`); educational-use notices verified (`AC-13`) |
| **UAT & Clinical Sign-Off** | Guided UAT with 3–5 users complete (`Gate E`); written Clinical Reviewer approval (`Gate C`) and Product Owner sign-off received |

---

## 6. Comprehensive Test Case Specification (`TC-01`–`TC-42`)

> **ID Continuity Note:** Core test IDs `TC-01`–`TC-24` preserve exact alignment with v1.0 and existing automated test annotations in `backend/tests/` and `frontend/src/`. `TC-11` and `TC-16` have been corrected to match the validated `open-anatomy-3d-male v0.1.0-pv2` asset (`Gallbladder`/`Liver` instead of text-only portal vein; `Porta hepatis region` preset name). `TC-25`–`TC-42` close every remaining SRS v2.0 gap across FRs, `ASSET-001`–`010`, RBAC/Governance, and `NFR-001`–`014`.
>
> Full step-by-step execution fields (Preconditions, Test Data, Exact Steps, Expected Result, Automation Mapping, Execution Metadata) are maintained in [test-case-execution-sheet.csv](test-case-execution-sheet.csv).

### Group A — Authentication, Accounts & RBAC
| ID | Requirement(s) | Page / Endpoint | Scenario Summary | Expected Result | Priority | Status |
|---|---|---|---|---|---|---|
| `TC-01` | Auth, §3.1, §11.2 | Sign Up (`/signup`) | Register new learner with valid details & terms acceptance | HTTP 201; account created with hashed password & Learner role; user lands on `/dashboard` | High | Not run |
| `TC-02` | Auth, §11.2 | Sign In (`/signin`) | Enter wrong password 5× (check 4th vs 5th), test correct password while locked, then System Admin unlock | Attempts 1–4 return 401; 5th returns 423 (`ACCOUNT_LOCKED`, 15 min); locked account rejects valid password; admin unlock restores access | High | Not run |
| `TC-25` | `NFR-007`, §11.2 | Auth API / `/signin` | Test JWT refresh rotation, sign-out token blacklist, off-site `next=` redirect, and admin role self-registration | Rotated token works, old/revoked token returns `TOKEN_REVOKED`; external redirect ignored; admin self-assign returns 403 (`ROLE_NOT_SELF_ASSIGNABLE`) | High | Not run |
| `TC-26` | §3.1, `FR-044`, `NFR-007`, `AC-11` | Admin & Educator APIs | Verify 5-role RBAC boundaries and Educator learner coverage visibility | Non-admins receive 403 on all admin write endpoints; Content Admin blocked from user admin & vice versa; Educator sees coverage only, never private notes | High | Not run |
| `TC-27` | §11.3 | Profile & Settings (`/settings`) | Trigger account deletion with confirmation guard | Confirmation required before `DELETE /users/me/`; account removed; all private notes cascade-deleted | Medium | Not run |

### Group B — Workspace Shell, Catalogue & Search
| ID | Requirement(s) | Page / Endpoint | Scenario Summary | Expected Result | Priority | Status |
|---|---|---|---|---|---|---|
| `TC-03` | `FR-001`, `FR-002` | Anatomy Explorer (`/explorer`) | Open Explorer signed out (guest off/on) and signed in; inspect top nav & switch workspace views | Guest blocked unless D-01 enabled; top nav shows product name, workspace label, active module; switching body/organ/guide keeps single `/explorer` route | High | Not run |
| `TC-04` | `FR-003`, `FR-004`, `NFR-003` | Anatomy Explorer (`/explorer`) | Select Liver in structure tree and measure StatusNotch latency | Notch displays `Liver`, `Digestive`, and `Ready` within `<= 300 ms` locally | High | Not run |
| `TC-05` | `FR-006`, `FR-007`, `AC-06` | Search & Library (`/library`) | Search `"portal vein"` (synonym), filter by system, and search seeded draft & retired structures | Synonym returns `Hepatic portal vein` with match reason; system filter works; draft and retired items excluded from UI & API | High | Not run |
| `TC-06` | `FR-008`, `FR-021`, `AC-02`, `AC-06` | Explorer / Search | Select same structure from Search, Tree, and 3D click (and verify across `>= 20` mapped structures) | Canonical `anatomy_id` matches across all paths; viewer highlight, info panel, tree, study guide, and notch synchronize within `<= 300 ms` | High | Not run |
| `TC-07` | `FR-012`, `AC-07` | Anatomy Details (`/explorer?view=guide`) | Open intentionally empty section on seeded Right kidney profile | Exact string `"Not provided in this content set"` displayed; zero inferred facts | Medium | Not run |
| `TC-28` | `FR-005`, `FR-010`, `FR-014`, `FR-026` | Anatomy Explorer (`/explorer`) | Collapse left & right side panels independently after orbiting; click related-structure link | Panels toggle independently without resetting selection or camera; related link resolves to valid record and updates workspace in-place | Medium | Not run |
| `TC-29` | `FR-009`, `FR-011`, `FR-013`, `FR-015` | Catalogue API / Info Panel | Verify 4-level hierarchy (`region → system → group → structure`), immutable IDs, distinct content, version & review date | Hierarchy intact; immutable IDs protected; each organ shows unique approved text, content version, and clinical review date | Medium | Not run |

### Group C — 3D Viewer, Camera & Asset Resilience
| ID | Requirement(s) | Page / Endpoint | Scenario Summary | Expected Result | Priority | Status |
|---|---|---|---|---|---|---|
| `TC-08` | `FR-016`–`FR-020`, `AC-01`, `Gate-B` | 3D Organ Viewer (`/explorer`) | Verify initial framing, orbit (pointer/touch), zoom (wheel/buttons), pan, fullscreen, and Reset Camera | Initial full-body framed; all camera controls responsive; Reset restores configured `default_camera` (`[0, 0.95, 3.35]`, target `[0, 0.9, 0]`, FOV `35`) | High | Not run |
| `TC-09` | `FR-023`, `FR-024` | 3D Organ Viewer / `/resolve-mesh` | Click mapped mesh vs. unmapped opaque mesh; query `/resolve-mesh` for unknown mesh | Mapped mesh selects semantic ID; unmapped opaque mesh assigns no anatomy ID and preserves current selection; translucent context layers click through | High | Not run |
| `TC-10` | `FR-027`, `FR-028` | Anatomy Explorer (`/explorer`) | Load on Slow 3G, then block `.glb` download mid-load, then unblock & click Retry | Loading progress / indeterminate state shown; failure shows error with Retry button while keeping selected anatomy context; Retry succeeds | Medium | Not run |
| `TC-30` | `FR-022`, `FR-025`, `AC-04`, `AC-14`, `Gate-B` | 3D Organ Viewer (`/explorer`) | Verify selection highlight visual clarity and click Restore Full Body from combined hide/isolate/opacity & preset states | Highlight distinguishes component without obscuring anatomy; Restore Full Body clears isolation, unhides all components, resets opacity to `100%` | High | Not run |
| `TC-31` | §9.4, `NFR-009`, `AC-12` | Anatomy Explorer (`/explorer`) | Open Explorer with WebGL2 disabled | Graceful unsupported-device notice shown (`"This device or browser doesn't support WebGL2..."`); no crash; text/study features remain usable | Medium | Not run |

### Group D — Capability-Gated Component Controls
| ID | Requirement(s) | Page / Endpoint | Scenario Summary | Expected Result | Priority | Status |
|---|---|---|---|---|---|---|
| `TC-11` | `FR-029`–`FR-031`, `AC-03`, `AC-04`, `Gate-B` | 3D Organ Viewer (`?view=organ`) | Hide mapped **Gallbladder**, isolate **Liver** (valid visibility group), then exit isolation / restore | Only Gallbladder hides; isolation hides non-group components; exiting isolation restores exact prior visibility state (Gallbladder remains hidden until restored) | High | Not run |
| `TC-12` | `FR-032`, `FR-033`, `AC-05`, `Gate-B` | 3D Organ Viewer (`?view=organ`) | Adjust Liver opacity slider across full bounds and verify adjacent components | Range strictly `10–100%`, step `<= 10%`, default `100%`; affects only target component/group; restores to `100%` | Medium | Not run |
| `TC-13` | `FR-034`, `FR-035`, §2.4, §7.3, `ASSET-006`/`007`, `AC-03`/`08` | 3D Organ Viewer / Manifest | Attempt hide/isolate/opacity on text-only **Hepatic portal vein** and on `fused_body_ref v1.1.0` | Controls stay focusable (`aria-disabled="true"`), disabled with tooltip/reason `"Not separately modelled in this asset"`; zero undeclared capabilities advertised | High | Not run |
| `TC-32` | §7.3, `ASSET-005` | `ModelAssetAdapter` | Apply highlight, hide, isolate, and opacity to a structure mapped to multiple scene meshes | Operations apply atomically to every mapped mesh for that `anatomy_id` without affecting unrelated meshes | Medium | Not run |

### Group E — Organ Study Profiles, View Presets, Guided Tours & Progress
| ID | Requirement(s) | Page / Endpoint | Scenario Summary | Expected Result | Priority | Status |
|---|---|---|---|---|---|---|
| `TC-14` | `FR-036`, `FR-037`, §6.2, `AC-07`, `Gate-C`/`E` | Organ Overview (`/study/:profileId`) | Open Liver study profile via `"Study this organ"` from Info Panel, Tree, and Search | Entry present in all 3 locations; all 13 standard sections (§6.2) render in exact fixed order with review metadata | High | Not run |
| `TC-15` | `FR-038`, `FR-039`, `AC-08` | Anatomy Details (`?view=guide`) | Click linked structure chips in Parts, Relations, and Arterial Supply sections | Mapped chips (`gallbladder`, `aorta`, `inferior-vena-cava`, `stomach`) select & highlight in 3D; unmapped chips (`hepatic-portal-vein`, `proper-hepatic-artery`) remain text-only with reason | High | Not run |
| `TC-16` | `FR-040`, `FR-042`, `AC-14`, `Gate-E` | 3D Organ Viewer (`?view=organ`) | Apply **`Porta hepatis region`** preset (`liver-portal-triad`) in one click, then Revert in one click | One action applies camera, isolation (`Upper abdominal organs`), and `35%` opacity; one action restores exact prior selection, camera, visibility, and opacity | High | Not run |
| `TC-17` | `FR-041`, `FR-042`, `AC-09`, `Gate-E` | 3D Organ Viewer (`?view=organ`) | Run 8-step Liver Guided Tour: Next, Previous, Exit at step 4; then run Steps 1–8 to completion | Steps execute in order (`Study tour` notch); exit at step 4 or finish restores prior viewer state; zero scoring, grade, or timer UI | High | Not run |
| `TC-18` | `FR-043`, §6.4, `AC-10`, `Gate-E` | Organ Overview / Dashboard | Mark 8 of 13 Liver sections reviewed, reload/re-login, and check v2→v3 newer-version notice | Displays `8 / 13` and `62%` across Guide, Tree, and Dashboard; persists via API across sessions; newer-version banner appears for v2 progress | Medium | Not run |

### Group F — Personal Study Data, Governance & Asset Ingestion
| ID | Requirement(s) | Page / Endpoint | Scenario Summary | Expected Result | Priority | Status |
|---|---|---|---|---|---|---|
| `TC-19` | `FR-044`, §8.4, `AC-10` | Bookmarks (`/bookmarks`) / `/users/me/*` | User B attempts to read/edit/delete User A's private notes & bookmarks via UI and direct API | Access denied (`HTTP 403/404`); client `user_id` injection ignored; notes & bookmarks visible strictly to author | High | Not run |
| `TC-20` | `FR-045`, §11.2, `Gate-E` | Anatomy Details / Bookmarks | Save 5,000-char note, reject 5,001-char note, test `<script>`/HTML injection, verify PII warning | PII warning visible; 5,000 chars succeeds; 5,001 rejected (`NOTE_TOO_LONG`); HTML rejected (`HTML_NOT_ALLOWED`) or escaped strictly as plain text | Medium | Not run |
| `TC-21` | `FR-046`, `FR-047`, `ASSET-010`, `AC-13`, `Gate-C` | Anatomy Details / Overview | Inspect Section 11 (`Surgical anatomy notes`) and open profile/tour pinned to older model version | Reviewer, review date, version, and educational-use notice displayed; incompatible 3D steps disabled with explicit reason while text stays fully readable; unpublished items excluded | Medium | Not run |
| `TC-33` | §6.4, §8.2, §11.1, `AC-11` | Admin Governance APIs | Walk Draft → In Review → Approved → Published → Retired, test illegal jumps, immutable v(n+1) edit, and audit logs | Illegal transitions rejected (`INVALID_STATE_TRANSITION`); incomplete metadata blocked; published records immutable; every action creates immutable `AuditEvent` | High | Not run |
| `TC-34` | `ASSET-001`–`010`, §7.2/7.5/7.6, `AC-02`, `Gate-A` | Admin Assets API / CLI | Validate provenance/license capture, missing-license rejection, manifest node/duplicate checks, visual/Meshopt QA, and version pinning | Missing license rejected (`LICENSE_OR_PROVENANCE_MISSING`); invalid manifest rejected; unvalidated capability blocked (`ASSET-007`); `open-anatomy-3d-male` passes all 10 `ASSET` rules (28 mapped nodes) | High | Not run |

### Group G — Non-Functional Requirements
| ID | Requirement(s) | Page / Endpoint | Scenario Summary | Expected Result | Priority | Status |
|---|---|---|---|---|---|---|
| `TC-22` | §4.3, `AC-12` | All 12+2 pages | Inspect layout & overflow at `1440 px`, `1024 px` (and `1279/768`), and `375 px` (and `767`) | 3 columns / collapsible drawers / single-column drawers-tabs respectively; `scrollWidth <= innerWidth` (zero horizontal scrolling) | Medium | Not run |
| `TC-23` | §3.3, `NFR-009`, `AC-12` | All pages (Primary Journey) | Execute primary study journey on Chrome 155–156, Edge 155–156, Firefox 154–155, Safari 26.0–26.1 | Consistent functionality, rendering, and zero console/WebGL errors across all 8 browser-version targets | Medium | Not run |
| `TC-35` | `NFR-001`–`003`, `FR-004`, `FR-021`, `AC-12`, `Gate-D` | App Shell & `/explorer` | Measure GLB size, cold TTI, model interactive p95 (50 Mbps), and local sync p95 | GLB = `8.55 MB` (`<= 80 MB`); Shell TTI `<= 3.0 s`; model interactive p95 `<= 10.0 s`; local selection/preset/notch sync p95 `<= 300 ms` | High | Not run |
| `TC-36` | `NFR-004`, §9.4, `R-08`, `AC-12`, `Gate-D` | 3D Organ Viewer | Profile 60 s interaction FPS on 1080p desktop & iGPU laptop; test GPU DPR tiering & 10× mount/unmount memory disposal | `>= 30 FPS` at 1080p (60 FPS goal); low iGPU caps DPR `1.0`; zero per-frame full React re-renders; 10× swaps dispose geometries/materials cleanly | High | Not run |
| `TC-37` | `NFR-006`, `AC-12` | All pages | Run `axe DevTools` scan + 100% keyboard-only walkthrough (ARIA tree, combobox, disabled tooltips, contrast) | Zero Critical/Serious axe violations; WCAG 2.2 AA contrast; visible focus rings; full keyboard operability | High | Not run |
| `TC-38` | `NFR-007`, §11.2 | Full Stack | Run OWASP ZAP baseline/active scan, check HTTPS/HSTS, password hashers, CSRF, and auth/write rate limits | Zero High/Critical OWASP findings; strong Django hashing; rate limiting returns `HTTP 429` (`RATE_LIMITED`); no secrets in repo | High | Not run |
| `TC-39` | `NFR-008`, `NFR-011`, §11.2 | Logging & Telemetry | Trigger errors with sentinel password, JWT, note text, and search input; inspect logs & telemetry | Errors/crashes captured while all secrets, notes, and sensitive inputs are redacted by `SensitiveDataLogFilter`; zero PHI stored | Medium | Not run |
| `TC-40` | `NFR-005`, `NFR-010`, `NFR-012`, `NFR-013`, §8.4 | Infra / `/health/` / `/schema/` | Verify health probe, OpenAPI 3.0 completeness, CDN static GLB delivery, and PostgreSQL backup/restore drill | `/health/` 200 OK; valid OpenAPI 3.0; GLB served outside Django workers; `pg_dump`/`pg_restore` restores cleanly with passing smoke suite | Medium | Not run |
| `TC-41` | `NFR-014` | Frontend `src/i18n/` | Audit locale files and run UI pages with i18next missing-key diagnostics | All user-facing UI strings externalized under `frontend/src/i18n/locales/` with zero missing-key warnings | Low | Not run |

### Group H — Compliance & User Acceptance Testing
| ID | Requirement(s) | Page / Endpoint | Scenario Summary | Expected Result | Priority | Status |
|---|---|---|---|---|---|---|
| `TC-24` | §2.2, §1.3, `NFR-008`, `AC-01`, `AC-13` | All Pages, Prod Bundle, API, DB | Audit UI, routes, production bundle (`/dev/gpu-spike` absent), OpenAPI schema, and Django models for excluded capabilities | Zero surgical simulation, cutting, DICOM/scan upload, patient record, AI diagnosis, scoring, or live multi-user 3D controls exist; educational-use notice visible | High | Not run |
| `TC-42` | §1.3, §6.4, §12.2, §13.1, `AC-01`/`07`/`13`, `Gate-C`/`E` | Full Study Journey (UAT) | Conduct Clinical Reviewer content audit + guided UAT sessions with 3–5 learners/clinicians | Clinical Reviewer approves medical accuracy & disclaimers; all UAT participants complete the 8-step study journey unblocked; signed UAT acceptance received | High | Not run |

---

## 7. Requirement Traceability Matrix (RTM)

**Coverage Summary:** `47 / 47` Functional Requirements (`100%`) · `10 / 10` Asset Requirements (`100%`) · `14 / 14` Non-Functional Requirements (`100%`) · `14 / 14` Release Acceptance Criteria (`100%`) · `5 / 5` Mandatory Feasibility Gates (`100%`).

The complete machine-readable 90-row bi-directional traceability matrix (including exact automated test file mappings) is maintained in [requirement-traceability-matrix.csv](requirement-traceability-matrix.csv) and reproduced in full in the rendered PDF (`PreOp Vision — Software Testing Plan.pdf`, Section 07).

---

## 8. Test Schedule & Milestones

Testing runs across **seven working days**: **Thursday 26 November 2026 to Friday 4 December 2026** (Saturday 28 – Sunday 29 November excluded).

| Working Day | Date | Planned Activities & Test Case Scope | Key Milestone / Gate |
|---|---|---|---|
| **Day 1** | Thu 26 Nov 2026 | Upgrade CI workflow, deploy & seed staging DB, run smoke check, execute full Unit suites (`pytest` + `Vitest`) & Asset QA (`TC-34`) | Staging Entry Gate met; Smoke & Unit baseline green |
| **Day 2** | Fri 27 Nov 2026 | Complete Unit coverage verification (`>= 80%`), start Integration & API Contract tests (`TC-01`–`06`, `TC-19`, `TC-25`–`26`, `TC-33`) | Backend coverage gate verified; Auth & RBAC cleared |
| *Weekend* | *Sat 28 – Sun 29 Nov* | *No manual execution (automated nightly CI regression only)* | — |
| **Day 3** | Mon 30 Nov 2026 | Complete Integration/API & Governance suite; send organ study profiles to Clinical Reviewer; begin High-priority System tests (`TC-01`–`TC-17`, `TC-24`) | API contract green; clinical review package handed off |
| **Day 4** | Tue 1 Dec 2026 | Execute System functional & negative tests (`TC-01`–`TC-21`, `TC-24`–`TC-34`) across all 12+2 pages; log & triage defects | High-priority functional pass in progress |
| **Day 5** | Wed 2 Dec 2026 | Complete System tests + 3D & Visual Regression comparisons (`TC-08`–`17`, `TC-30`, `TC-32`); begin responsive & cross-browser checks (`TC-22`, `TC-23`) | **Milestone:** All High-priority test results complete |
| **Day 6** | Thu 3 Dec 2026 | Execute Non-Functional suite (`TC-22`, `TC-23`, `TC-31`, `TC-35`–`TC-41`: Performance/FPS/Memory, axe WCAG, OWASP ZAP, Backup drill); begin UAT (`TC-42`) & defect retesting | Non-functional SLA benchmarks verified |
| **Day 7** | Fri 4 Dec 2026 | Complete UAT & Clinical Reviewer sign-off (`TC-42`), run full Regression & final smoke suite, verify Exit Criteria, publish Final Test Summary Report | **Final Milestone:** Test Summary Report & Release Sign-Off |

---

## 9. Roles, Responsibilities & Communication

### 9.1 RACI Matrix (`R` Responsible · `A` Accountable · `C` Consulted · `I` Informed)

| Activity | Test Lead | Backend Dev | Frontend / 3D Dev | QA Testers | Clinical Reviewer | UAT Users (3–5) | Product Owner |
|---|---|---|---|---|---|---|---|
| Test Plan, Schedule & Daily Status | **R / A** | C | C | C | I | I | I |
| CI Pipeline & Unit / API Test Fixes | C | **R / A** | **R / A** | I | I | I | I |
| System, 3D, Cross-Browser & Regression Execution | A | C | C | **R** | I | I | I |
| Asset Ingestion & Manifest QA (`ASSET-001`–`010`) | A | R | R | R | C | I | I |
| Security, Performance & Accessibility Audits | A | R | R | **R** | I | I | I |
| Clinical Content & Disclaimer Review (`Gate C`) | I | I | I | C | **R / A** | I | C |
| UAT Study Journey & Feedback (`TC-42`) | A | I | I | C | C | **R** | C |
| Defect Triage & Release Exit Sign-Off | **R** | C | C | C | C | I | **A** |

### 9.2 Staffing Prerequisites & Communication Cadence
- **Required Skills:** Playwright & Chrome DevTools (Performance/Memory/WebGL2), WCAG 2.2 AA / `axe DevTools`, OWASP ZAP API scanning, and domain anatomy qualification for the appointed Clinical Reviewer.
- **Daily Stand-Up (09:30):** 15-minute QA/Dev triage covering test execution progress, new Critical/High defects, and blockers.
- **Daily Status Report (17:00):** Sent by Test Lead summarizing executed/passed/failed/blocked counts, High-priority burn-down, and SLA risk status.

---

## 10. Defect Management, Triage & Quality Metrics

### 10.1 Defect Lifecycle
`New → Triaged → Assigned → In Progress → Fixed (Ready for Retest) → Verified & Closed` *(with controlled loops for `Reopened`, `Deferred` [Low/Medium with PO sign-off only], and `Duplicate / Rejected`)*. Only the QA tester who logged the defect (or Test Lead) may transition a defect from `Fixed` to `Verified & Closed` after executing a clean retest on staging.

### 10.2 Mandatory Defect Report Schema
Every defect logged in GitHub Issues (and mirrored in [defect-log-template.csv](defect-log-template.csv)) must include: Defect ID, concise summary, Linked `TC-xx` and SRS Requirement ID, **Severity** & **Priority**, exact environment (OS, browser version, GPU tier, viewport), Build/Commit SHA, numbered reproduction steps, Expected vs. Actual result, and evidence (screenshot, Playwright trace, or redacted console/network log).

### 10.3 Severity vs. Priority & Fix SLAs
**Severity** measures technical/clinical impact on the product; **Priority** determines fix scheduling urgency.

| Severity | Definition & PreOp Vision Examples | Default Priority | Target Fix SLA |
|---|---|---|---|
| **Critical** | Application crash, cross-user data leak (notes/bookmarks exposed), RBAC bypass, wrong `anatomy_id` assigned to a 3D mesh, patient-data/out-of-scope feature exposed, default model completely fails to load | `P0 — Immediate` | **Same day** (triage `<= 4 h`) |
| **High** | Core feature broken with no workaround: selection out of sync across panels, preset/tour fails to revert state, 5-attempt lockout broken, performance fails `< 30 FPS` or `> 300 ms` sync SLA | `P1 — High` | **<= 2 working days** |
| **Medium** | Feature functions with a documented workaround, wrong fallback/tooltip copy, non-blocking layout defect on tablet/mobile, minor accessibility warning | `P2 — Normal` | **Within the 7-day cycle** |
| **Low** | Cosmetic alignment, typo in non-clinical UI copy, low-impact visual polish | `P3 — Low` | **Before release if time allows** (or defer to backlog) |

### 10.4 Test Quality KPIs & Reporting Metrics

| Metric | Formula | Target Threshold |
|---|---|---|
| **Requirement Coverage** | `(Requirements linked to >= 1 TC / Total SRS Requirements) × 100` | `100%` (Achieved in plan) |
| **Test Execution Rate** | `(Executed TCs / Total Planned TCs) × 100` | `100%` High; `>= 95%` overall |
| **Test Pass Rate** | `(Passed TCs / Executed TCs) × 100` | `100%` High; `>= 95%` overall |
| **Backend Line Coverage** | `pytest-cov` line coverage across `backend/apps/` | `>= 80%` (`fail_under = 80`) |
| **Open Blocker Count** | Open `Critical` + Open `High` defects at Exit | `0` |
| **Defect Reopen Rate** | `(Reopened Defects / Fixed Defects) × 100` | `< 10%` |
| **Defect Leakage (UAT)** | `(Critical/High Defects found in UAT / Total Critical/High Defects) × 100` | `< 5%` |

---

## 11. Risk Management & Mitigation Plan

Combines SRS §15.1 product risks (`R-01`–`R-10`) with QA execution risks (`TR-01`–`TR-06`):

| Risk ID | Risk Description | Likelihood | Impact | Mitigation & Contingency Plan | Owner |
|---|---|---|---|---|---|
| `R-01` | 3D assets fused or lacking segmented sub-organs (vessels/nerves) | High *(Known)* | High | Verified manifest truth: 28 whole-organ meshes active; unmapped parts strictly disabled with reason (`TC-13`, `TC-15`); never simulate controls (`§2.4`) | Frontend / Content Admin |
| `R-02` | Incorrect anatomical names, laterality, or mesh-to-ID mappings | Medium | Critical | Automated GLB node-to-manifest check (`test_register_open_anatomy.py`) + Clinical Reviewer sign-off (`TC-34`, `TC-42`) | Clinical Reviewer / QA |
| `R-03` | Low-end integrated GPUs render `< 30 FPS` or load slowly | Medium | High | Test early on `low`-tier iGPU laptop; verify `gpuProfile` DPR cap (`1.0`) and 8.55 MB Meshopt GLB (`TC-35`, `TC-36`) | Frontend / 3D Lead |
| `R-04` | Per-component transparency causes z-sorting artifacts obscuring anatomy | Medium | Medium | Validate cloned material sorting across `10–100%` opacity & preset states (`TC-12`, `TC-16`, `TC-30`) | Frontend / 3D Lead |
| `R-05 / R-06` | Generic reference anatomy mistaken for patient-specific surgical plan | Low | Critical | Persistent educational-use notices (`AC-13`), zero patient upload/simulation controls (`TC-24`), verified in UAT (`TC-42`) | Product Owner / Clinical |
| `R-07` | Study profiles or tours drift out of sync with immutable model version | Medium | Medium | Immutable `(model_id, model_version)` pinning (`ASSET-010`) + graceful 3D disable with readable text (`TC-21`) | Backend / Content Admin |
| `R-08` | WebGL GPU memory leaks on repeated model swaps or route unmounts | Medium | High | Explicit geometry/material disposal in `ModelAssetAdapter` verified via 10× mount/unmount memory stress test (`TC-36`) | Frontend / 3D Lead |
| `R-09` | Users enter patient-identifiable data into private study notes | Medium | High | Prominent PII warning in editor (`FR-045`), plain text only, no attachments, redacted logs (`TC-20`, `TC-39`), deletion on account close (`TC-27`) | Backend / Frontend |
| `R-10` | Clinical authoring & review effort exceeds 7-day cycle | Medium | Medium | Prioritize launch organs (`Liver` complete + 6 additional profiles); mark unapproved fields per `FR-012` (`TC-07`) | Content Admin / PO |
| `TR-01` | Legacy `.github/workflows/django.yml` stub (Python 3.7–3.9, `manage.py test`) fails to run actual `pytest`/`Vitest`/`Playwright` suites | High *(Observed)* | High | Upgrade CI workflow before Day 1 Entry Gate to Python 3.12 `pytest --cov=apps`, Node 20+ `vitest run`, and Playwright E2E | Backend & Frontend Leads |
| `TR-02` | Seven-working-day schedule leaves minimal buffer for fix retesting | High | High | Enforce 1-day feature-slice overlap, run High-priority TCs first (complete by Wed 2 Dec), run automated regression nightly | Test Lead |
| `TR-03` | Clinical Reviewer unavailability delays UAT sign-off | Medium | High | Schedule UAT calendar slots before Day 1; deliver clinical review pack no later than Mon 30 Nov | Test Lead / PO |
| `TR-04` | Headless CI SwiftShader software WebGL causes flaky visual tests | Medium | Medium | Single Playwright worker (`workers: 1`), `retries: 2` in CI, manual hardware-GPU verification for final 3D visual sign-off | QA Testers |
| `TR-05` | Safari 26.x WebGL2 / CSS viewport quirks diverge from Chromium | Medium | Medium | Dedicated macOS Safari pass (`TC-22`, `TC-23`) scheduled early on Day 5–6 rather than Day 7 | QA Testers |
| `TR-06` | Unconfirmed scope on `/learn` page & unbuilt Admin Console UI | Medium | Low | Test `/learn` as implemented from mockup while flagging PO confirmation; verify 100% of Admin scope via REST APIs (`TC-26`, `TC-33`, `TC-34`) | Product Owner / Test Lead |

---

## 12. Test Deliverables & Configuration Management

| Deliverable | Repository Path / Format | Owner | Due / Cadence |
|---|---|---|---|
| **Master Software Testing Plan (PDF)** | `PreOp Vision — Software Testing Plan.pdf` | Test Lead | Pre-execution baseline (24 Nov 2026) |
| **Editable Plan Source (Markdown)** | `docs/testing/software-testing-plan.md` | Test Lead | Version-controlled with every plan revision |
| **Requirement Traceability Matrix** | `docs/testing/requirement-traceability-matrix.csv` | Test Lead | Maintained continuously; 100% verified at Exit |
| **Test Case Execution Sheet** | `docs/testing/test-case-execution-sheet.csv` | QA Testers | Updated daily (`Not run` → `Pass/Fail/Blocked`) |
| **Defect Log & Issue Tracker** | `docs/testing/defect-log-template.csv` + GitHub Issues | QA Testers | Updated in real time on every failure |
| **Automated Test Suites & Coverage** | `backend/tests/`, `frontend/src/**/*.test.*`, `frontend/e2e/` | Dev Team | Every commit & nightly CI run |
| **3D Visual Reference Renders** | Playwright baseline snapshots + asset QA checklist | QA / 3D Lead | Locked before Day 5 visual pass |
| **Daily Status Updates** | Daily 17:00 summary | Test Lead | Thu 26 Nov – Thu 3 Dec (Days 1–6) |
| **Final Test Summary Report** | Final execution metrics, defect summary, UAT & release recommendation | Test Lead | **Friday 4 December 2026** |

**Configuration Management:** Every test execution cycle pins the exact Git commit SHA, verifies `open-anatomy-3d-male-v0.1.0-pv2.glb` SHA-256 (`80b210faf3dea960fbadb4ebac077357e9caac680e1734352f421cc2d988c100`), and resets the staging PostgreSQL database with `seed_preop_data` prior to full-cycle execution.

---

## Appendix A — Role-Based Access Control (RBAC) Verification Matrix

| Capability / API Resource | Guest (`D-01` Off) | Guest (`D-01` On) | Learner | Clinician | Educator | Content Admin | System Admin |
|---|:---:|:---:|:---:|:---:|:---:|:---:|:---:|
| Public pages (`/`, `/help`, `/terms`, `/health/`, `/api/v1/meta/`) | Allow | Allow | Allow | Allow | Allow | Allow | Allow |
| Read published anatomy catalogue, manifests, study profiles & tours | 401 | Allow | Allow | Allow | Allow | Allow | Allow |
| Read draft / in-review / retired content | 401 | 403/Hidden | Hidden | Hidden | Hidden | Allow | Hidden |
| Manage own study progress, bookmarks & private notes (`/users/me/*`) | 401 | 401 | Own Only | Own Only | Own Only | Own Only | Own Only |
| Read another user's private notes or bookmarks (`FR-044`) | 401 | 401 | 403/404 | 403/404 | **403/404** | 403/404 | 403/404 |
| Recommend study profiles & view linked learners' coverage (`/educator/*`) | 401 | 401 | 403 | 403 | **Allow** | 403 | 403 |
| Author, review, publish or retire anatomy, profiles, tours & presets (`/admin/*`) | 401 | 401 | 403 | 403 | 403 | **Allow** | 403 |
| Ingest, validate & publish 3D model assets (`/admin/models/*`) | 401 | 401 | 403 | 403 | 403 | **Allow** | 403 |
| Manage user accounts, assign roles & unlock accounts (`/admin/users/*`) | 401 | 401 | 403 | 403 | 403 | 403 | **Allow** |
| Read administrative audit trail (`/admin/audit-events/`) | 401 | 401 | 403 | 403 | 403 | Allow | **Allow** |
| Self-assign Content Admin or System Admin during `/auth/register/` | 403 | 403 | 403 | 403 | 403 | 403 | 403 |

---

## Appendix B — Pre-Execution Readiness Checklist

Before transitioning from this Pre-Execution Baseline to Test Day 1 (Thursday 26 November 2026), verify the following open readiness items:

- [ ] **CI Pipeline Upgrade (`TR-01`):** Replace legacy `.github/workflows/django.yml` (Python 3.7–3.9 / `manage.py test` stub) with a unified CI workflow executing Python 3.12 `pytest --cov=apps` (`>= 80%` gate), `ruff check`, Node 20+ `npm run typecheck`, `npm run lint`, `npm test`, `npm run build`, and Playwright E2E.
- [ ] **Clinical Content Approval (`D-06` / `Gate C`):** Confirm appointed Clinical Reviewer and replace `[Clinical reviewer]` demo placeholder text with clinically approved organ study text prior to UAT (`TC-42`).
- [ ] **Product Owner Decisions (`SRS §15.2`):** Confirm final sign-off on `D-01` (Guest access default = Off), `D-02` (`open-anatomy-3d-male v0.1.0-pv2` CC BY 4.0 confirmed), `D-03`/`D-04` (6 launch systems & 7 launch organ profiles), `D-07` (Reference desktop & minimum iGPU laptop), `D-08` (Staging/Production CDN origin), and `/learn` scope status.
- [ ] **Staging Environment Readiness:** Verify PostgreSQL 16 test DB backup/restore tooling, HTTPS certificate, rate-limiting thresholds, and Playwright browser binaries across Chrome, Edge, Firefox, and macOS Safari.
