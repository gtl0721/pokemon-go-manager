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

完整 Auth 架構、callback、local/production 設定與安全決策請參閱
[`docs/authentication.md`](../../docs/authentication.md)。
