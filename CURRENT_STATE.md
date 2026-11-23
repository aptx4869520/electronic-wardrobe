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
4. 私訊（ADR 0095）：第一階段本機完成（見下），未上雲端、未推送。第二階段：右下角聊天視窗、新訊息彈窗、分享穿搭／單品／照片。
5. 深色模式。
6. 首頁樣稿 `docs/proposals/home-sample.html` 等擁有者看過。

## 目前狀態
- 2026-11-23 i18n 第二階段（acabc03，已推 Preview）：四份區域字典 `src/i18n/messages/parts/{closet,compose,people,account}.ts`，中文以 `typeof en` 型別約束。2026-11-23 擁有者改規則：中文介面全部中文（導覽、標題、設定名稱、類別/款式/季節/風格、身形、單位、載入字樣），只留 Ordrobe 與 Standard/Plus/Pro。衣物用語走 `garmentWords()`。隱私權與條款跟語言切換。
- 年費卡片：劃掉 12 個月價格，下方只顯示百分比（−17%）。價格維持 NT$199/399/799（ADR 0099）。
- 天氣穿搭基礎（928de52，已推）：`src/features/weather/outfit-basis.ts`、Settings → Outfit preferences。
- 免費天氣穿搭（2026-11-23，DECISIONS 同日）：Compose 天氣膠囊旁「今天穿什麼」→ 底部抽屜（樣稿 A）。第一次問三題（存進 outfit_preferences，只改這三欄）、選場合、三套橫滑、「穿這套」放上舞台、「換三套」。規則在 `outfit-pick.ts`（瀏覽器端計算），伺服器只給天氣/偏好/穿著紀錄（`actions/weather-pick.ts`）。不限次數。
- 天氣預報會丟掉已結束的時段，全部過期就不走快取重抓（之前膠囊會顯示舊預報）。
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
- 本機先開 Colima 再開 Next.js（否則 ECONNREFUSED 54322）。

## 下一步
0. 私訊第一階段（2026-11-24，本機）：migration `20261124090000_direct_messages.sql` 只套用本機。上雲端前先問擁有者 → `$SB db push --linked --yes` → `$SB db query --linked` 讀回 conversations/messages 與 realtime.messages 政策。雲端上線後用兩個 Pro/一般帳號在 Preview 互傳：對方頁面不重新整理就出現新訊息、選單未讀數會變；失敗先查 Vercel 的 `SUPABASE_URL`/`SUPABASE_SERVICE_ROLE_KEY` 與瀏覽器 console 的 Realtime 訂閱狀態。
1. 擁有者在 Preview 試「今天穿什麼」→ 收集回饋（挑得準不準、說明句是否清楚）→ 調 `outfit-pick.ts` 的分數（測試在 `outfit-pick.test.ts`）。
2. AI 天氣穿搭（ADR 0103）已完成：`weather/server/ai-outfit-pick.ts`（Haiku 5.5、zod 結構化輸出、`keepLook` 驗證）、`aiOutfitPick` 動作、抽屜裡「AI 幫我挑」。`ai_outfit_picks` 已上雲端；Vercel 的 `ANTHROPIC_API_KEY` 擁有者已填。
4. Pro 功能（ADR 0103）：2k、影片、棚拍背景、照片頁換場景、上傳穿搭照、Pro 調價已上 Preview。生成時用參考照當背景（背景列「＋」，key `|ref-`）與點數紀錄分開標示已推 Preview（c7e3c19）；選參考照實際生成一次仍待擁有者在 Preview 試。
3. 分級表已上：上限在 `pricing.ts` 的 `TIER_LIMITS`，檢查在 `credits/server/room-check.ts`（新增單品、願望轉單品、打包清單、願望）；首月 NT$99 在 `startCheckout`（`hasPaidForPass`）。驗證：用從沒買過月票的帳號開 /plans → Standard 每月卡應顯示劃掉的 199 與 99；失敗先查 `payments` 是否已有 paid 的月票。

## 驗證方式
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
