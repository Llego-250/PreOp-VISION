# 05 — Capability gating (when a 3D control is allowed)

Source: SRS §2.4, §7.3, FR-023, FR-024, FR-030, FR-034, FR-035, FR-047. Tests: TC-09, TC-13.

```mermaid
flowchart TD
    A(["User acts on a structure<br/>(click mesh / chip / tree / control)"]) --> B{"Click came from<br/>a 3D mesh?"}

    B -- yes --> C{"Mesh resolves to an anatomy ID<br/>in the loaded manifest?"}
    C -- no --> C1["Assign NO anatomy ID<br/>keep current selection<br/>(FR-024)"]:::bad
    C -- yes --> D
    B -- no --> D{"Structure has a ModelComponent<br/>for the LOADED model_version?"}

    D -- no --> T["TEXT-ONLY mode<br/>select in catalogue + panels<br/>3D controls disabled with reason<br/>'Not separately modelled in this asset'"]:::warn
    D -- yes --> E{"Requested operation"}

    E -->|select / highlight| F{"selectable / highlightable<br/>flag = true?"}
    E -->|hide / show| G{"hideable = true?"}
    E -->|isolate| H{"isolatable = true AND<br/>valid visibility_group declared?"}
    E -->|opacity| I{"opacity-adjustable = true?"}

    F -- yes --> OK["Apply to ALL meshes<br/>mapped to this ID"]:::good
    G -- yes --> OK
    H -- yes --> OK
    I -- yes --> OK2["Apply 10–100 %, step ≤10 %<br/>only to this component/group"]:::good

    F -- no --> DIS["Disable control +<br/>tooltip explaining why<br/>(FR-034)"]:::warn
    G -- no --> DIS
    H -- no --> DIS
    I -- no --> DIS

    classDef good fill:#e3f4e8,stroke:#2e7d4f;
    classDef warn fill:#fff4d6,stroke:#b7891b;
    classDef bad fill:#fde2e2,stroke:#c0392b;
```

## Agent rules
- DO read capabilities ONLY from the manifest `capabilities` / `capability_flags`. NEVER infer them from mesh names, hierarchy or geometry (§7.3, FR-035).
- DO apply each operation to every mesh mapped to the anatomy ID (one ID → many meshes).
- DO keep text content readable even when 3D is unavailable (FR-047).
- DO NOT fake an operation (e.g., tint a fused mesh to "pretend" isolation). Disable and explain instead (§2.4).
- DO NOT hide the control silently — render it disabled with an accessible reason (tooltip + aria-describedby).
- A fused whole-body mesh = view-only. All component controls stay disabled until segmented assets ship.
