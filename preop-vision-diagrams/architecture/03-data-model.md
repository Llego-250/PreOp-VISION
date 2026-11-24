# 03 — Data model (ER diagram)

Source: SRS §7.5, §11.1, §6.4.

```mermaid
erDiagram
    USER ||--o{ USER_ROLE : has
    ROLE ||--o{ USER_ROLE : grants
    ROLE ||--o{ ROLE_PERMISSION : includes
    PERMISSION ||--o{ ROLE_PERMISSION : in

    ANATOMY_SYSTEM ||--o{ ANATOMY_STRUCTURE : contains
    ANATOMY_STRUCTURE ||--o{ ANATOMY_STRUCTURE : "parent of"
    ANATOMY_STRUCTURE ||--o{ STRUCTURE_RELATION : source
    ANATOMY_STRUCTURE ||--o{ STRUCTURE_RELATION : target

    MODEL_ASSET ||--o{ MODEL_COMPONENT : "maps"
    ANATOMY_STRUCTURE ||--o{ MODEL_COMPONENT : "mapped by"
    MODEL_ASSET ||--o{ VISIBILITY_GROUP : declares

    ANATOMY_STRUCTURE ||--o{ ORGAN_STUDY_PROFILE : "studied in"
    MODEL_ASSET ||--o{ ORGAN_STUDY_PROFILE : "exact version target"
    ORGAN_STUDY_PROFILE ||--|{ STUDY_SECTION : "13 ordered"
    STUDY_SECTION |o--o| VIEW_PRESET : "may define"
    ORGAN_STUDY_PROFILE ||--o{ GUIDED_TOUR : has
    GUIDED_TOUR ||--|{ TOUR_STEP : "ordered steps"
    TOUR_STEP |o--o| VIEW_PRESET : uses

    USER ||--o{ STUDY_PROGRESS : owns
    ORGAN_STUDY_PROFILE ||--o{ STUDY_PROGRESS : "version studied"
    USER ||--o{ BOOKMARK : owns
    USER ||--o{ STUDY_NOTE : owns
    ANATOMY_STRUCTURE ||--o{ BOOKMARK : "on"
    ANATOMY_STRUCTURE ||--o{ STUDY_NOTE : "on"

    USER ||--o{ CONTENT_REVIEW : "reviews as"
    USER ||--o{ AUDIT_EVENT : "actor of"

    USER {
        uuid id PK
        string email
        string password_hash
        string display_name
        string status
    }
    ANATOMY_STRUCTURE {
        string id PK "stable anatomy ID, immutable"
        string parent_id FK
        string system_id FK
        string name
        string slug
        json synonyms
        text description
        text location
        text function
        string review_state
        int version
    }
    STRUCTURE_RELATION {
        string source_id FK
        string target_id FK
        string relation_type "anterior_to, supplies, drains_to, innervates"
    }
    MODEL_ASSET {
        string model_id PK
        string model_version PK "immutable"
        string asset_uri
        string checksum
        string license_identifier
        string attribution_text
        string clinical_review_status
        string technical_review_status
        string publication_status
    }
    MODEL_COMPONENT {
        string model_id FK
        string model_version FK
        string anatomy_id FK
        json scene_node_ids
        json mesh_ids
        string laterality
        json capability_flags "selectable, highlightable, hideable, isolatable, opacity"
        string validation_status
    }
    VISIBILITY_GROUP {
        string model_id FK
        string name
        json component_ids
        json dependency_rules
    }
    ORGAN_STUDY_PROFILE {
        uuid id PK
        string structure_id FK
        string model_version FK
        int version
        string state
        string clinical_reviewer
        date review_date
        string learner_level
    }
    STUDY_SECTION {
        uuid id PK
        string section_type "1..13 fixed order"
        int order
        text body_text
        json linked_structure_ids
        json references
    }
    VIEW_PRESET {
        uuid id PK
        json camera "position, target"
        json visible_ids
        string isolated_group
        json opacity_by_component
    }
    GUIDED_TOUR {
        uuid id PK
        string title
        int version
        string state
    }
    TOUR_STEP {
        int order
        text text
        json target_ids
    }
    STUDY_PROGRESS {
        uuid user_id FK
        uuid profile_id FK
        int profile_version
        json reviewed_section_ids
        datetime last_opened
    }
    STUDY_NOTE {
        uuid user_id FK
        string structure_id FK
        text note_text "plain, max 5000"
    }
    BOOKMARK {
        uuid user_id FK
        string structure_id FK
    }
    CONTENT_REVIEW {
        string content_ref
        uuid reviewer_id FK
        date review_date
        string decision
    }
    AUDIT_EVENT {
        uuid actor_id FK
        string action
        string entity
        datetime timestamp
        text change_summary
    }
```

## Agent rules
- DO treat `AnatomyStructure.id` and `(model_id, model_version)` as immutable. Edits create a new version; never mutate a published row.
- DO link every profile, tour and preset to an EXACT model version (ASSET-010). Never "latest".
- DO store `profile_version` in StudyProgress so users can be told when a newer version is published (§6.4).
- DO enforce note length ≤ 5,000 chars server-side and store as plain text (FR-045).
- DO NOT add patient, diagnosis, image or attachment fields to any table (NFR-008).
- DO NOT derive anatomy IDs from mesh names or external repo filenames (§7.4).
- Notes are hard-deleted with the account (§11.3).
