# 02 — System architecture (containers)

Source: SRS §8.1, §8.2, §9.1, §12.3, NFR-013.

```mermaid
flowchart TB
    U(["Browser — WebGL2<br/>Chrome / Edge / Firefox / Safari"])

    subgraph FE["Frontend SPA — React + TypeScript + Vite"]
        R3F["3D viewer<br/>Three.js + React Three Fiber + Drei"]
        ST["Shared state<br/>Zustand OR Redux Toolkit (pick one)"]
        UI["Panels, study guide, tour runner"]
    end

    subgraph BE["Backend — Django + Django REST Framework"]
        AUTH["Auth & RBAC"]
        CAT["Anatomy catalogue API"]
        MAN["Model manifest API"]
        STUDY["Study profiles / tours API"]
        ME["/users/me — progress, bookmarks, notes"]
        ADM["Admin: review, publish, audit"]
    end

    DB[("PostgreSQL")]
    OBJ[("S3-compatible object storage<br/>GLB / glTF assets")]
    CDN["CDN"]
    Q["Celery + Redis<br/>(optional: manifest validation)"]
    OBS["Logging / monitoring<br/>(no note text, no tokens)"]

    U --> FE
    FE -- "HTTPS JSON /api/v1/*" --> BE
    FE -- "GLB download (asset_uri from manifest)" --> CDN
    CDN --> OBJ
    BE --> DB
    ADM -- "upload approved versions" --> OBJ
    ADM -. enqueue .-> Q
    Q -. results .-> DB
    BE --> OBS
    FE --> OBS
```

## Agent rules
- DO serve 3D models from object storage + CDN. DO NOT stream GLB files through Django workers (§8.2, NFR-013).
- DO keep API instances stateless; DO use `/api/v1/` prefix and publish OpenAPI docs (§8.4).
- DO pick exactly one state library and record the decision in `docs/adr/`.
- DO NOT introduce extra backends, GraphQL, websockets or a game engine — not in the approved stack.
- Celery/Redis are OPTIONAL — only for background manifest validation, never for rendering.
- DO NOT log passwords, tokens, note text or search input (NFR-011, §11.2).
