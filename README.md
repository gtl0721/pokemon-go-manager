# Pokémon GO Manager

Pokémon GO 收藏管理專案的第一階段 monorepo 骨架。本階段目標是建立可啟動、可測試的 Web 與 Vision Worker，不包含正式收藏功能。

## Monorepo 結構

- `apps/web`：Next.js App Router Web 應用
- `services/vision-worker`：FastAPI Vision Worker 骨架
- `packages/shared-types`：共用 TypeScript 型別
- `datasets`：資料集保留目錄
- `supabase`：下一階段使用的空白骨架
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

## 尚未完成

- Supabase
- Auth
- Storage
- Upload
- OCR
- OpenCV IV
- Review UI
- Collection DB

OCR 結果未經人工確認前，禁止直接寫入正式收藏資料。無可靠辨識依據時必須回傳 `null`，不得猜測。

## 下一階段

Step 2 建議建立 Supabase schema、RLS、Storage 與 seed。
