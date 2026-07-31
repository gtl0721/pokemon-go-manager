# Pokémon GO Manager

Pokémon GO 收藏管理專案的 monorepo。Step 1 建立可啟動、可測試的 Web 與 Vision Worker；Step 2 建立本地 Supabase schema 與安全政策，但尚未部署遠端。

## Monorepo 結構

- `apps/web`：Next.js App Router Web 應用
- `services/vision-worker`：FastAPI Vision Worker 骨架
- `packages/shared-types`：共用 TypeScript 型別
- `datasets`：資料集保留目錄
- `supabase`：Schema migrations、RLS、Storage policies、完整 species master 與 SQL tests
- `docs`、`scripts`、`.github`：文件、自動化與 CI 預留目錄

## 技術棧

- Next.js、React、TypeScript、Tailwind CSS、Vitest
- Python 3.11、FastAPI、Pydantic、pytest、Ruff、Mypy
- pnpm workspace
- Docker Compose（目前僅定義 Vision Worker）

## Windows 本機需求

- Node.js 與 pnpm
- Python 3.11 64-bit
- Git
- 專案專用虛擬環境：`D:\Python\env2`

Worker 的 pnpm scripts 不依賴 Windows Python Launcher 或系統預設
`python`。在 PowerShell 中可為目前終端明確指定 Python 3.11：

```powershell
$env:POKEMON_GO_WORKER_PYTHON = 'D:\Python\env2\Scripts\python.exe'
pnpm test:worker
```

解析順序為 `POKEMON_GO_WORKER_PYTHON`、目前啟用的 `VIRTUAL_ENV`，最後才是
repository 同層的本機 `env2`。若都不存在，指令會停止，不會靜默改用 Python
3.9。這是目前 PowerShell process 的環境變數，不需要修改 `.env`。

若尚未啟用 pnpm，可優先使用 Corepack；請勿混用 npm workspace。

```powershell
corepack enable
corepack prepare pnpm@latest --activate
pnpm install
```

## 啟動 Web

```powershell
pnpm dev:web
```

首頁預設為 <http://localhost:3000>。

## 啟動 Worker

```powershell
pnpm dev:worker
```

健康檢查為 <http://127.0.0.1:8000/health>。

## 測試與品質檢查

```powershell
pnpm test
pnpm lint
pnpm typecheck
pnpm build:web
pnpm --filter @pokemon-go-manager/shared-types exec tsc --noEmit
```

也可直接執行 Worker 工具：

```powershell
D:\Python\env2\Scripts\python.exe -m pytest services\vision-worker\tests
D:\Python\env2\Scripts\python.exe -m ruff check services\vision-worker
D:\Python\env2\Scripts\python.exe -m mypy services\vision-worker\app
```

## Step 1 已完成範圍

- Web 最小首頁、health helper 與單元測試
- FastAPI Worker 與 `GET /health`
- 共用 TypeScript 型別 package
- lint、typecheck、test 與 Docker 骨架
- Placeholder 資料與目錄

## Step 2 已完成範圍

- Supabase schema migrations
- RLS policies
- Private Storage bucket policy
- #0001～#1025 共 1025 個正式物種主檔與安全搜尋 RPC
- `confirm_recognition_job` confirmation RPC

Step 2 目前只有 repository 內的 SQL 與文件；尚未連結或部署任何遠端 Supabase project。

## Step 3 Authentication Foundation

- Supabase SSR browser/server clients 與 Next.js 16 Proxy session refresh
- Email + Password 登入、註冊、信箱驗證、忘記密碼、重設密碼與登出
- Server-side route protection、Profile 驗證與 Dashboard placeholder
- Zod validation、共用 Auth UI 與 Vitest/Testing Library 測試

環境設定、local Auth 測試與 production callback 說明請參閱
[`docs/authentication.md`](docs/authentication.md)。

## Step 4 Upload Foundation

- Local email confirmation and PKCE callback validation through Mailpit
- Private direct-to-Supabase-Storage screenshot uploads
- Database-owned reservations, idempotent finalization, and one queued recognition
  job per completed upload
- Protected `/uploads`, `/uploads/new`, and `/uploads/[id]` routes
- JPEG, PNG, and WebP validation with a 10 MB limit and dimension safeguards

Step 4 does not run OCR or create collection data. Architecture, local validation,
cleanup, and production notes are documented in
[`docs/uploads.md`](docs/uploads.md).

## Step 5 Vision Worker and OCR Foundation

- PostgreSQL queue claim with `FOR UPDATE SKIP LOCKED`, leases, heartbeat, retry,
  and stale recovery
- Private Storage streaming with real image-byte validation
- Deterministic OpenCV variants and PaddleOCR CPU integration
- Conservative Pokémon detail parsing with typed token polygons
- Transactional `recognition_fields` persistence ending at `needs_review`
- Liveness/readiness/version endpoints and a non-root Python 3.11 Docker image

Step 5 does not include automatic confirmation, collection writes, or
analytics. Architecture, security, test procedure, and current accuracy limits
are documented in [`docs/vision-worker.md`](docs/vision-worker.md).

## OCR Review UI

- Owner-scoped `needs_review` list and detail pages
- Five-minute signed URLs for screenshots in private Storage
- Nullable correction form backed by the existing Pokémon species catalog
- 250 ms debounce 的繁中／英文／slug／圖鑑編號 searchable combobox
- Server-side confirmation through the existing `confirm_recognition_job` RPC

The workflow and security boundaries are documented in
[`docs/review-workflow.md`](docs/review-workflow.md).
Species data provenance and regeneration are documented in
[`docs/pokemon-species-master.md`](docs/pokemon-species-master.md).

## Fixed-layout Detail + Appraisal recognition

- Species and caught date/location from the bottom caught-summary text
- Full nickname preservation from the upper name line
- OpenCV Appraisal bars with derived IV percentage and stars
- Power-up arc evidence plus CP/HP/IV/CPM Level validation
- Evidence-based gender, Favorite, and Lucky results with nullable status
  fallbacks
- Extended Review UI and server-side confirmation mapping

Architecture, evidence rules, data provenance, sample runner, and current
limitations are documented in
[`docs/screenshot-recognition.md`](docs/screenshot-recognition.md).

## 尚未完成

- Supabase project credentials 與遠端 migration deployment
- Reviewed species base stats beyond the initial supported subset
- Reviewed move master and species-filtered move selection
- Reliable Shiny, Shadow, Purified, and Best Buddy icon detectors
- Collection browsing/editing UI

OCR 結果未經人工確認前，禁止直接寫入正式收藏資料。無可靠辨識依據時必須回傳 `null`，不得猜測。
