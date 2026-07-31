# Step 2 Database Schema

## ER diagram

```mermaid
erDiagram
  AUTH_USERS ||--|| PROFILES : "owns"
  AUTH_USERS ||--o{ UPLOADS : "uploads"
  AUTH_USERS ||--o{ POKEMON_INSTANCES : "collects"
  UPLOADS ||--o{ RECOGNITION_JOBS : "processed by"
  RECOGNITION_JOBS ||--o{ RECOGNITION_FIELDS : "extracts"
  POKEMON_SPECIES ||--o{ POKEMON_INSTANCES : "classifies"
  UPLOADS o|--o{ POKEMON_INSTANCES : "source image"
  POKEMON_INSTANCES ||--o{ POKEMON_INSTANCE_MOVES : "has"
  POKEMON_INSTANCES ||--o{ POKEMON_OBSERVATIONS : "observed as"
  UPLOADS o|--o{ POKEMON_OBSERVATIONS : "evidence"

  AUTH_USERS {
    uuid id PK
  }
  PROFILES {
    uuid id PK,FK
    text display_name
    smallint trainer_level
    text locale
  }
  POKEMON_SPECIES {
    bigint id PK
    integer dex_number
    text form_key
    text name_zh_tw
  }
  UPLOADS {
    uuid id PK
    uuid user_id FK
    text storage_path
    text upload_status
  }
  RECOGNITION_JOBS {
    uuid id PK
    uuid upload_id FK
    text status
  }
  RECOGNITION_FIELDS {
    uuid id PK
    uuid job_id FK
    text field_name
    jsonb confirmed_value
  }
  POKEMON_INSTANCES {
    uuid id PK
    uuid user_id FK
    bigint species_id FK
    uuid source_upload_id FK
    text status
  }
  POKEMON_INSTANCE_MOVES {
    uuid id PK
    uuid pokemon_instance_id FK
    text move_slot
  }
  POKEMON_OBSERVATIONS {
    uuid id PK
    uuid pokemon_instance_id FK
    uuid upload_id FK
    timestamptz observed_at
  }
```

## Table responsibilities

| Table | Responsibility |
|---|---|
| `profiles` | Application-visible user settings paired 1:1 with `auth.users` |
| `pokemon_species` | Shared, read-only National Pokédex #0001–#1025 species master |
| `uploads` | Storage object metadata and upload lifecycle |
| `recognition_jobs` | Worker/parser attempts and job lifecycle |
| `recognition_fields` | Field-level raw, normalized, and confirmed OCR values |
| `pokemon_instances` | Current user-owned collection state |
| `pokemon_instance_moves` | Current move slots; replaced atomically during confirmation |
| `pokemon_observations` | Append-only historical snapshots |

## Ownership chain

```text
auth.users.id
├── profiles.id
├── uploads.user_id
│   └── recognition_jobs.upload_id
│       └── recognition_fields.job_id
└── pokemon_instances.user_id
    ├── pokemon_instance_moves.pokemon_instance_id
    └── pokemon_observations.pokemon_instance_id
```

`pokemon_species` is shared metadata. Observation and instance references to uploads are additionally checked against upload ownership on client writes.

## RLS access matrix

| Table | SELECT | INSERT | UPDATE | DELETE |
|---|---|---|---|---|
| `profiles` | Owner | — | Owner | — |
| `pokemon_species` | Authenticated | — | — | — |
| `uploads` | Owner | Owner | Owner | — |
| `recognition_jobs` | Owner via upload | Server only | Server only | — |
| `recognition_fields` | Owner via job/upload | Server only | RPC/server | — |
| `pokemon_instances` | Owner | Owner | Owner | — |
| `pokemon_instance_moves` | Owner via instance | Owner | Owner | Owner |
| `pokemon_observations` | Owner via instance | Owner | — | — |

Storage objects use the first folder segment of `name` as the user ID and require it to equal `auth.uid()`.

## Delete behavior

| Parent/reference | Behavior |
|---|---|
| `auth.users` → profile/uploads/instances | `ON DELETE CASCADE` |
| upload → recognition jobs | `ON DELETE CASCADE` |
| job → recognition fields | `ON DELETE CASCADE` |
| species → instances | `ON DELETE RESTRICT` |
| upload → instance source | `ON DELETE SET NULL` |
| instance → moves/observations | `ON DELETE CASCADE` |
| upload → observation evidence | `ON DELETE SET NULL` |

Client-facing collection deletion is soft delete through `pokemon_instances.status = 'deleted'`.

## Upload and job states

```mermaid
stateDiagram-v2
  [*] --> uploaded
  uploaded --> queued
  queued --> processing
  processing --> needs_review
  needs_review --> confirmed
  uploaded --> failed
  queued --> failed
  processing --> failed
```

```mermaid
stateDiagram-v2
  [*] --> queued
  queued --> processing
  processing --> needs_review
  needs_review --> confirmed
  queued --> failed
  processing --> failed
```

Constraints restrict valid status values. State-transition enforcement remains a server/worker responsibility in Step 2.

## Step 5 queue extensions

Step 5 keeps the same formal job states and adds `max_attempts`,
`heartbeat_at`, `lease_expires_at`, `next_attempt_at`, engine/pipeline versions,
bounded output metadata, and job confidence. Existing `locked_by`, `locked_at`,
`started_at`, and `finished_at` columns are reused for worker identity, claim
time, first processing time, and terminal time.

Queue writes use service-role-only RPCs with fixed search paths. A claim uses
`FOR UPDATE SKIP LOCKED`; heartbeat, completion, and failure require the same
worker and a live lease. Successful OCR writes unconfirmed fields atomically and
stops at `needs_review`. See [`vision-worker.md`](vision-worker.md).

## Confirmation transaction

```mermaid
flowchart TD
  A["Authenticated RPC call"] --> B["Read auth.uid()"]
  B --> C["Lock owned job and upload FOR UPDATE"]
  C --> D{"Both needs_review?"}
  D -- No --> X["Raise exception / rollback"]
  D -- Yes --> E["Validate species and optional existing instance owner"]
  E --> F["Create or update Pokémon instance"]
  F --> G["Replace all move slots from p_moves"]
  G --> H["Append observation"]
  H --> I["Update only supplied confirmed fields"]
  I --> J["Confirm job and upload"]
  J --> K["Return pokemon_instance_id"]
```

Any cast, constraint, ownership, or status error raises an exception and rolls back the complete function call.
