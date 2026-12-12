# Current State
Updated: 2026-12-12 · `feature/supabase-auth`（2026-11-30 創作室／媒體庫與驗收修正一併提交推送）；2026-12-11 起新版就是 Production（分支 `feature/midterm-integration`，與開發分支同一提交）。

## 目標
Ordrobe 個人衣櫃、穿搭、創作室、媒體庫與社交。舊狀態見 [封存](docs/archive/CURRENT_STATE-before-photo-tools-2026-11-27.md)；決策見 DECISIONS.md／ADR。

## 目前狀態
- 2026-12-12（開發分支，未上線）：搭配頁單品清單改成版本 A（放大鏡展開搜尋、分類單行橫捲、去卡片、角落細圈勾選、上下漸隱；`--ground-shadow`），日曆「規劃一套穿搭」去框改左側細線；設定頁順序改為個人資料→好友與邀請→隱私→偏好→穿搭偏好→登入與安全。設定頁需登入，畫面未實測；搭配頁登入後資料未實測。
- 2026-12-12 圖示名稱不再推擠（ADR 0115，分支 `fix/icon-labels-no-push`，已推送、未合併；登入後頁面與深色模式未實測）：`.reveal` 的名稱改成停 300ms 浮在上方（`reveal-name-tip.tsx`），只有選中的項目常駐顯示名稱並彈開，選中改墨色實心（圖庫切換、已存照片分類／篩選）；收藏夾刪除直接顯示文字。
- 2026-12-12：款號不再寫 SKU 並移到購買日期原本的位置；天氣膠囊每次開頁都收合、不記住；創作室三顆動作鈕的名稱改成浮在上方（`reveal.named`＋`data-name`），「好友看到…」收進穿搭名稱旁的好友圖示。願望清單改成出餐單（ADR 0114，在開發分支，未上線）：掛在出餐夾上、「買了」撕票根、圖片自動去背並可切回原圖；無 migration。真的去背與登入後流程尚未實測。
- 2026-12-11 系列與款號（ADR 0113，擁有者同意上線）：新單品「更多細節」與單品頁可填系列（SS26）與款號，衣櫃搜尋找得到。migration `20261211150000` 已套雲端；其他環境也必須先套它再部署，否則衣櫃讀取會失敗。單品頁領標（縫在側板上緣，數值見 UI_TUNING）與衣櫃篩選欄的系列時間軸也已完成。
- 2026-12-11 想要的東西：改成一行短表單＋圖卡；共用下拉不再因旁邊欄位捲動而關閉。登入後實際新增／購買未在瀏覽器測。
- 2026-12-11 懸停說明（已上線）：標題的補充說明統一用 `components/info-tip`（指到標題才出現小「？」並浮出說明；觸控裝置一直顯示），取代 `SizeTip` 與 `HintLabel`；已套用新單品、單品尺寸、個人設定、穿搭偏好、分析圖表、創作室。費用、格式要求、操作後果與狀態仍直接顯示。
- 2026-12-11 表單整理（已上線）：必填星號改在名稱右邊（`data-required-mark`，globals.css）；尺寸圖依款式置中（`frameOf`）；新單品頁的介紹移進拍攝說明側板。全站只標必填、不再寫「（選填）」；尺寸名稱、縮寫、量法與錯誤訊息改為雙語（`closet.sizes.names`）。
- 2026-12-11 新單品頁改版：單欄分三區（照片／基本資料／更多細節，後者預設收合），拍攝說明改成右側側板；會員還沒有自己的單品時自動打開一次（`hasOwnPieces`＋localStorage `ordrobe.photo-guide.seen`）。數值見 docs/UI_TUNING.md。
- 2026-12-11 天氣（已上線 `21fe17f`）：膠囊預設收合、穿衣建議改時間軸版；`detailedDressAdvice` 回傳 `wear`／`tip`／`umbrella`。
- 2026-12-11 CI 兩項失敗已修（`e026d9b` 在 GitHub 四項全過）：zod 4.6.5→4.6.7（GHSA-mrhx-c7xc-m3w5）；「Database tests」是因為全新資料庫沒有 Vault 密鑰 `sign_up_hash_secret`，註冊限流依設計放行，`ci.yml` 現在於 migration 後由資料庫自己產生隨機臨時密鑰。以全新本機 Supabase 重現並驗證：113 passed／2 skipped。
- 2026-12-11 新版成為 Production（擁有者要求）：`feature/midterm-integration` 快轉到 `dfe8c77`；`ordrobe.com` 取消綁定預覽分支，改接 Production。**推 `feature/supabase-auth` 只產生 Preview，不會更新 ordrobe.com；要上線須再推到 `feature/midterm-integration`（先問擁有者）。** 環境變數：Supabase 網址與公開金鑰、`RESEND_API_KEY`、`EMAIL_FROM`、`ADMIN_EMAILS` 擴大到 Production，`SITE_URL` 改為 `https://ordrobe.com`；Production 的 `SUPABASE_SERVICE_ROLE_KEY` 仍是 10-15 那把，實測可用；綠界在 Production 是**正式收款**（`/plans` 頁面資料 `payments: "on"`，測試環境會是 `"test"`），在 ordrobe.com 付款會真的扣款；Preview 是測試環境。真實付款未實測。退回：Vercel 的 `ordrobe.com` 網域重新綁 `feature/supabase-auth`。Firebase 變數等穩定一週後再移除（提案 0002 第 6 階段）。
- 2026-12-11 天氣膠囊窄畫面修正（已上線）：原本 `.weather` 固定扣掉 140px 給 2D／360° 切換鈕，375px 時溫度與降雨被切掉。現在舞台 480px 以下天氣獨佔第一列、切換鈕移到第二列；地點太長才用省略號。數值見 docs/UI_TUNING.md「Weather row on narrow stages」。
- 2026-12-10 介面修正：全站必填欄位紅色 *＋漏填發紅抖動；點擊後不再殘留選取外觀（ADR 0111，建置時自動處理，`postcss.config.mjs`＋`tools/postcss/`）；媒體庫各分頁共用頁首不再跳位；照片說明列與刪除確認排成一行；選圖器與畫質選單排版；深色背景去光暈；「模特兒試穿」改「人台試穿」；推薦碼無人使用時不顯示「還沒有人用過」。
- 2026-12-10 創作室改為版面 A（左圖右控、執行鈕固定位置、工具分組、裁切直接在照片上拖曳；空白區中性灰＋圖片圖示），數值見 docs/UI_TUNING.md「Studio layout A」。穿衣建議相同的時段合併成一列。
- 2026-12-10 VIP 與推薦碼（ADR 0110，雲端 migration 已套）：管理者在個人頁「會員」發放有期限的 VIP（點數包成本價＋10%、每月上限 NT$3,000、含 Pro 功能）；註冊可填推薦碼或用 `/login?ref=CODE`（+10 點，首次原價付款再 +20 點）；會員頁看得到誰用誰的推薦碼。分潤未做。同日調整：期限加 180 天與 365 天，選取改成單一滑動淡底，會員列的加入／上次登入改用圖示並縮成右側窄欄，無限點數顯示 ∞，中間刻意留白給之後的推薦人頭像等資訊。
- 2026-11-30 網址：`ordrobe.com` 已上線，綁定 Preview 分支 `feature/supabase-auth`（Vercel 專案網域 gitBranch），`www` 308 轉 `ordrobe.com`；Cloudflare DNS 新增 A `@`→216.198.79.1、CNAME `www`→`3c03836f1bb2ac0a.vercel-dns-017.com`（僅 DNS）；Vercel 部署保護例外加入 `ordrobe.com`（其餘 Preview 網址仍受保護）。Turnstile 與 Supabase Site URL／`https://ordrobe.com/**` 原本就已設定。（2026-12-11 已改接 Production。）
- 2026-11-30 語言：沒選過語言時依瀏覽器第一語言，中文→繁中、其他或無→英文（`i18n/locales.ts`）；`<html lang>` 靜態預設 `en`，載入後依語言更新。首頁大圖移除小標與大標，`<h1>` 改為僅讀屏可見（`landing-hero.tsx`）。
- 2026-11-30 驗收修正：場景名稱單一來源＝`compose.ts` 的 `photoStudio.studios`（明亮白／柔白／暖米色／水泥灰／暖炭灰／純黑／自然窗光），`library-assets/words.ts` 引用它；參考圖頁「臉部照／衣服圖」同時篩選列表；選圖器未載入顯示「載入中」，只有失敗才顯示「目前無法使用」。
- 媒體庫改為照片／影片／模特兒／場景／參考圖；移除照片工具導覽入口；generated model-create自動進模特兒。
- 私人素材使用library1角色，不新增資料表；支援模特兒／場景／臉部照／衣服圖上傳、免費保存、選用、移除；預設7個server-drawn場景同列。
- 共用選圖器已接入創作室主照片、臉部參考、生成背景、照片試穿臉／人／衣服、既有照片換場景；URL只帶穩定ID，伺服器重新查權限。
- 建立模特兒接受已保存場景，預設3:4白色無縫棚；背景作生成參考，不保證逐像素相同。資料讀取對目前workspace隔離，既有Pro/VIP上傳／生成權限不變。
- 創作室12個獨立ICON與人台stage同軸置中；Hover向右不推前方ICON，窄版單列內捲動；正背面下方置中精簡分段無未選取外框。
- 工具URL `?tool=generate&action=...`；跨工具保留主照片，背景完成不強制離頁使用者跳回；網址防覆寫／native history null修正保留。
- 真實FASHN八種工具＋第二張參考模型＋素材庫場景生成全數成功：共19credits、專用測試帳戶淨扣38網站點數；使用者餘額未動。原圖雜湊不變、成果另存、可讀取、透明PNG驗證。
- 實際供應商ImageLoadError：預扣4點全退，FASHN扣0；受控終端失敗、重複完成、差額退款亦通過。證據見 docs/qa/fashn-2026-11-27/README.md。
- 實測找到本機JSON manifest被桶拒收；已補migration 20261127134000，只套本機，桶仍public=false，匿名讀取拒絕。雲端未變。
- 共用收藏集／多集關聯保留，刪集不刪原件；收藏集migration亦只套本機。
- 天氣A橫排、140ms按壓／520ms開合；早中晚建議改用氣象署縣市逐時預報＋體感溫度，抓不到時退回12小時預報（ADR 0112）；「今天穿什麼」（含AI）2026-12-11起同樣看體感（`pick-day.ts`）；天氣膠囊與日曆仍用12小時氣溫；共用Hover移開自動收合，無額外按鈕焦點外圈。
- 原有空上傳3:4／上移間距、1600px共用寬、價格折扣／縮排、VIP標記、2k開關保留。

## 已知問題
- 本機登入要求CAPTCHA；未繞過或關閉。完整登入後瀏覽器上傳→生成端到端未驗證；素材庫Actions測試用固定身分context，其餘依賴為真實本機DB/Storage。
- 視覺檢查使用合成成年人物／既有商品樣本，不代表臉部識別量化準確度；未額外測影片生成。
- Agent實驗性API異常可能仍由站方承擔費用。其他舊問題見封存交接。

## 試過但放棄的做法與原因
- 不假設Face Swap／Upscale有獨立端點；使用官方Agent、fast上限、真實用量結算。
- 不為測試關閉／繞過CAPTCHA；改驗證實際服務與帳本，瀏覽器驗證界線明列。

## 關鍵檔案
- VIP／推薦碼：`src/features/credits/vip-grants.ts`、`src/features/referrals/`、`src/features/admin/`、`payments/services/payment-service.ts`。
- `src/features/library-assets/`：角色、私有Actions、共用picker、五區素材頁、場景reference與整合測試。
- `src/features/photo-tools/`：工具型別／價格、服務、Actions、表單、上傳；fashn-live.integration.test.ts明確opt-in。
- `src/features/model-studio/components/`：工具列、照片試穿素材導入；`studio-navigation.ts`保護URL。
- `src/features/credits/credit-ledger.ts`、`try-on/repositories/postgres-try-on-repository.ts`：原子結算／冪等退款。
- `supabase/migrations/20261127134000_private_media_manifests.sql`：JSON MIME本機修正。
- `docs/adr/0109-reusable-library-assets.md`、`docs/qa/fashn-2026-11-27/`：決策、圖像／帳本／退款證據。

## 注意事項
- 本機啟動：在專案資料夾 `colima start` → `npx supabase start` → `npm run dev`（3000），用 `http://127.0.0.1:3000` 開（cookie 綁 127.0.0.1）。舊註記「3000 跑正式 build、dev 用 3001」已不適用。
- 2026-12-10 migration `20261210090000` 已套雲端並讀回（RLS 開、無 API 權限、原有資料不變）；其他環境也必須先套它再部署。不提交.env、.mcp.json、.gitignore與tools生成輸出。
- 2026-11-30 已把收藏集（20261127054512）與 JSON MIME（20261127134000）兩支 migration 套到雲端，`migration list --linked` 讀回確認。
- 專用本機Auth／工作區／模擬付款與13個Storage物件已清理；只保留合成樣本報告，未刪使用者內容。
- 付費測試FASHN_LIVE_SMOKE／FASHN_LIVE_AUDIT預設skip；再次呼叫供應商必須先取得當次授權。
- 2026-11-30 本機驗收用：本機登入帳號「Wardrobe owner」（`wsp_f9010db1-…`）暫時加了模擬 Pro 訂閱 `sub_localpro1`＋付款 `pay_localpro1`（simulated，到 2027-12-31），媒體庫另有兩張合成測試圖（QA TEST FACE／QA TEST TEE）。使用者指示：整個產品都不需再測時才移除；移除＝刪這兩筆列（先 subscriptions 再 payments）與兩張參考圖。只在本機，雲端未動。

## 下一步
**唯一下一步**：擁有者在 ordrobe.com 用管理者帳號（`ADMIN_EMAILS`）到個人頁「會員」發放一次 VIP → 對方 `/plans` 顯示 118／305／747 點 → 失敗先查 Vercel runtime logs 與 `vip_grants`。之後才做付款退款狀態與推薦分潤（ADR 0110「Not done」）。
0. 2026-12-07：ordrobe.com 線上驗收通過（唯讀＋寫入：上傳參考圖、選圖器帶入、收藏集建立／加入／刪除、移除參考圖；測試資料已清，無付費生成，細節見 HANDOFF.md）。可選：參考圖「移除」目前一鍵即刪，是否加確認或復原由使用者決定。

## 驗證方式
- 2026-11-30 npm run check exit 0：Lint、型別、486 passed／111 skipped、32路由正式建置通過；付費opt-in兩項（11-27）另執行成功。
- FASHN實際19credits；API／服務／本機帳本／private Storage／簽名讀取與去背alpha通過。差額退回、供應商失敗、重複請求不重扣／退通過。
- 私人素材上傳免費、模型自動列入、7場景、自訂背景生成、未登入／跨workspace拒絕、移除自己的測試參考圖通過。
- 瀏覽器1440px場景縮圖、390px五區導覽同列、素材兩欄、無橫向溢出；參考類型切換與帶入網址確認。
- 先前本機DB原子結算1項rollback測試通過；完整資料庫／收藏集驗證見封存／ADR0105。
