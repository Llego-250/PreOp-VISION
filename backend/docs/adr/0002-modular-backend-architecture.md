# ADR-0002: Modular Django Architecture, Immutable Versioning, and Asset Delivery

- **Status:** Accepted
- **Date:** 2026-11-24
- **References:** SRS v2.0 §6.4, §7.1–7.6, §8.1–8.4, §11.1–11.3, NFR-011, NFR-013; Diagrams `02-architecture.md`, `03-data-model.md`, `06-state-machines.md`

## Context
PreOp Vision's backend spans authentication, RBAC, clinical content governance, anatomy catalogue search, strict 3D model manifest validation, 13-section organ study profiles, unscored guided tours, and private user study data. Mixing business logic into DRF views/serializers creates tight coupling and makes TDD and audit compliance fragile.

## Decision
1. **Seven Domain-Bounded Django Apps under `backend/apps/`**:
   - `common`: normative SRS constants, `DomainError` + unified JSON error envelope, capped pagination (`max_page_size=100`), `SensitiveDataFilter` log redactor (NFR-011), health/meta views, seed command.
   - `accounts`: custom UUID `User`, explicit `Role`/`Permission`/`RolePermission`/`UserRole`/`EducatorLearnerLink` models, lockout auth, profile & system-admin endpoints.
   - `governance`: canonical content lifecycle state machine (`Draft -> InReview -> Approved -> Published -> Retired`), `ContentReview`, and immutable `AuditEvent`.
   - `anatomy`: `AnatomySystem`, immutable-ID `AnatomyStructure`, `AnatomyStructureVersion`, `StructureRelation`, indexed synonym/system search, hierarchy tree.
   - `assets`: `ModelAsset`, `ModelComponent`, `VisibilityGroup`, automated manifest/provenance/license validator (ASSET-001..010), fused-mesh capability gating, strict mesh-to-anatomy resolution.
   - `study`: `OrganStudyProfile` (materializing all 13 ordered `StudySection` rows with FR-012 fallback), `ViewPreset` (10–100% opacity validation), strictly unscored `GuidedTour`/`TourStep`, model-version compatibility checks, `EducatorRecommendation`.
   - `learning`: strictly `request.user`-scoped `StudyProgress` (8/13 = 62% rounding + newer-version detection), `Bookmark`, plain-text `StudyNote` (<= 5,000 chars, HTML rejected, CASCADE hard-delete on account deletion), dashboard, and educator coverage.
2. **Layered Internal Boundaries**:
   - `models.py` (schema & relational invariants) -> `selectors.py` (read queries & DTO projections) -> `services.py` (transactional mutations & domain rules) -> `serializers.py` / `views.py` (thin HTTP transport).
3. **Immutable Published Content**:
   - Published rows reject in-place edits (`409 IMMUTABLE_PUBLISHED_CONTENT`); revisions create draft version `n + 1` while published version `n` stays intact for learners.
   - Profiles, tours, and view presets pin to an exact `ModelAsset` (`model_id`, `model_version`), never `"latest"` (ASSET-010).
4. **Object Storage + CDN Asset Delivery**:
   - Django serves metadata and validated manifests only; `asset_uri` points to external S3-compatible storage + CDN. Binary GLB/glTF files are never streamed through Django workers.
