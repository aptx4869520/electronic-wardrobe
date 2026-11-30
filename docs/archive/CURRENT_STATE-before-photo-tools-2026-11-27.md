# Current State

Updated: 2026-11-24 · working branch `feature/supabase-auth` (push = Preview only).
`feature/midterm-integration` is the Production branch: push there only with the owner's yes.
History before this rewrite: [docs/archive/CURRENT_STATE-before-i18n-part2-2026-11-23.md](docs/archive/CURRENT_STATE-before-i18n-part2-2026-11-23.md).

## 目標
Ordrobe 個人衣櫃網站：衣櫃、穿搭、模特兒試穿、日曆、打包、好友、點數方案。
目前依擁有者 2026-11-23 排定的順序推進（每個 migration 都要先問）：
1. 中英文第二階段（已完成，見下）。
2. 天氣穿搭：免費規則版已上（見下）。剩：喜歡/不喜歡回饋（需新資料表，先問）、付費 AI 版 prompt v2、重跑 eval（約 NT$40–80，需同意）、選模型。
3. 方案分級表與首月優惠：已完成（ADR 0102）。剩：Plus/Pro 每日免費 AI 穿搭、Pro 每月含照片試穿與專屬功能（各自另做）。
4. 私訊（ADR 0095）：第一階段已上雲端並推 Preview（cbad81b）。第二階段（分享、右下角浮動聊天 B、新訊息彈窗、會員列表傳訊息）已上雲端（2026-11-24 讀回 kind/ref_id 限制）並推 Preview。
5. 深色模式：本機完成（變數在 `src/app/globals.css`，切換鈕 `features/preferences/components/theme-toggle.tsx`，首次繪製腳本 `features/preferences/theme.ts`；設定 → 外觀可選跟隨系統／淺色／深色）已推 Preview（314d224）。之後本機改動：切換圖示移到漢堡選單右邊（訪客在「登入」右邊），平常透明度 0.4、懸停為 1；會員列表與好友列表的「傳訊息」改成訊息圖示圓鈕，已推（be4bf44）。2026-11-25：浮動聊天頭像改圓並縮小、切換圖示按下後維持清楚已推（52233b4）。之後本機：頭像再縮到 38px；展開中的頭像刻意變淡（0.62），收起立即恢復；點擊頭像後不留焦點（全站 `button:focus-visible` 會把按鈕變淡），未推送。同日：全站 `button:focus-visible` 改成淡墨底色（含圖片的按鈕加淡環），不再用 opacity，見 `docs/UI_TUNING.md`；只在無頭瀏覽器驗證這條 CSS，尚未在網站實際點過，未推送。
7. 封存（2026-11-26，本機完成、未推送）：migration `20261126090000_garments_archive.sql` 只套本機；衣櫃「封存」分頁（`features/garments/components/archive-*.tsx`）、紀錄面板封存圖示、權限 `garments/server/archive-access.ts`（Plus/Pro/不限制帳號）、動作 `garments/actions/archive-actions.ts`。衣櫃資料分 `garments`（衣櫃內）與 `archived`；舊穿搭在模特兒頁與日曆標「已封存」；收納中計入統計；件數上限與好友、天氣、打包、建議都排除封存單品。
6. 首頁樣稿 `docs/proposals/home-sample.html` 等擁有者看過。

## 目前狀態
- 2026-11-27 進行中：照片工具（修圖、裁切／擴圖、升畫質），Model 上傳生成入口、Photos 照片／影片與自動分類。使用者確認不新增分類表；升畫質預留12點、按用量結算；原圖保留、成果另存。沿用 try_on_looks、原子扣點／退款；不改 schema、不付費驗收。
- 2026-11-27 本機（未提交／部署）：本人照片試穿「2k 高解析」採使用者選定 D 滑動開關（38×23px、180ms），保留 checked/onChange/disabled，補 role=switch、鍵盤焦點。lint/typecheck/build 通過；實際 CSS 隔離瀏覽器驗證點擊、空白鍵、停用、淺深色與 390px 排版；完整試穿頁未實測、未呼叫付費生成。
- 2026-11-27 本機（未提交／部署）：方案頁與個人頁點數卡片右上角顯示 VIP（不限點數）或 Standard/Plus/Pro；免費不顯示。VIP 優先；Profile 沿用已授權 workspace 的 memberTier，有效訂閱才顯示、讀取失敗不顯示。lint/typecheck/build 與實際 header JSX＋CSS 的桌機／手機隔離驗證通過；完整登入頁未驗收。
- 2026-11-23 i18n 第二階段（acabc03，已推 Preview）：四份區域字典 `src/i18n/messages/parts/{closet,compose,people,account}.ts`，中文以 `typeof en` 型別約束。2026-11-23 擁有者改規則：中文介面全部中文（導覽、標題、設定名稱、類別/款式/季節/風格、身形、單位、載入字樣），只留 Ordrobe 與 Standard/Plus/Pro。衣物用語走 `garmentWords()`。隱私權與條款跟語言切換。
- 年費卡片（2026-11-27，本機、未提交）：折扣（−17%）移到劃線原價右方；方案條列換行對齊第一個字。lint、typecheck、build 通過；實際 CSS 的隔離瀏覽器預覽在桌機／手機及強制換行確認同列與縮排，尚未驗收登入後完整方案頁。價格計算不變（ADR 0099）。
- 天氣穿搭基礎（928de52，已推）：`src/features/weather/outfit-basis.ts`、Settings → Outfit preferences。
- 免費天氣穿搭（2026-11-23，DECISIONS 同日）：Compose 天氣膠囊旁「今天穿什麼」→ 底部抽屜（樣稿 A）。第一次問三題（存進 outfit_preferences，只改這三欄）、選場合、三套橫滑、「穿這套」放上舞台、「換三套」。規則在 `outfit-pick.ts`（瀏覽器端計算），伺服器只給天氣/偏好/穿著紀錄（`actions/weather-pick.ts`）。不限次數。
- 天氣預報會丟掉已結束的時段，全部過期就不走快取重抓（之前膠囊會顯示舊預報）。
- 天氣「自動」（2026-11-26，本機、未推送）：沒選地點且瀏覽器沒給座標時，改用 Vercel 的 IP 位置標頭（`x-vercel-ip-latitude/longitude`）找最近縣市，不存；本機沒有這些標頭，所以本機仍會要求位置。中文提示的 Settings 改成「設定」。
- 已上雲端並讀回（2026-11-23）：member_preferences、wish_image、outfit_preferences（RLS 開、anon/authenticated 無權限）。CWA 天氣已在 Compose。

## 已知問題
- 仍是英文：各頁 metadata 標題（分頁標籤）、`measurements.ts` 欄位說明與錯誤、`features/media` 上傳錯誤、`save-outfit.ts` 驗證錯誤、`garment-tilt-view.tsx` aria-label、管理員會員列表的登入方式。範例單品與範例穿搭名稱是寫進資料庫的資料，不是介面文字。
- `hidden.allVisible` 文案提到已不存在的 "Hide from friends" 按鈕（中英皆過時）。
- 個人頁使用指南刻意不引用按鈕名稱，需對照實際中文按鈕名再修。
- 打包清單建立後不能改日期。

## 試過但放棄的做法與原因
- 在 Try-On Max prompt 告訴模型裙長/鞋款（2026-11-19 付費 A/B）：文字蓋過照片，不值得。
- Open-Meteo 免費層禁止商用，改用 CWA。

## 關鍵檔案
- `src/i18n/`：`client.ts`（useMessages/useLocale）、`server.ts`（getMessages/getLocale）、`messages/en.ts`、`zh-TW.ts`、`parts/*`。
- `src/features/payments/components/plans-view.tsx`、`plans-data.ts`：方案頁與點數紀錄（日期跟語言）。
- `src/features/weather/outfit-basis.ts`：clo 保暖計算與配色策略，推薦畫面的基礎。
- `tools/eval/`：模型比較腳本（輸出在 `tools/eval/out/`，不提交）。

## 注意事項
- `cacheComponents: true`：伺服器端 `getMessages()` 必須在 `<Suspense>` 內；build 會抓出違規。`loading.tsx` 與 metadata 讀不到 cookie，所以仍是英文。
- `constants.ts` 的英文類別/風格名保留給輸入解析與 AI prompt；畫面一律用 `garmentWords()`。
- 不提交 `.gitignore`、`.mcp.json`、`tools/mannequin/__pycache__/`、`tools/eval/out/`、`.env*`。
- `npm run check` = lint + typecheck + test + build；跑之前停掉 dev server。
- 本機先開 Colima 再開 Next.js（否則 ECONNREFUSED 54322）：`colima start` → `$SB start`（第一次會回 container not ready，等十幾秒即可）。

## 下一步
0. 私訊第二階段：Preview 用兩個帳號互傳：桌機右下角頭像與卡片、彈窗、分享單品/穿搭/照片、手機圓鈕。失敗先查瀏覽器 console 與 Vercel 的 `SUPABASE_*` 環境變數。
1. 擁有者在 Preview 試「今天穿什麼」→ 收集回饋（挑得準不準、說明句是否清楚）→ 調 `outfit-pick.ts` 的分數（測試在 `outfit-pick.test.ts`）。
2. AI 天氣穿搭（ADR 0103）已完成：`weather/server/ai-outfit-pick.ts`（Haiku 5.5、zod 結構化輸出、`keepLook` 驗證）、`aiOutfitPick` 動作、抽屜裡「AI 幫我挑」。`ai_outfit_picks` 已上雲端；Vercel 的 `ANTHROPIC_API_KEY` 擁有者已填。
4. Pro 功能（ADR 0103）：2k、影片、棚拍背景、照片頁換場景、上傳穿搭照、Pro 調價已上 Preview。生成時用參考照當背景（背景列「＋」，key `|ref-`）與點數紀錄分開標示已推 Preview（c7e3c19）；選參考照實際生成一次仍待擁有者在 Preview 試。
3. 分級表已上：上限在 `pricing.ts` 的 `TIER_LIMITS`，檢查在 `credits/server/room-check.ts`（新增單品、願望轉單品、打包清單、願望）；首月 NT$99 在 `startCheckout`（`hasPaidForPass`）。驗證：用從沒買過月票的帳號開 /plans → Standard 每月卡應顯示劃掉的 199 與 99；失敗先查 `payments` 是否已有 paid 的月票。

## 驗證方式
- 2026-11-26 封存：`npm run check` exit 0（448 passed）；資料庫整合測試全部 84 passed（新增 3 項封存）；本機瀏覽器：紀錄面板封存（賣掉、NT$900、二手平台）→ 自動到封存分頁、卡片「已售出」；修改成收納中後價格清除；移回衣櫃；範例大衣封存後衣櫃不再出現、模特兒頁顯示「（已封存）」。日曆標示、深色模式下的封存畫面、降級後的隱藏訊息未實測。測試資料已還原。
- 2026-11-24 深色模式：`npm run check` exit 0（444 passed）；本機瀏覽器：系統深色時直接深色、選單切換圓形從按鈕展開（停在一半截圖確認）、重新整理保留選擇且不閃色、console 無錯誤；深色逐頁看過衣櫃（環形、格狀、單品紀錄面板）、願望清單、穿搭、模特兒、照片、日曆、點數、個人頁、首頁大圖；淺色衣櫃與願望清單外觀不變；設定 → 外觀選淺色會記住、選跟隨系統清除記錄並隨窗格系統深淺即時改變。手機寬度與 Safari 未實測。
- 2026-11-24 私訊第二階段：`npm run check` exit 0（444 passed）；整合測試 13 項（含分享種類與附言）；本機瀏覽器：手機寬度「傳訊息」進訊息頁、分享單品加附言、桌機「傳訊息」開浮動卡片、縮小後好友來訊出現彈窗與頭像未讀數、從彈窗打開即已讀、單品改成不給好友看後顯示「已不再分享」、手機圓鈕在導覽列上方；分享照片與穿搭（測試帳號無照片、穿搭含隱藏單品）與管理員會員列表（本機沒設 ADMIN_EMAILS）未實測。測試資料已刪除。
- 2026-11-24 私訊第一階段：`npm run check` exit 0（444 passed）；整合測試 7 項（好友可傳、未讀與已讀、陌生人被擋且不留空對話、解除好友與封鎖後唯讀、管理員例外與回覆、每分鐘 20 則、分頁）；本機瀏覽器：傳送、伺服器門鈴讓開著的對話即時出現新訊息、其他頁選單顯示「訊息 2」、解除好友後顯示唯讀提示、手機單欄與返回鍵；傳送含門鈴約 23 ms。測試好友與對話已刪除。
- 2026-11-23 參考照背景與點數標示：`npm run check` exit 0；本機方案頁顯示「換場景」「穿搭影片」「穿搭影片（已退回）」；Pro 背景列有「＋」；選檔案步驟無法自動化，實際用參考照生成一次未驗證；測試資料已清除、餘額 56。
- 2026-11-23 換場景：`npm run check` exit 0（442 passed）；6 張模型比較（`tools/eval/scene-samples.mjs`）選 nano-banana-pro；本機暫改 Pro 看到上傳按鈕與換場景面板、影片新價 5/12/24；Plus 看不到上傳；選檔案的步驟無法自動化，實際點完一次換場景未驗證；測試資料已清除、餘額 56。
- 2026-11-23 棚拍背景：`npm run check` exit 0（439 passed）；暖米色、淺灰水泥、炭灰樣稿已生成並經擁有者選定；黑色、窗光、明亮白樣稿已補跑（擁有者儲值後）；本機暫改 Pro 看到 6 個色塊、選窗光後估點 5+2×3=11；改回 Plus、補點已刪除、餘額 56。
- 2026-11-23 穿搭影片：`npm run check` exit 0（436 passed）；本機端對端：Plus 帳號 5 秒 720p 扣 5 點、約 90 秒完成、828×1108 從 look-videos 播放；1080p 標 Pro 停用；測試資料已清除、餘額回 56。
- 2026-11-23 2k 照片試穿：`npm run check` exit 0（432 passed）；FASHN 2k 實測回傳 1770×2370、存 2560 上限；本機暫改 Pro 看到開關（每件 4 點），改回 Plus 後消失；暫改造成的 Pro 補點已刪除、餘額回 56。
- 2026-11-23 AI 天氣穿搭：`npm run check` exit 0（431 passed）；本機實測 Plus 第一次免費（cost 0、無扣點）、重開顯示「今天的 AI 挑選」不重挑、再挑一次扣 1 點（ledger −1）；測完已刪除測試資料。
- 2026-11-23 Pro 額外功能：Pro 不受全站每日上限（`try-on/server/member-limits.ts`）；我的身形（`member_bodies` 已上雲端並讀回 RLS 開、無 API 權限；本機實測存 1/1、第二組被擋、刪除後 0/1）。
- 2026-11-23 分級表與首月優惠：`npm run check` exit 0（427 passed / 96 skipped）；本機付款整合測試 16 passed（首月 99 一次、之後 199、年繳與 Plus 不打折）；訪客 /plans HTML 顯示 NT$199→NT$99 首月優惠。
- 2026-11-23 全中文標籤：`npm run check` exit 0（424 tests passed / 95 skipped，build 成功）；本機逐頁掃描只剩使用者資料是英文。
- 2026-11-23 acabc03：`npm run check` exit 0（410 tests passed / 95 skipped，build 成功）。瀏覽器 127.0.0.1:3000 本機測試帳號：中文逐頁掃描無英文句子（標題除外），英文介面無中文（除刻意的「中文版」連結），方案頁日期「2026年11月22日」、「每月發放 42 點」、年費 −17%；伺服器與 console 無錯誤。Preview 部署本身尚未打開確認。
