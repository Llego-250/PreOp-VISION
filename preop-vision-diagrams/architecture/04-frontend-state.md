# 04 — Frontend components and state

Source: SRS §4.2, §9.2, §9.3, §9.4.

```mermaid
flowchart TB
    PAGE["AnatomyExplorerPage<br/>(layout + coordination)"]

    subgraph STORES["Typed central state (serialisable only)"]
        AS["AnatomyStore<br/>selectedAnatomyId ★ single source of truth<br/>model/version, loadState, camera,<br/>visibleIds, isolatedGroup, opacity, mode"]
        SS["StudyStore<br/>openProfile+version, activeSection,<br/>appliedPreset, tourStep, reviewedSections,<br/>preStudySnapshot"]
    end

    TOP["TopNavigation / StatusNotch"]
    INFO["AnatomyInformationPanel<br/>(left)"]
    TREE["AnatomyModulePanel<br/>tree + coverage badges (right)"]
    BAR["ViewerControlBar<br/>(bottom)"]
    GUIDE["OrganStudyGuide"]
    TOUR["GuidedTourRunner"]
    NOTES["StudyNotesPanel"]

    subgraph VIEWER["HumanBodyViewer (R3F Canvas)"]
        ADAPTER["ModelAssetAdapter<br/>anatomyId ⇄ Object3D map<br/>capability enforcement<br/>Three.js refs live ONLY here"]
        SCENE["Scene, loader, raycaster,<br/>camera controls, highlight"]
    end

    API[["API client (/api/v1)"]]

    PAGE --> TOP & INFO & TREE & BAR & GUIDE & NOTES & VIEWER
    GUIDE --> TOUR

    TOP -- "search select → setSelected(id)" --> AS
    TREE -- "setSelected(id)" --> AS
    INFO -- "related link → setSelected(id)" --> AS
    GUIDE -- "chip → setSelected(id)<br/>applyPreset / revertPreset" --> AS
    TOUR -- "step → setSelected + camera" --> AS
    SCENE -- "hit test → adapter.resolve(mesh) → setSelected(id | none)" --> AS
    BAR -- "hide / isolate / opacity / reset" --> AS

    AS -- "subscribe" --> TOP & INFO & TREE & BAR & GUIDE
    AS -- "subscribe (selectors)" --> ADAPTER
    ADAPTER --> SCENE
    SS <--> GUIDE & TOUR
    STORES <--> API
```

## Agent rules
- DO route every selection through one action `setSelected(anatomyId)`. All panels, the viewer, the study guide and the notch read the same ID (FR-008, FR-021, AC-02).
- DO NOT put `Object3D`, `Mesh`, `Material` or any Three.js object into the store. Keep them in `ModelAssetAdapter` (§9.3).
- DO NOT trigger a React re-render per animation frame — use `useFrame` and refs (§9.4).
- DO capture `preStudySnapshot` before applying a preset or starting a tour; restore it on revert/exit (FR-042).
- DO keep selection when camera moves or panels collapse (FR-005, FR-026).
- DO dispose geometries, materials and textures on model replace / unmount (§9.4, R-08). Cap device pixel ratio.
- DO externalise all UI strings (NFR-014).
- Local selection → all panels updated within 300 ms p95 (NFR-003).
