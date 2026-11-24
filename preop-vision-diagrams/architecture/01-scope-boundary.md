# 01 — Scope boundary (what to build / what NOT to build)

Source: SRS v2.0 §2.1, §2.2, §3.1. Acceptance: AC-01, TC-24.

```mermaid
flowchart TB
    subgraph Users["Users (SRS §3.1)"]
        L["Learner / student"]
        C["Clinician / professional"]
        E["Educator"]
        CA["Content administrator"]
        SA["System administrator"]
    end

    subgraph IN["IN SCOPE — PreOp Vision"]
        P1["Anatomy Explorer workspace<br/>(single route, 3 columns)"]
        P2["Generic full-body GLB model<br/>orbit / zoom / pan / reset / fullscreen"]
        P3["Catalogue, search, structure tree,<br/>synchronised selection"]
        P4["Capability-gated hide / isolate / opacity"]
        P5["Organ study profiles (13 sections),<br/>view presets, guided tours"]
        P6["Study progress, bookmarks,<br/>private plain-text notes"]
        P7["Accounts, RBAC, content review,<br/>publishing, audit log"]
    end

    subgraph OUT["OUT OF SCOPE — never build (SRS §2.2)"]
        X1["Surgical practice / rehearsal /<br/>simulation / scoring"]
        X2["Cutting, suturing, bleeding,<br/>deformable organs"]
        X3["Instruments, haptics, robotics,<br/>OR integration"]
        X4["MRI / CT / US / DICOM upload<br/>or segmentation"]
        X5["Patient-specific models, patient records,<br/>PACS, clinical data exchange"]
        X6["AI diagnosis or surgical recommendations"]
        X7["Intra-op navigation / tracking"]
        X8["Multi-user live shared 3D scene"]
    end

    P1 ~~~ P5
    P2 ~~~ P6
    P3 ~~~ P7
    X1 ~~~ X5
    X2 ~~~ X6
    X3 ~~~ X7
    X4 ~~~ X8
    Users -- "use" --> IN

    IN -. "must never call / contain" .-x OUT

    classDef out fill:#fde2e2,stroke:#c0392b,color:#7b1a1a;
    classDef inn fill:#e3f4e8,stroke:#2e7d4f,color:#123d22;
    class X1,X2,X3,X4,X5,X6,X7,X8 out;
    class P1,P2,P3,P4,P5,P6,P7 inn;
```

## Agent rules
- DO build only items in the green box. Each maps to FR-001…FR-047.
- DO NOT add any control, route, model field or API that touches a red-box item — even as a "placeholder" or "coming soon" button (AC-01).
- DO NOT accept file uploads of any medical image type. Notes are plain text only.
- DO show the educational-use notice ("Generic reference anatomy · Not for patient-specific planning") in the workspace and every Surgical anatomy section (AC-13).
- If a task seems to need a red-box item, STOP and ask the product owner.
