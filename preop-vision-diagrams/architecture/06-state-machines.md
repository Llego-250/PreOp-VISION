# 06 — State machines

## 6a. Content lifecycle (structures, study profiles, tours, model assets)

Source: SRS §6.4, §7.6, §8.2, AC-11.

```mermaid
stateDiagram-v2
    [*] --> Draft : content admin creates
    Draft --> InReview : submit for review
    InReview --> Draft : changes requested
    InReview --> Approved : clinical reviewer + technical QA approve
    Approved --> Published : content admin publishes
    Published --> Retired : retire
    Published --> NewVersionDraft : edit (creates version n+1)
    NewVersionDraft --> InReview : submit
    Retired --> [*]

    note right of InReview
        Requires: named clinical reviewer,
        review date, version, learner level,
        references, educational-use notice
    end note
    note right of Published
        Immutable. Visible to learners.
        Every transition writes an AuditEvent.
    end note
```

## 6b. Guided tour runner (`GuidedTourRunner`)

Source: FR-041, FR-042, AC-09, TC-17.

```mermaid
stateDiagram-v2
    [*] --> Idle
    Idle --> Snapshotting : startTour(tourId)
    Snapshotting --> Step : save selection, camera,<br/>visibility, opacity
    Step --> Step : next / previous<br/>(apply step text, targetIds, camera preset)
    Step --> StepDisabled3D : step target not mapped<br/>in loaded model_version
    StepDisabled3D --> Step : next / previous
    Step --> Restoring : exit OR finish
    StepDisabled3D --> Restoring : exit
    Restoring --> Idle : restore snapshot exactly
    Idle --> [*]

    note right of Step
        No scoring, no timer,
        no pass/fail. Notch shows "study tour".
    end note
```

## 6c. Viewer model load

Source: FR-016, FR-027, FR-028, §9.4.

```mermaid
stateDiagram-v2
    [*] --> CheckWebGL2
    CheckWebGL2 --> Unsupported : no WebGL2
    CheckWebGL2 --> FetchManifest : ok
    FetchManifest --> Loading : manifest valid
    FetchManifest --> Error : invalid / network
    Loading --> Ready : GLB parsed, adapter mapped, camera framed
    Loading --> Error : download / parse failure
    Error --> FetchManifest : Retry (keep anatomy context)
    Ready --> Disposing : model replaced / unmount
    Disposing --> FetchManifest : new model
    Disposing --> [*]
    Unsupported --> [*]
```

## Agent rules
- DO enforce lifecycle transitions server-side; non-admins get 403 on any publish/alter call (AC-11).
- DO NOT let learners or educators see Draft / InReview / Retired content (FR-007, FR-047).
- DO NOT add scoring, timers, or completion grades to tours.
- DO always restore the pre-tour snapshot on exit — including from a disabled step.
- DO show progress during loading and a Retry on error; never lose the selected anatomy ID.
