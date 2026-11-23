# Current State

Updated: 2026-11-23 · working branch `feature/supabase-auth` (push = Preview only).
`feature/midterm-integration` is the Production branch: push there only with the owner's yes.
History before this rewrite: [docs/archive/CURRENT_STATE-before-i18n-part2-2026-11-23.md](docs/archive/CURRENT_STATE-before-i18n-part2-2026-11-23.md).

## 目標
Ordrobe 個人衣櫃網站：衣櫃、穿搭、模特兒試穿、日曆、打包、好友、點數方案。
目前依擁有者 2026-11-23 排定的順序推進（每個 migration 都要先問）：
1. 中英文第二階段（已完成，見下）。
2. 天氣穿搭推薦畫面：首次三題卡、挑選時選場合、喜歡/不喜歡回饋、prompt v2（用 `outfit-basis`）、重跑 eval（約 NT$40–80，需同意）、選模型。
3. 方案分級表 ADR 與實作，含首月優惠（金額待擁有者確認；NT$99 只是例子）。件數上限 免費 100／第一級 300／以上無限，另含打包、願望、每日 AI、頂級專屬。
4. 私訊（ADR 0095；migration 前先問）。
5. 深色模式。
6. 首頁樣稿 `docs/proposals/home-sample.html` 等擁有者看過。

## 目前狀態
- 2026-11-23 i18n 第二階段（acabc03，已推 Preview）：四份區域字典 `src/i18n/messages/parts/{closet,compose,people,account}.ts`，中文以 `typeof en` 型別約束。句子、動作、提示、錯誤、aria-label 跟語言；導覽、標題、短標籤維持英文（DECISIONS 2026-11-23）。隱私權與條款跟語言切換。
- 年費卡片：劃掉 12 個月價格，下方只顯示百分比（−17%）。價格維持 NT$199/399/799（ADR 0099）。
- 天氣穿搭基礎（928de52，已推）：`src/features/weather/outfit-basis.ts`、Settings → Outfit preferences。migration `20261123110000_outfit_preferences` 只套在本機。
- 已上雲端：member_preferences（幣別、天氣地點）、wish_image。CWA 天氣已在 Compose。

## 已知問題
- Preview 上 Outfit preferences 存檔會失敗：雲端沒有 outfit_preferences 表（讀取有 fallback）。套用雲端 migration 需擁有者同意。
- 仍是英文：各頁 metadata 標題/描述、`loading.tsx` 載入字樣、`measurements.ts` 欄位說明與錯誤、`features/media` 上傳錯誤、`save-outfit.ts` 驗證錯誤、`wardrobe-insights.ts` 的 "Not worn"、`garment-tilt-view.tsx` aria-label、天氣地名。類別/季節/風格名（constants.ts）按規則屬標籤，維持英文。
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
- 標籤在中文介面也是英文，是擁有者規則，不是漏翻。
- 不提交 `.gitignore`、`.mcp.json`、`tools/mannequin/__pycache__/`、`tools/eval/out/`、`.env*`。
- `npm run check` = lint + typecheck + test + build；跑之前停掉 dev server。
- 本機先開 Colima 再開 Next.js（否則 ECONNREFUSED 54322）。

## 下一步
1. 天氣穿搭推薦畫面：從 `src/features/weather/outfit-basis.ts` 與 Compose 的 WeatherChip 接起 → 預期 Compose 有「今天穿什麼」入口與三題卡 → 失敗先查 CWA_API_KEY 與 outfit_preferences 表是否存在。
2. eval 重跑前先跟擁有者確認費用與模型。
3. 分級表：寫 ADR（含首月優惠），問擁有者優惠金額 → 再改 `src/features/credits/pricing.ts`。
4. 雲端 outfit_preferences migration：問擁有者，同意後用 Supabase CLI 套用並讀回。

## 驗證方式
- 2026-11-23 acabc03：`npm run check` exit 0（410 tests passed / 95 skipped，build 成功）。瀏覽器 127.0.0.1:3000 本機測試帳號：中文逐頁掃描無英文句子（標題除外），英文介面無中文（除刻意的「中文版」連結），方案頁日期「2026年11月22日」、「每月發放 42 點」、年費 −17%；伺服器與 console 無錯誤。Preview 部署本身尚未打開確認。
