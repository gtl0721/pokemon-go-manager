# Supabase Step 2

本目錄定義 Pokémon GO Manager 的資料庫基準：PostgreSQL schema、RLS、private Storage bucket、完整 species master 與人工確認辨識結果的 RPC。尚未建立或連結任何遠端 Supabase project，也尚未部署 migrations。

## Step 2 範圍

- 8 張主要 `public` tables 與必要 foreign keys、constraints、indexes
- `updated_at` 與新使用者 profile triggers
- user-owned tables 的 Row Level Security
- authenticated-only 的完整 National Pokédex species master 與搜尋 RPC
- private `pokemon-screenshots` Storage bucket 與使用者路徑隔離
- 可重現的 #0001～#1025 species catalog migration 與 reset-time assertion
- `confirm_recognition_job` transaction RPC
- 靜態安全審查與可回滾 SQL 驗證腳本

不包含 Auth UI、Web client、Upload API、OCR repository integration 或遠端部署。

## Migration 順序

1. `20260730000100_extensions_and_functions.sql`：`pgcrypto`、`pg_trgm`、`set_updated_at`
2. `20260730000200_core_tables.sql`：8 張主要 tables、constraints、foreign keys
3. `20260730000300_indexes_and_triggers.sql`：indexes、updated-at triggers、profile trigger
4. `20260730000400_row_level_security.sql`：privileges、RLS 與 policies
5. `20260730000500_storage_bucket_and_policies.sql`：private bucket 與 Storage policies
6. `20260730000600_confirm_recognition_rpc.sql`：安全確認 RPC 與 execute privileges
7. `20260730000700_upload_foundation.sql`：upload reservation 與 finalize RPC
8. `20260730000800_vision_worker_foundation.sql`：Worker queue 與 completion RPC
9. `20260731000100_appraisal_recognition_fields.sql`：Appraisal 欄位與 RPC extension
10. `20260801000100_pokemon_species_master.sql`：正式物種 schema、RLS 與搜尋 RPC
11. `20260801000200_pokemon_species_catalog.sql`：固定來源的 1025 筆物種資料

Migration 應依檔名順序套用，不需要人工插入中間步驟。

## Schema 關係與資料表用途

完整 ER diagram、ownership chain 與刪除行為見 [`docs/database-schema.md`](../docs/database-schema.md)。

| Table | 用途 |
|---|---|
| `profiles` | `auth.users` 的應用程式 profile |
| `pokemon_species` | 全使用者共用的 #0001～#1025 正式物種主檔 |
| `uploads` | 使用者上傳圖片的 metadata |
| `recognition_jobs` | 每次辨識工作與重試歷史 |
| `recognition_fields` | 欄位級 OCR 原始值、正規化值與人工確認值 |
| `pokemon_instances` | 使用者正式收藏的 Pokémon instance |
| `pokemon_instance_moves` | Instance 目前的招式 slots |
| `pokemon_observations` | Append-only 的歷史觀察快照 |

## RLS 設計

- `profiles`：owner `SELECT`、`UPDATE`；由 Auth trigger 建立，不開放 client `INSERT`
- `pokemon_species`：僅 `authenticated` 可讀取 `is_selectable=true`；不開放一般使用者寫入
- `uploads`：owner `SELECT`、`INSERT`、`UPDATE`；不開放 `DELETE`
- `recognition_jobs`：經 `uploads.user_id` 只允許 owner `SELECT`
- `recognition_fields`：經 job → upload ownership chain 只允許 owner `SELECT`
- `pokemon_instances`：owner `SELECT`、`INSERT`、`UPDATE`；沒有直接 `DELETE`
- `pokemon_instance_moves`：經 instance ownership 允許 owner CRUD
- `pokemon_observations`：經 instance ownership 只允許 owner `SELECT`、`INSERT`

一般 client 不可寫 recognition jobs/fields；server/worker 透過受信任的 server-side 流程處理。

## Storage

Bucket：`pokemon-screenshots`

- Private：`true`（資料庫欄位 `"public" = false`）
- 單檔上限：15 MiB
- MIME：`image/jpeg`、`image/png`、`image/webp`

Object name 格式：

```text
{user_id}/{yyyy}/{mm}/{uuid}.{ext}
```

範例：

```text
550e8400-e29b-41d4-a716-446655440000/2026/07/abc.jpg
```

Bucket ID 已由 `bucket_id` 分離，object name 不可再加上 `pokemon-screenshots/`。Storage policies 使用第一層目錄與 `auth.uid()` 比對。第一版允許 owner 刪除自己的 object，但正式環境應由 server-side cleanup workflow 協調 Storage 與 `uploads` metadata 清理。

## Species master

完整 1025 筆資料由
`20260801000200_pokemon_species_catalog.sql` 隨 migration 建立；
`supabase/seed.sql` 在 reset 時再次檢查筆數。資料來源、固定 commit、SHA-256
與重建指令見 [`docs/pokemon-species-master.md`](../docs/pokemon-species-master.md)。
Web runtime 不會呼叫外部 Pokémon API。

本機 stack 建立後：

```powershell
supabase db reset --local
```

手動連線時也可執行：

```powershell
psql "$env:SUPABASE_DB_URL" -v ON_ERROR_STOP=1 -f supabase/seed.sql
```

不要將真實連線字串寫入 repository。

## `confirm_recognition_job` RPC

RPC 只授權 `authenticated`：

- 從 `auth.uid()` 取得 user，不接受 `user_id` 參數
- 以 `FOR UPDATE` 鎖定 job 與 upload，避免重複確認
- 驗證 job/upload 都是 `needs_review`
- 驗證 species 與 existing instance owner
- 建立或更新 instance
- 招式採「完整 replacement」：刪除該 instance 的全部既有 moves，再插入 `p_moves`
- 建立 observation、更新指定 recognition fields、確認 job/upload
- 任一步失敗時由 PostgreSQL transaction rollback 全部變更

沒有出現在 `p_confirmed_fields` 的欄位不會被捏造為已確認。

## Boolean `null`

`is_shiny`、`is_lucky`、`is_shadow`、`is_purified`、`is_favorite`、`is_best_buddy` 都允許 `null`。`null` 表示辨識結果 unknown，不得當成 `false`。

## Soft delete

`pokemon_instances` 不提供 RLS `DELETE` policy。收藏移除使用 `status = 'deleted'`；`transferred` 與 `traded` 也保留歷史。Moves 可刪除以便替換 slot，Observations 不可 update/delete。

## 本地重建與驗證

需要 Supabase CLI 與可用的 Docker daemon：

```powershell
supabase start
supabase db reset --local
supabase db lint --local
```

手動 SQL 驗證腳本位於 `supabase/tests/database.sql`，必須在 migrations 與 seed 套用後，以具有測試資料庫管理權限的本地連線執行：

```powershell
psql "$env:SUPABASE_DB_URL" -v ON_ERROR_STOP=1 -f supabase/tests/database.sql
```

腳本包在 transaction 中並於最後 rollback。

## Link 與遠端 migration

只有在使用者明確指定 project 後才可操作：

```powershell
supabase login
supabase link --project-ref <project-ref>
supabase db push --dry-run
supabase db push
```

執行前必須再次確認 project ref 與環境。不得對 production 執行 `db reset --linked`。本 Step 2 沒有執行以上命令，遠端 migration 狀態未知。

## 安全注意事項

- 不在 Git 保存 database password、JWT secret、anon key 或 service-role key
- Service role 只能存在於受信任的 server/worker runtime，絕不可暴露到前端
- `SECURITY DEFINER` functions 固定 `search_path`，並收緊 execute privileges
- Storage 與 user-owned rows 都依 `auth.uid()` 隔離
- OCR 結果必須經人工確認 RPC，不能直接寫入正式收藏
- 安全審查清單見 [`docs/security-review-step2.md`](../docs/security-review-step2.md)
