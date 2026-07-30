# Authentication Foundation

## 1. 架構總覽

Web 使用 Next.js 16 App Router、React Server Components、Server Actions 與
`@supabase/ssr`。登入狀態由 Supabase Auth cookie 保存；應用程式不建立 React
Auth Context，也不自行保存 access token 或 refresh token。

主要邊界：

- `apps/web/lib/supabase/client.ts`：Client Components 專用 browser client。
- `apps/web/lib/supabase/server.ts`：Server Components、Server Actions 與 Route
  Handlers 專用 server client。
- `apps/web/lib/supabase/middleware.ts`：Proxy request/response cookie 同步與 route
  protection。
- `apps/web/proxy.ts`：Next.js 16 的 Proxy 入口（舊版稱為 Middleware）。
- `apps/web/lib/auth/actions.ts`：登入、註冊、登出與密碼流程。

## 2. Supabase SSR client 分工

三種 client 都只使用 `NEXT_PUBLIC_SUPABASE_URL` 與
`NEXT_PUBLIC_SUPABASE_ANON_KEY`。專案不使用 service role key。

`@supabase/ssr` 預設使用適合 SSR 的 PKCE flow，並以 cookie 讓瀏覽器與伺服器共享
session。Proxy 在每次符合 matcher 的 request 前呼叫 `getClaims()` 驗證 identity，
而不是信任未重新驗證的 `getSession()` user。

## 3. Browser client

`lib/supabase/client.ts` 使用 `createBrowserClient`，僅在真正需要瀏覽器 Supabase
操作的 Client Component 中建立。它不讀取 server-only environment variables，也不
將 token 手動寫入 `localStorage`。

## 4. Server client

`lib/supabase/server.ts` 使用 `createServerClient` 與非同步 `cookies()`：

- `getAll()` 提供 request cookies。
- `setAll()` 在 Server Action 與 Route Handler 中寫回 cookie。
- Server Component 無法寫 cookie 時安全忽略例外；session refresh 由 Proxy 負責。

## 5. Proxy session refresh

Next.js 16 將 `middleware.ts` convention 改名為 `proxy.ts`。根層 Proxy 呼叫
`updateSession()`，並在 Supabase refresh cookie 時同步：

1. `NextRequest` cookies；
2. `NextResponse` cookies；
3. Supabase 要求的 private/no-store response headers。

Matcher 排除 Next.js static/image assets、metadata files 與常見圖片副檔名。

## 6. Login flow

`/login` 將 Email、密碼與已驗證的站內 `redirectTo` 送到 `signIn` Server Action。
Zod 先驗證輸入，再呼叫 `signInWithPassword`。成功後預設前往 `/dashboard`；
Supabase error 會集中映射為繁體中文，不會回傳原始 error object。

## 7. Registration flow

`/register` 使用 Email、密碼與確認密碼。`signUp` 設定：

```text
NEXT_PUBLIC_SITE_URL/auth/callback?flow=signup&next=/dashboard
```

若專案啟用 Email confirmation，使用者完成信箱驗證後才建立有效登入流程。成功訊息
保持中性，避免利用回應判斷帳號是否已存在。

## 8. Email verification flow

Supabase 將 PKCE `code` 導回 `/auth/callback`。Route Handler 使用
`exchangeCodeForSession()` 交換 cookie session，再將使用者導向經過 safe redirect
驗證的站內路徑。失敗只回傳簡短 error code 至 `/login`，不把 Supabase 原始訊息放入
URL。

本階段未提供 resend verification UI。

## 9. Forgot password flow

`/forgot-password` 呼叫 `resetPasswordForEmail`，redirect URL 為：

```text
NEXT_PUBLIC_SITE_URL/auth/callback?flow=recovery&next=/reset-password
```

成功訊息固定為「若此信箱已註冊，我們將寄送密碼重設信」，避免帳號枚舉。

## 10. Reset password flow

Recovery callback 成功時建立 10 分鐘、HttpOnly、SameSite=Lax 的短效 marker。
`/reset-password` 同時要求：

- Supabase recovery session 可取得 user；
- recovery marker 仍有效。

更新成功後 Server Action 會登出、移除 marker，並導向
`/login?passwordUpdated=1`，要求使用新密碼重新登入。

## 11. Logout flow

Protected header 的登出表單直接呼叫 `signOut` Server Action。它清除 Supabase
session、revalidate root layout，然後導向 `/login`。沒有額外 API route。

## 12. Route protection

Private routes：

- `/dashboard`
- `/app`
- `/app/:path*`

未登入會導向 `/login?redirectTo=<relative-path>`。已登入使用者進入 `/login`、
`/register` 或 `/forgot-password` 會導向 `/dashboard`。`/reset-password` 不套用
已登入 redirect，避免 recovery session 被擋下。

Protected layout 仍會在 Server Component 使用 `getUser()` 再驗證一次，形成
defense in depth。

## 13. Safe redirect

`lib/auth/redirects.ts` 只接受以單一 `/` 開頭的站內路徑，並拒絕：

- 完整 URL 與 URL scheme；
- protocol-relative `//`；
- 反斜線；
- control characters；
- decode 後成為 `//` 或含反斜線的路徑。

所有 callback、login 與 Proxy redirect 都使用相同 helper。

## 14. Profile trigger dependency

Step 2 的 `auth.users` trigger 必須自動建立 `public.profiles`。Dashboard 以目前
session 查詢自己的 profile；若不存在，只顯示初始化錯誤，不在 client 或 server
自動補建，也不使用 service role 修補。

## 15. Environment variables

複製 `apps/web/.env.example` 為未追蹤的 `apps/web/.env.local`，填入：

```dotenv
NEXT_PUBLIC_SUPABASE_URL=
NEXT_PUBLIC_SUPABASE_ANON_KEY=
NEXT_PUBLIC_SITE_URL=http://localhost:3000
```

`.env`、`.env.local` 與 `.env.*.local` 都被 Git 忽略；`.env.example` 可提交。
不得把 service role key 放進 Web environment。

## 16. Local Supabase Auth 測試

```powershell
npx --yes supabase@2.110.0 status
pnpm --filter web dev
```

若 local stack 尚未啟動，可執行 `npx --yes supabase@2.110.0 start`。從 local
Supabase status 取得 API URL 與 anon key，只放在本機環境或啟動程序環境中。使用
`.invalid` 測試 Email，並從 Mailpit（通常為 `http://127.0.0.1:54324`）檢查驗證與
重設郵件；不寄送外部郵件。

## 17. Production callback 設定

在 Supabase Dashboard 的 Auth URL Configuration：

1. 將 **Site URL** 設為正式 Web origin。
2. 在 **Additional Redirect URLs** 加入正式
   `https://<domain>/auth/callback`。
3. 若使用自訂網域，同樣加入該網域 callback。

不可在文件或 repository 保存正式 anon key 以外的 credential。

## 18. Vercel preview 策略與環境變數

Vercel Production、Preview、Development 分開設定：

- `NEXT_PUBLIC_SUPABASE_URL`
- `NEXT_PUBLIC_SUPABASE_ANON_KEY`
- `NEXT_PUBLIC_SITE_URL`

Production 的 site URL 使用固定正式網域。Preview deployment 若需要完整 Auth
callback，應使用受控 preview alias 或 Supabase 支援的明確 wildcard redirect 規則；
不要允許任意第三方 domain。每個 preview 都必須仍通過站內 redirect helper。

## 19. Security decisions

- 不使用 service role key。
- 不手動解析 JWT；Proxy 使用 Supabase `getClaims()`。
- 不把 token 放進 URL、log 或 action response。
- 不把 raw Supabase error 傳給 client。
- 密碼只存在於 HTTPS form submission 與 Supabase Auth 呼叫期間。
- Auth cookie refresh response 套用 Supabase 提供的 no-store headers。
- 註冊與忘記密碼回應避免帳號枚舉。
- Profile 讀取受 Step 2 RLS 保護。

## 20. Known limitations 與 Step 4 integration point

- MVP 只支援 Email + Password。
- 尚未實作 OAuth、Magic Link、Phone Login、MFA 或 resend verification。
- 本階段只建立 Dashboard placeholder。
- Screenshot upload、Storage API、OCR、recognition jobs 與收藏資料 UI 均未實作。
- Step 4 應從 protected `/app` 或 `/dashboard` route 延伸，沿用既有 SSR client、
  route protection、RLS user identity 與共用 UI，不新增 Client Auth Provider。

## 驗證命令

```powershell
pnpm --filter web lint
pnpm --filter web typecheck
pnpm --filter web test
pnpm --filter web build
```

官方參考：

- [Supabase Server-Side Auth](https://supabase.com/docs/guides/auth/server-side)
- [Supabase SSR client](https://supabase.com/docs/guides/auth/server-side/creating-a-client)
- [Next.js Proxy](https://nextjs.org/docs/app/api-reference/file-conventions/proxy)

## Step 4 local confirmation configuration

`supabase/config.toml` enables email confirmation for local signup and allowlists
the application callback and reset-password URLs. New accounts cannot log in
until their Mailpit confirmation link completes the PKCE callback.

```text
Site URL: http://localhost:3000
Callback: http://localhost:3000/auth/callback
Reset:    http://localhost:3000/reset-password
Mailpit:  http://127.0.0.1:54324
```

The existing recovery callback remains valid after confirmation was enabled.
Production deployments must replace these localhost values in Supabase Auth URL
configuration and use a real SMTP provider. Upload-specific behavior is
documented in [`docs/uploads.md`](uploads.md).
