# Pokémon GO Manager Web

Next.js 16 App Router Web application。Step 3 已建立 Supabase SSR Authentication
Foundation，MVP 僅支援 Email + Password。

## Getting Started

1. 依照 `.env.example` 建立未追蹤的 `.env.local`。
2. 確認 Supabase local stack 正在執行。
3. 從 repository root 啟動 Web：

```powershell
npx --yes supabase@2.110.0 status
pnpm dev
```

開啟 <http://localhost:3000>。

## Validation

```powershell
pnpm --filter web lint
pnpm --filter web typecheck
pnpm --filter web test
pnpm --filter web build
```

## Screenshot upload

Authenticated and email-confirmed users can upload JPEG, PNG, or WebP screenshots
from `/uploads/new`. The browser sends bytes directly to the private Supabase
Storage bucket using a single-object signed upload token. Next.js reserves and
finalizes the upload; PostgreSQL creates one queued recognition job. OCR and
review features are intentionally outside Step 4.

See [`docs/uploads.md`](../../docs/uploads.md) for limits, security boundaries,
local Mailpit testing, cleanup, and production configuration.

完整 Auth 架構、callback、local/production 設定與安全決策請參閱
[`docs/authentication.md`](../../docs/authentication.md)。
