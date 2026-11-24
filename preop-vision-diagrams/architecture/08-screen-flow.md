# 08 — Screen flow, routes and APIs

Source: design canvas "PreOp Vision — Web App" (12 screens), SRS §4, §8.3, Test Plan TC-01…TC-24.

```mermaid
flowchart LR
    MAIN["Landing page<br/>/"] --> SIN["Sign in<br/>/signin"]
    MAIN --> SUP["Sign up<br/>/signup"]
    SUP --> SIN
    SIN --> DASH["Dashboard<br/>/dashboard<br/>GET users/me/study-progress"]

    DASH --> EXP
    DASH --> LIB
    DASH --> BMK

    subgraph WS["Anatomy Explorer workspace — ONE route /explorer (FR-001)"]
        EXP["Anatomy Explorer<br/>GET anatomy/systems, structures<br/>GET models/{id}/manifest"]
        VIEW["3D Organ Viewer state<br/>presets + guided tour<br/>GET tours?structure=, tours/{id}"]
        DET["Anatomy Details panel<br/>GET anatomy/structures/{id}<br/>notes + bookmarks"]
        EXP <--> VIEW
        EXP <--> DET
    end

    OVR["Organ Overview — e.g. Liver<br/>/study/:profileId<br/>GET study-profiles/{id}<br/>PUT users/me/study-progress/{id}"]

    LIB["Search & Library<br/>/library<br/>GET anatomy/structures?search=<br/>GET study-profiles"]
    BMK["Bookmarks & History<br/>/bookmarks<br/>users/me/bookmarks, notes"]
    LRN["Learning Resources<br/>/learn<br/>⚠ not defined in SRS"]:::todo
    SET["Profile & Settings<br/>/settings"]

    EXP -- "Study this organ" --> OVR
    OVR -- "open in 3D (selection kept)" --> VIEW
    LIB -- "select result → same anatomy ID" --> EXP
    BMK --> EXP
    DASH --> LRN
    DASH --> SET

    ADMIN["Admin console<br/>/admin (content + system admin only)<br/>⚠ no design yet"]:::todo

    classDef todo fill:#fff4d6,stroke:#b7891b,stroke-dasharray:4 3;
```

## Role visibility

| Screen | Learner | Clinician | Educator | Content admin | System admin |
|---|---|---|---|---|---|
| Landing, Sign in/up | ✓ | ✓ | ✓ | ✓ | ✓ |
| Dashboard, Explorer, Organ study, Library, Bookmarks, Settings | ✓ | ✓ | ✓ | ✓ | ✓ |
| Educator coverage view of learners | – | – | ✓ | – | – |
| Admin: catalogue, models, profiles, tours, review/publish | – | – | – | ✓ | – |
| Admin: accounts, roles, config | – | – | – | – | ✓ |

## Agent rules
- DO implement Explorer, 3D Organ Viewer and Anatomy Details as states/panels of ONE workspace route — not separate pages that reset the model (FR-001, FR-014).
- DO preserve the selected anatomy ID when moving between Library, Organ Overview and the workspace (FR-008).
- DO follow the responsive rules: ≥1280 px three columns; 768–1279 px drawers; <768 px single column + drawers/tabs; never horizontal scroll (§4.3, TC-22).
- DO NOT build "Learning Resources" content or the Admin console UI until the product owner confirms scope — both are flagged ⚠.
- DO NOT add surgical-practice, scan-upload or patient screens to any route.
