# 07 — Key sequence diagrams

## 7a. Open an organ study profile, apply and revert a view preset

Source: §6.3, FR-036–FR-040, FR-042. Tests: TC-14, TC-16.

```mermaid
sequenceDiagram
    actor U as User
    participant G as OrganStudyGuide
    participant S as StudyStore
    participant A as AnatomyStore
    participant API as Django API
    participant AD as ModelAssetAdapter

    U->>G: "Study this organ" (liver)
    G->>API: GET /api/v1/study-profiles/{id}
    API-->>G: 13 sections, linked IDs, presets, review metadata, model_version
    G->>AD: check loaded model_version == profile.model_version
    AD-->>G: mapped IDs vs text-only IDs
    G->>S: openProfile(id, version)
    G-->>U: sections, chips marked 3D or text-only

    U->>G: Apply preset "Portal triad"
    G->>S: snapshot = A.viewerState()
    G->>A: applyPreset(camera, visibleIds, isolatedGroup, opacity)
    A->>AD: update scene (only capable components)
    AD-->>U: view updated (< 300 ms)

    U->>G: Revert preset
    G->>A: restore(S.snapshot)
    A->>AD: update scene
```

## 7b. Mark section reviewed (progress persistence)

Source: FR-043, AC-10, §8.4. Test: TC-18.

```mermaid
sequenceDiagram
    actor U as User
    participant G as OrganStudyGuide
    participant API as Django API
    participant DB as PostgreSQL

    U->>G: toggle "Reviewed" on section 5
    G->>API: PUT /api/v1/users/me/study-progress/{profile_id}<br/>{profile_version, reviewed_section_ids}
    Note over API: user = request.user (session)<br/>NEVER read user_id from body/URL
    API->>API: validate profile published, version exists, section IDs belong to profile
    API->>DB: upsert StudyProgress
    API-->>G: 200 {reviewed: 8, total: 13, percent: 62}
    G-->>U: coverage badge updated (tree + progress view)
```

## 7c. Private notes — access control

Source: FR-044, FR-045, §11.2, AC-10. Tests: TC-19, TC-20.

```mermaid
sequenceDiagram
    actor B as User B
    participant API as Django API
    participant DB as PostgreSQL

    B->>API: GET /api/v1/users/me/notes/{noteId owned by A}
    API->>DB: SELECT note WHERE id=? AND user_id = request.user
    DB-->>API: none
    API-->>B: 404 / 403 (no data leaked)

    B->>API: POST /api/v1/users/me/notes {text: 5001 chars}
    API-->>B: 400 NOTE_TOO_LONG (max 5000, plain text)
```

## 7d. Asset intake and publication (admin)

Source: §7.4, §7.6, ASSET-001…010.

```mermaid
sequenceDiagram
    actor CA as Content admin
    participant ADM as Admin API
    participant V as Manifest validator (Celery optional)
    actor CR as Clinical reviewer
    participant OBJ as Object storage / CDN

    CA->>ADM: register candidate (source URL, version, checksum, licence)
    alt licence / provenance unclear
        ADM-->>CA: REJECT (ASSET-003)
    end
    CA->>ADM: upload GLB + manifest (anatomy ID → node/mesh IDs, capabilities)
    ADM->>V: validate
    V->>V: every ID resolves? duplicates? mandatory metadata? bounds?
    alt broken refs / duplicate IDs / missing fields
        V-->>CA: REJECT with error list
    else ok
        V-->>ADM: technical QA passed
        ADM->>CR: request clinical review (terminology, laterality, relations)
        CR-->>ADM: approve
        ADM->>OBJ: publish immutable model_version
        ADM->>ADM: AuditEvent
    end
```

## Agent rules
- DO scope all `/users/me/*` queries by the authenticated user. NEVER accept a user ID from the client (§8.4).
- DO validate authorization, resource state and referenced IDs on every write.
- DO return stable error codes (e.g. `NOTE_TOO_LONG`, `PROFILE_NOT_PUBLISHED`, `MODEL_VERSION_MISMATCH`).
- DO NOT publish a model whose manifest has not passed automated validation AND manual interaction test (ASSET-007).
- DO debounce client search; paginate lists with a max page size.
