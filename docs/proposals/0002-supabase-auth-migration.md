# 提案 0002：登入從 Firebase 搬到 Supabase Auth 的實作計畫

狀態：擁有者已確認（2026-11-21）；第 0 至 3 階段已在本機完成（分支 `feature/supabase-auth`，細節見 ADR 0094「Implementation」），等待第 4 階段。決策本身見 [ADR 0094](../adr/0094-move-sign-in-to-supabase-auth.md)；本文件是實作順序、驗收條件與風險。完成後聊天功能（[ADR 0095](../adr/0095-friend-chat.md)）才開始。

## 目標與不做的事

- 目標：Email 加密碼、Email 連結、Google、GitHub 四種登入全部改由 Supabase Auth 處理；同一個 Email 不論用哪種方式，都是同一個帳號；正式環境的安全設定（Email 驗證、CAPTCHA、註冊頻率限制、CSP）與本機驗證時一致。
- 不做：不搬舊會員（雲端測試資料已於 2026-11-21 清空）；不在這次做聊天；不改衣櫃、試穿、付款等功能本身。

## 已確認的前提（本機驗證，細節見 ADR 0094）

- 四種登入都能用；伺服器元件與 API 路由讀得到會員；PKCE 回呼正常。
- 同一個 Email 在 Email、GitHub、Google 之間自動合併成一個帳號。
- Email 驗證開啟時，「預先佔用帳號」攻擊會被擋下（攻擊者的密碼被移除）。
- CAPTCHA、註冊頻率 hook、Realtime 私人頻道、report-only CSP 都在本機通過。
- 28 個檔案只透過 `getPersonalWorkspaceSession()` 取得登入狀態；它的回傳型別與 Firebase 無關，可以只換內部實作。
- `auth_identities.provider` 是自由文字，不需要改表；新會員記為 `provider = 'supabase'`、`provider_subject = auth.users.id`。

## 擁有者已決定

| 項目 | 決定 |
|---|---|
| 搬遷 | 搬到 Supabase Auth，舊測試資料清空，Firebase 帳號暫時保留 |
| 「已經註冊過」的提示 | 做法 B：註冊頁一律顯示「請到信箱確認」，已註冊的人收到的信寫明「你已經有帳號，請用 Google／GitHub／Email 登入」 |
| CAPTCHA | Cloudflare Turnstile（沿用既有的瀏覽器元件） |

## 第 0 階段結果與修正後的設計（2026-11-21，擁有者同意）

直接呼叫 Supabase 仍可分辨帳號是否存在（重複註冊的 `identities` 為 0；`shouldCreateUser: false` 的 Email 連結對未註冊者回 `otp_disabled`），沒有設定能關閉；每次都需通過 Turnstile。擁有者接受此風險，改用簡化設計：註冊仍由瀏覽器直接送 Supabase（hook 因此看到真實 IP；`Sb-Forwarded-For` 實測對 hook 無效），網站一律用 `shouldCreateUser: true` 並顯示「請到信箱確認」，帳號已存在時由伺服器寄「你已經有帳號」通知信（每個 Email 每小時最多一封）。忘記密碼與錯誤密碼不洩漏；雲端用 ES256，`getClaims()` 可本機驗證。下方「做法 B 要補的設計」第 1、4 點因此取消。

## 做法 B 要補的設計（驗證時發現，部分已由上段取代）

Supabase 的 API 本身會洩漏帳號是否存在：重複註冊回傳 `user_already_exists`；用 Email 連結登入且 `shouldCreateUser: false` 時，不存在的 Email 回傳「不允許註冊」。只改畫面文字不夠，開發者工具看得到原始回應。因此：

1. 密碼註冊改由我們的伺服器（server action）代送給 Supabase，不論結果都回同一句話；Email 已存在時，伺服器用 Resend 寄「你已經有帳號」的信，信中列出該帳號綁定的登入方式。這封信要有頻率限制（同一個 Email 每小時最多一封）並要求 Turnstile token，避免被拿來轟炸別人的信箱。
2. Email 連結改成 `shouldCreateUser: true`：已註冊與未註冊的回應完全相同；新 Email 點連結後才建立帳號（同樣經過 CAPTCHA 與註冊頻率 hook）。
3. 忘記密碼使用 `resetPasswordForEmail`，需確認它對不存在的 Email 也回成功（第 0 階段檢查）。
4. 由伺服器代送時，Supabase 看到的是伺服器 IP，會讓註冊頻率限制把所有人當成同一人。需用 `Sb-Forwarded-For` 標頭傳遞使用者 IP；官方文件沒有寫明 hook 的 `ip_address` 是否採用它，第 0 階段必須實測，不成立就改把密碼註冊的頻率限制放在 server action 裡，hook 只負責 OAuth 與 Email 連結。

## 階段

### 第 0 階段：剩餘的技術確認（本機，約半天）

| 檢查 | 通過條件 |
|---|---|
| 伺服器代送註冊並帶 `Sb-Forwarded-For` | hook 記錄到的是帶入的 IP，不是伺服器 IP |
| `resetPasswordForEmail` | 存在與不存在的 Email 回應相同 |
| `shouldCreateUser: true` 的 Email 連結 | 已註冊／未註冊回應相同；新帳號經過 CAPTCHA 與 hook |
| 雲端專案的 JWT 簽章金鑰 | 確認是非對稱金鑰，`getClaims()` 可在本機驗證、不必每次連線 |

### 第 1 階段：資料庫（需要擁有者核准 migration）

- 新 migration：註冊頻率 hook 函式（IP 只存 HMAC，金鑰放 Supabase Vault，沿用 ADR 0051 的上限 30／小時、100／天）、只授權 `supabase_auth_admin`、紀錄表開 RLS。
- 沿用 `sign_up_events` 表或新建同結構的表，在 migration 中決定。
- 本機套用、跑 DB 測試；雲端套用前再問一次。

### 第 2 階段：伺服器端登入狀態

- `verified-session.ts` 改用 `@supabase/ssr` 的 `getClaims()`；`personal-workspace-session.ts` 改傳 `provider: "supabase"`。
- 名稱與頭像只取自 Google、GitHub 身分（`identities[].identity_data`），**絕不採用 `user_metadata`**（攻擊者可夾帶）。
- `proxy.ts` 對所有需要登入狀態的路徑更新 cookie；`/auth/callback` 用相對路徑轉址，`next` 只接受站內路徑（加單元測試）。
- 撤銷：JWT 到期前登出不會立即失效。付款、改密碼、刪除資料等敏感操作改用 `getUser()`（向 Supabase 確認），一般頁面用 `getClaims()`。
- 移除 `/api/auth/session`、Firebase Admin、`session-cookie.ts`、`turnstile-gate.ts` 與 App Check 相關程式。

### 第 3 階段：登入頁與瀏覽器端

- 重寫 `login-panel.tsx`（約 600 行）：Google、GitHub、Email 連結、Email 加密碼；Turnstile token 交給 Supabase；接住 `bad_oauth_state` 等錯誤，顯示「登入逾時，請再試一次」。
- 移除 ADR 0032 的手動帳號合併程式（Supabase 自動合併）。
- `auth-session-provider.tsx` 改用 `onAuthStateChange`；登出、改密碼改用 Supabase。
- 加上 report-only CSP 到所有頁面。

### 第 4 階段：Supabase 與第三方設定（擁有者操作，我列清單）

- Supabase 後台：Site URL 與允許的轉址網址（正式網域；Preview 只允許本專案的 Vercel 網址格式，不用萬用字元）、開啟 Email 驗證、Turnstile 正式金鑰、註冊 hook、自訂 SMTP（Resend）、信件範本。
- 正式環境的 GitHub OAuth App 與 Google OAuth 用戶端（回呼 `https://<專案 ID>.supabase.co/auth/v1/callback`），Google 同意畫面改為「發布」。
- Vercel 環境變數：`NEXT_PUBLIC_SUPABASE_URL`、新格式 `sb_publishable_` 金鑰；伺服器端用 `sb_secret_`。全部由擁有者輸入。

#### 第 4 階段清單（依序操作；金鑰一律由擁有者輸入，不貼在對話裡）

1. ~~核准後由我把 migration `20261121090000` 套用到雲端，並在 Vault 建立隨機的 `sign_up_hash_secret`。~~ 已完成（2026-11-21），讀回並在雲端實際執行一次（已復原）。
2. Cloudflare：建立 Turnstile 小工具，網域包含正式網域與 Vercel Preview 網域；取得 site key 與 secret。
3. 正式用 GitHub OAuth App 與 Google OAuth 用戶端：回呼 `https://<專案 ID>.supabase.co/auth/v1/callback`；Google 同意畫面改為「發布」。
   - Google 發布需要首頁與隱私權政策網址（在已授權網域下）。已新增 `/privacy`、`/terms`（2026-11-21，聯絡信箱讀 Vercel 的 `CONTACT_EMAIL`，不寫進 repo）。這兩頁上線到正式網域前，同意畫面先維持「測試」並把擁有者加為測試使用者；第 6 階段上線後再填網址、按發布。
4. Supabase 後台 Authentication：
   - URL Configuration：Site URL `https://electronic-wardrobe-01.vercel.app`；Redirect URLs 加上正式網域與本專案 Preview 網址的 `/auth/callback`（只限本專案的 Vercel 網址格式）。
   - Sign In / Providers：Email 開啟「Confirm email」；GitHub、Google 填入第 3 步的金鑰。
   - Attack Protection：開啟 CAPTCHA，選 Turnstile，填 secret。
   - Hooks：Before User Created 指向 `public.before_user_created_sign_up_limit`。
   - SMTP：改用 Resend（`smtp.resend.com`，連接埠 465，使用者 `resend`，密碼為 Resend API key）。
5. Vercel 環境變數（Preview 與 Production）：`NEXT_PUBLIC_SUPABASE_URL`、`NEXT_PUBLIC_SUPABASE_ANON_KEY`（`sb_publishable_` 金鑰）、`NEXT_PUBLIC_TURNSTILE_SITE_KEY`（正式 site key）；伺服器端 `SUPABASE_SERVICE_ROLE_KEY` 改為 `sb_secret_` 金鑰。Firebase 變數等上線穩定後再移除。

### 第 5 階段：Preview 驗證（`feature/all-fashn-try-on`）

- 四種登入各跑一次完整流程；三種登入方式互相合併；預先佔用帳號攻擊重跑一次。
- 用正式 Turnstile 金鑰確認偽造 token 被拒；確認 hook 記到的是真實訪客 IP。
- 登入後的頁面（衣櫃、試穿、個人頁、付款）在 report-only CSP 下沒有違規，再改為強制執行。
- `npm run check`、`npm run test:db` 全部通過。

### 第 6 階段：正式上線（推送 `feature/midterm-integration` 前先問）

- 上線後觀察一週；穩定後停用 Firebase 專案、刪除 Firebase 帳號與相關環境變數（各自先確認）。

## 驗收條件

1. 四種登入在 Preview 與正式環境都能完成；登出後伺服器讀不到會員。
2. 同一個 Email 不論先用哪種方式，最後只有一個帳號。
3. 任何註冊、忘記密碼、Email 連結的 API 回應，都無法分辨某個 Email 是否已註冊。
4. 未驗證的密碼帳號無法被合併或登入；攻擊測試結果與本機一致。
5. 沒帶或偽造 CAPTCHA token 的請求被拒；同一網路超過上限的註冊被拒（429）。
6. 登入後頁面在 CSP 強制模式下沒有違規。
7. 所有既有測試通過，新增：轉址過濾、身分資料取用規則、CSP 組字串、hook 函式的單元與 DB 測試。

## 風險與退路

| 風險 | 處理 |
|---|---|
| 登入 cookie 可被頁面腳本讀取（ADR 0094 (d)） | CSP 限制資料外送；敏感操作用 `getUser()` 重新確認 |
| JWT 到期前無法立即撤銷 | 縮短 JWT 有效時間（候選 15 分鐘，第 0 階段評估）；敏感操作即時確認 |
| hook 拿不到真實 IP | 第 0 階段先驗證；不成立就改在 server action 計數 |
| 上線後要退回 Firebase | Firebase 專案與程式在 git 中保留；但上線後新註冊的會員只存在於 Supabase，退回會讓他們無法登入，所以退路只在上線初期有意義 |
| 所有服務集中在 Supabase | 資料本來就在 Supabase，風險未增加 |

## 預估

第 0 至 3 階段約 3 到 4 個工作段落；第 4 階段取決於擁有者建立帳號與金鑰的時間；第 5 階段約 1 個段落。
