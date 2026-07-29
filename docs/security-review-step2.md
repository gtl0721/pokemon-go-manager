# Step 2 Security Review

Review type: static SQL and repository review.

Runtime RLS/Storage execution was not performed because the Supabase CLI is not installed and the Docker Desktop Linux engine is not running. `PASS (static)` means the migration text and privilege model satisfy the check; it does not claim successful deployment to a local or remote database.

| # | Check | Result | Evidence |
|---:|---|---|---|
| 1 | All user-owned tables enable RLS | PASS (static) | RLS migration enables profiles, uploads, jobs, fields, instances, moves, observations; species also enables RLS |
| 2 | No `using (true)` on user-owned tables | PASS (static) | The only `using (true)` policy is authenticated read-only access to shared `pokemon_species` |
| 3 | No cross-user update | PASS (static) | Profiles/uploads/instances use `auth.uid()` in both `USING` and `WITH CHECK`; nested resources verify parent ownership |
| 4 | Recognition jobs are owner-select only | PASS (static) | Policy follows job → upload and compares `uploads.user_id` to `auth.uid()` |
| 5 | Recognition fields are owner-select only | PASS (static) | Policy follows field → job → upload ownership chain |
| 6 | Storage is isolated by `auth.uid()` path | PASS (static) | SELECT/INSERT/UPDATE/DELETE require bucket ID and first folder segment equal to `auth.uid()` |
| 7 | Bucket is private | PASS (static) | Migration upserts `"public" = false` |
| 8 | Service role is absent from frontend | PASS (static) | No service-role credential or frontend integration is present; documentation limits it to trusted server/worker runtimes |
| 9 | `SECURITY DEFINER` has fixed `search_path` | PASS (static) | `handle_new_user`: `public, auth`; confirmation RPC: `public, auth, pg_temp` |
| 10 | RPC derives ownership from `auth.uid()` | PASS (static) | RPC rejects null `auth.uid()` and accepts no `user_id` parameter |
| 11 | RPC locks the job row | PASS (static) | Job and upload are selected `FOR UPDATE` |
| 12 | RPC prevents duplicate confirmation | PASS (static) | Locked job and upload must both have `needs_review` status |
| 13 | RPC rejects cross-user existing instance | PASS (static) | Existing instance lookup requires `instance.user_id = auth.uid()` |
| 14 | No hardcoded secret | PASS (static) | No keys, passwords, JWT secrets, or connection strings are present |
| 15 | No destructive schema drop | PASS (static) | Migrations contain no `DROP TABLE`, `DROP SCHEMA`, or destructive reset |
| 16 | Instances have no DELETE policy | PASS (static) | Only SELECT/INSERT/UPDATE are granted and defined |
| 17 | Observations have no UPDATE/DELETE policy | PASS (static) | Only SELECT/INSERT are granted and defined |
| 18 | Unknown booleans remain nullable | PASS (static) | All OCR-derived instance boolean columns omit `NOT NULL` and preserve `null` |

## Function privilege review

- `public.set_updated_at()` is `SECURITY INVOKER`; direct execute is revoked from API roles.
- `public.handle_new_user()` is a narrowly scoped trigger function; direct execute is revoked.
- `public.confirm_recognition_job(...)` revokes execute from `public` and `anon`, then grants only to `authenticated`.
- No function uses dynamic SQL.

## Residual validation

The following require a local Supabase runtime and remain unverified:

- PostgreSQL parser/plpgsql runtime validation
- Actual RLS behavior under generated JWT claims
- Storage schema/helper compatibility in the selected Supabase image
- Transaction rollback and concurrent confirmation behavior
- `supabase db lint` output
- Manual SQL test execution
