# OCR Review workflow

The review UI is available at `/dashboard/review` for signed-in users. It lists
only `recognition_jobs` in `needs_review` that are visible through the existing
row-level security policies, oldest completed job first.

```text
Upload
  → recognition_jobs
  → recognition_fields
  → needs_review
  → Review UI
  → confirm_recognition_job RPC
  → pokemon_instances + pokemon_observations
```

## Review flow

1. Open **OCR Review** from the dashboard navigation.
2. Select a pending review to inspect its screenshot, recognized values,
   confidence, missing fields, OCR method, and timing metadata.
3. Correct only the supported fields:
   - displayed name
   - Pokémon species
   - CP
   - current and maximum HP
   - shiny, lucky, shadow, purified, favorite, and best buddy flags
4. Leave a field blank or a boolean set to **Unknown** when the screenshot does
   not provide reliable evidence. Unknown is stored as `null`, not `false`.
5. Confirm the review. The server validates the form and invokes the existing
   `confirm_recognition_job` RPC in one database transaction.

The displayed name and species are deliberately separate. A nickname is never
automatically promoted to a canonical species. Species choices come from the
existing `pokemon_species` table.

## Security model

- All review reads use the authenticated SSR Supabase client and the existing
  RLS policies.
- Screenshots remain in the private Storage bucket. The server creates a
  five-minute signed URL for each displayed image.
- Confirmation is performed by a Server Action. The browser cannot insert a
  Pokémon instance, observation, or recognition result directly.
- No service-role key is used by the web application.
- RPC and database error details are not returned to the browser.

If a signed URL cannot be created, the review remains usable and shows an image
fallback. Jobs that are missing, already confirmed, or not owned by the current
user return the standard not-found page.

## Confirmation contract

The Server Action calls the existing RPC with this signature:

```sql
confirm_recognition_job(
  p_job_id uuid,
  p_species_id bigint,
  p_pokemon_data jsonb,
  p_moves jsonb default '[]'::jsonb,
  p_confirmed_fields jsonb default '{}'::jsonb,
  p_existing_pokemon_instance_id uuid default null
) returns uuid
```

The RPC remains responsible for ownership checks, species validation, creating
the collection record and observation, updating confirmed recognition fields,
and moving the upload and recognition job to `confirmed`.

## Verification

Web tests cover mapping OCR rows into review data, null and unknown handling,
validation, the exact RPC payload, authentication and sanitized failures,
signed URL fallback, and form behavior. Run:

```powershell
pnpm typecheck:web
pnpm lint:web
pnpm test:web
pnpm build:web
```
