# 提案 0004：月票三級定價（預付月票／年票）

狀態：提案，待擁有者確認（2026-11-22）。只做研究與試算，沒有改程式、沒有 migration。依據 [提案 0003](./0003-monthly-allowance.md) 的「預付月票」變體（3.8 節）與 [ADR 0084](../adr/0084-prepaid-plans.md)（一次付清、不自動續約）。決定後新增 ADR，並取代 `pricing.ts` 的 `PLANS`、`PLAN_POINTS`。

## 擁有者已決定的前提

- 預付月票三級，另有更划算的年票；都不自動續約。
- 月票每點單價必須比點數包便宜，但毛利要和同類產品相當。
- 月票給「每月額度」，以「已用 %」顯示；每月重置、不累積；年票＝12 個月額度。
- 衣物照片上傳改為免費（有每日上限）。付費動作：AI 試穿各步、修圖、商品圖（packshot）、第二個起的像素角色、額外角色欄位。成本模型不再有「上傳 3 點」。

## 1. 每個付費動作的實際成本

### 匯率與基準

- **匯率：US$1 = NT$32.94**（2026-11-19 的市場中價，來源見文末；同月 30 日平均約 32.73）。敏感度另以 NT$34 試算。
- **FASHN**：US$0.075／credit，無量價折扣（[FASHN API pricing](https://help.fashn.ai/plans-and-pricing/api-pricing)，2026-11-22 重新讀取確認）。Try-On Max 與 Edit 在 1K Balanced 為 2 credits，Background Remove 為 1。Packshot 2 credits 是 ADR 0080 實測值，這次的定價頁沒有列出，**未重新查證**。
- 1 點對應 1 個 FASHN credit，成本 **US$0.075 = NT$2.47**。
- **收款淨額**（沿用 ADR 0080 的算法，綠界費率**未重新查證**）：售價 ÷ 1.05（營業稅），再扣刷卡費 2.75%（最低 NT$5）與每筆 NT$1。

### 各動作成本

| 動作 | 現行點數 | 實際成本 US$ | NT$ | 備註 |
|---|---|---|---|---|
| 試穿一件（Try-On Max） | 2 | 0.150 | 4.94 | 已確認 |
| 背面（Edit） | 2 | 0.150 | 4.94 | 已確認 |
| 成品去背 | 1 | 0.075 | 2.47 | 已確認 |
| 照片試穿每步 | 2 | 0.150 | 4.94 | 已確認 |
| 商品圖 packshot（Packshot 2 + 去背 1） | 3 | 0.225 | 7.41 | 原本算在上傳裡，之後改為可選的付費動作 |
| 修圖：重畫商品圖 | **2** | 0.225 | 7.41 | **點數低於成本 credit 數**，見 4.4 |
| 修圖：衣架／夾子修補 | 1 | 約 0.045 | 約 1.48 | ADR 0082 附錄，第三方價格表，估計值 |
| 像素角色（第二個起） | 1 | 0.039 | 1.28 | ADR 0092 |
| 額外角色欄位 | 1 | 約 0 | 約 0 | 只占儲存空間 |
| 免費上傳（Replicate 去背 + 深度圖） | 0 | 約 0.0004 + <0.001 | 約 0.03–0.05 | Replicate 模型頁的標示，估計值 |

常用組合（「一套」＝上衣＋下身＋去背）：

| 組合 | 點數 | 成本 NT$ |
|---|---|---|
| 一套（2 件 + 去背） | 5 | 12.4 |
| 一套加外套和鞋 | 9 | 22.2 |
| 再加背面 | 11 | 27.2 |

### 每位會員的固定成本（估計）

| 項目 | 依據 | 每會員每月 |
|---|---|---|
| Storage | 估計每位會員 40 MB（衣物 display.webp、深度圖、試穿照）。Supabase Pro 含 100 GB，超出 US$0.0213/GB（[supabase.com/pricing](https://supabase.com/pricing)，已確認） | 約 NT$0.03；含量內是 0 |
| 免費上傳 | 每月 30 張 × 約 US$0.0005 | 約 NT$0.5 |
| Functions、DB、egress | Pro 含 250 GB egress，小規模在含量內 | 約 0 |
| **試算時用** | 保守取整數 | **NT$1／月**（估計） |

平台固定費：Supabase Pro US$25／月（已確認，**專案目前用哪個方案未確認**），加上 Vercel Pro 約 US$20／人／月（**本次未查證**），合計約 NT$1,500／月。以「標準」月票每月貢獻約 NT$130 計算，大約 12 位付費會員可以打平。

## 2. 同類產品定價調查

### 衣櫥 App

| 產品 | 月費 | 年費 | 年繳折扣 | 模式 | 來源與狀態 |
|---|---|---|---|---|---|
| Indyx | US$12.99（≈NT$428） | US$74.99（≈NT$2,470） | 約 52% | 衣櫃免費；造型師服務 The Feed 從 US$25／月起 | [Adapty 付費牆庫，2026-10-23 截圖](https://adapty.io/paywall-library/indyx/)；Indyx 自家比較頁 |
| Cladwell | US$7.99 | — | — | 免費每天一套；真人造型師 US$49／月 | [Indyx 比較頁](https://www.myindyx.com/versus/indyx-vs-cladwell)（**競品自家寫的，未查證**） |
| Acloset | ¥1,500（≈US$10） | ¥10,000 | 約 44% | 免費 100 件含廣告；Basic／Premium／Expert 依衣櫃件數分級 | [aipicks.jp](https://aipicks.jp/tool/acloset/pricing)（第三方）；[官方公告](https://www.acloset.app/announcements/subscription-plans-overview-eb9fc8/)只寫年繳 40–60% 優惠，**沒有寫價格** |
| Smart Closet（Rabbit Tech） | US$0.99 | US$9.99 | 約 16% | 低價 Pro | [App Store 印尼區](https://apps.apple.com/id/app/id1198057728)，**區域價、可能過時** |
| Stylebook | 一次買斷 US$4.99 | — | — | 買斷 | Indyx 比較頁，**未查證** |
| Whering | 免費＋內購 | — | — | freemium | [App Store](https://apps.apple.com/gb/app/id1519461680)，**價格未查到** |
| Alta、Doji（AI 試穿＋衣櫥） | — | — | — | App Store 標免費 | **價格未查到** |

### AI 生圖、試穿

| 產品 | 價格 | 額度 | 重點 |
|---|---|---|---|
| Picsart Pro／Ultra | Pro US$15／月；年繳折合 US$10.50／月（約 30% off）。Ultra US$47／月 | Pro 每月 500 credits、Ultra 1,500 | **訂閱 credits 週期結束就失效、不累積；加購 credits 不過期**（[Picsart 說明](https://support.picsart.com/hc/en-us/articles/35102132133149)）。和本提案的「月票不累積、點數包不過期」是同一個模式 |
| Shopify 試穿外掛（B2B，參考單位成本用） | US$19–50／月 | 75–400 次 | 約 US$0.06–0.25／次（[Shopify App Store 多家](https://apps.shopify.com/snapit-ai-virtual-try-on)）；Perfect Corp API 約 US$0.096／次 |
| Remini、Lensa | — | — | **這次沒查到可靠價格** |

### 台灣消費者訂閱價格帶

| 服務 | 月費 NT$ | 狀態 |
|---|---|---|
| Dcard Premium | 149（限時 99）；年 1,788（限時 990） | 2025 報導（[數位時代](https://www.bnext.com.tw/article/83303/dcard-premium-2025)） |
| KKBOX 個人 | 149 → 2026-01 起 159 | 報導 |
| Spotify Premium 個人 | 168（學生 88） | [Spotify 台灣官網](https://www.spotify.com/tw/promo/va-60dt/) |
| YouTube Premium 個人 | 199 | 2026-04 報導（[科技新報](https://technews.tw/2026/04/11/youtube-raises-youtube-premium-s-prices-in-the-us/)），可能已調漲 |
| Netflix | 270／330／390 | 舊報導，**未確認現價** |
| Ordrobe 現行月方案 | 199（32 點） | `pricing.ts` |

「NT$90／150／300」這組價格**沒有查到出處**。查到的常見價位是 **99、149–168、199**，高階 300–400。

### 年繳折扣與毛利的行情

- **年繳折扣**：RevenueCat 2024 報告指出消費型 App 年繳多半約 **17% off**，大約等於「送 2 個月」（[SOSA 2024](https://revenuecat.com/state-of-subscription-apps-2024/)）。衣櫥 App 給得更深（Indyx 52%、Acloset 44%），但它們幾乎沒有逐次的 AI 成本；Picsart 有 AI 成本，給 30%。
- **AI 產品毛利**：ICONIQ 調查的 2025 年平均約 45%；a16z 寫的是常見 50–60%，低於 SaaS 的 60–80% 以上；Bessemer 的穩定成長型約 60%（整理自[這篇](https://resources.rework.com/libraries/ai-startup-growth/ai-vs-saas-gross-margins)與 [a16z](https://a16z.com/questioning-margins-is-a-boring-cliche)，都是**調查或自報數據，沒有消費型 App 專屬的數字**）。重度使用者的問題有例子：某案例 8% 的用戶吃掉 61% 的推論成本（[RevenueCat](https://www.revenuecat.com/blog/growth/ai-feature-cost-subscription-app-margins)）。
- **本提案的目標**（推論）：額度全部用完時，月票毛利 ≥ 40%、年票 ≥ 30%，也就是重度使用者也不會虧錢；以合理的平均使用率估算，毛利 60–75%，落在 AI 產品行情的上緣。

## 3. 建議的三級月票

### 方案表

| 等級 | 月票 | 年票（12 個月額度） | 每月額度 | 大約可做 | 每點單價（月／年） |
|---|---|---|---|---|---|
| 免費 | 0 | — | 註冊送 60 點；沒有月票的月份補到 10 點（照舊，以點數顯示） | 每月約 2 套；註冊點數約 12 套 | — |
| **輕量** | **NT$99** | **NT$990**（送 2 個月） | 20 點 | 約 4 套，或 2 套加外套和鞋 | 4.95／4.13 |
| **標準**（主推） | **NT$199** | **NT$1,990**（送 2 個月） | 42 點 | 約 8 套 | 4.74／3.95 |
| **進階** | **NT$399** | **NT$3,990**（送 2 個月） | 86 點 | 約 17 套，或 8 套完整造型（含背面） | 4.64／3.87 |
| 點數包（不變） | 50 點 NT$350／150 點 NT$900／400 點 NT$2,200 | — | 不過期 | — | 7.00／6.00／5.50 |

「套」＝上衣＋下身＋去背，5 點。UI 對會員顯示百分比，例如一套是標準方案的 12%。

**每點都比點數包便宜**：最貴的月票點（輕量月票 4.95）比最便宜的點數包（400 點 5.50）便宜 10%；年票便宜 25–30%。可以這樣定價，是因為月票點數會到期，點數包不會。

**選這組價格的理由**

- NT$199 與現行月方案同價：舊會員續買時看到「同樣價錢，每月 32 → 42 點」，轉換最好溝通。這個價位也和 YouTube Premium 相同，是台灣熟悉的價格錨點。
- NT$99 對齊台灣常見的入門價（Dcard 限時價、學生方案）；NT$399 仍低於 Netflix 高階和國外衣櫥 App（Indyx 約 NT$428）。
- 每升一級，每點單價都會下降（4.95 → 4.74 → 4.64），升級有理由。
- 年票送 2 個月，和 RevenueCat 的 17% 行情一致；沒有跟衣櫥 App 給到 40–50%，因為我們每次使用都有真實成本。

### 毛利

計算方式：淨收入＝售價 ÷ 1.05 − 刷卡費；成本＝點數 × NT$2.47 × 使用率＋固定 NT$1／月。

| 等級 | 淨收入 | 100% 用完：成本 | 100% 毛利 | 合理使用率（假設） | 成本 | 毛利 |
|---|---|---|---|---|---|---|
| 輕量 月 | 88 | 50 | **43%** | 40% | 21 | **76%** |
| 輕量 年 | 915 | 605 | **34%** | 30% | 190 | **79%** |
| 標準 月 | 183 | 105 | **43%** | 50% | 53 | **71%** |
| 標準 年 | 1,840 | 1,257 | **32%** | 40% | 510 | **72%** |
| 進階 月 | 368 | 213 | **42%** | 60% | 128 | **65%** |
| 進階 年 | 3,689 | 2,562 | **31%** | 50% | 1,287 | **65%** |
| 對照：點數包 400 | 2,034 | 988 | 51% | — | — | — |
| 對照：現行月方案 199／32 點 | 183 | 79 | 57% | — | — | — |

- **合理使用率是假設**，沒有實際資料：較便宜的方案通常用得較少，年票後期使用量會下降。上線後要從 `credit_entries` 量「每期用掉的比例」，再校正這張表。
- 匯率升到 NT$34 時，100% 用完的毛利會降到月票 40–41%、年票 28–32%，仍然不會虧。
- 輕量月票的刷卡費以最低 NT$5 計，所以低價方案的固定費用占比偏高。這也是不建議再往下推出 NT$49 方案的原因。

### 免費會員

- 維持「註冊 60 點＋沒有月票的月份補到 10 點」，以點數顯示（提案 0003 的 3.9 (a)）。
- 上傳改為免費以後，60 點的意義改變：從「20 張照片」變成「約 12 套試穿」。一位免費會員用完註冊點數，成本約 NT$148；之後每月最多 NT$25。這是獲客成本，要靠全站每日上限與註冊防濫用（Turnstile、App Check）控制。
- 建議：有月票時**不再**另外補 10 點，月票額度取代免費補點；註冊時剩下的點數留在 `plan` 池，排在額度之後扣。

## 4. 風險與反方論點

### 4.1 重度使用者

- 設計上保證「100% 用完也不虧」，最差情況（進階年票、匯率 34）毛利仍約 28%。真正的風險是 **FASHN 漲價或改 credit 規則**：`POINT_COST` 會跟著改，但月票額度是預付的，已售出的期間只能吸收。
- 緩解：保留全站每日上限；年票條款寫明「每月額度以點數計，動作所需點數可能調整」；ADR 要記錄「1 點＝1 credit」這個錨點。

### 4.2 價格錨定

- **反方論點**：NT$99 方案可能分流原本會買 NT$199 的人，拉低平均客單價。另一個做法是只賣兩級（199／399），用點數包承接輕度使用者。
- 回應：衣櫥 App 的付費率本來就低，入門價可以降低第一次付款的門檻；而且輕量和標準的每點價差不大（4.95 對 4.74），標準方案多 2 倍以上額度，誘因清楚。**這仍是需要擁有者判斷的事**，上線後看各級購買比例。
- 國外衣櫥 App 的年繳折扣很深（40–50%）。會員比較後可能覺得「送 2 個月」不夠，但我們有實際生成成本，折扣不宜跟進。

### 4.3 現有方案會員的轉換

- 現行月方案（199 元／32 點，可累積到 64）與年方案（1,990 元）：建議**用到期滿，不主動轉換**；到期前 7 天的提醒改成推薦標準月票。期滿後 `plan` 池剩下的點數保留，排在額度之後扣。
- 對舊會員來說，「不累積」是退步（舊方案可累積到 64），但每月點數從 32 變 42，可以抵銷。目前只有測試付款（ADR 0084），實際受影響的人數應該很少。
- 「先買年票再升級」的處理：預付制沒有退款與按比例換算。建議第一版只允許「到期後換級」或「加買點數包」，升級帶入額度留到之後做（提案 0003 的 3.5）。

### 4.4 現行點數與成本的落差

- 「修圖：重畫商品圖」收 2 點，成本卻是 3 credits（NT$7.41）。以年票每點淨收入約 NT$3.6 計算，2 點只收回約 NT$7.2，**會小虧**。建議上傳免費時一起改成 3 點，和 packshot 一致。
- 額外角色欄位幾乎沒有成本，收 1 點是純利，沒問題。

### 4.5 其他

- **百分比不透明**：`/plans` 必須寫出「100% ≈ 約 N 套」，動作前顯示「約 12%」，否則與揭露原則衝突（提案 0003 的 3.7）。
- **沒有自動續約，留存較低**：每月要回來買一次，會偏向年票。這可以接受，但要在 `/plans` 做好到期提醒（目前只有站內提醒，沒有寄信）。
- **電子發票**：正式收費前仍需處理（ADR 0082 尚未做），價格不受影響。
- **百分比的顆粒度**：輕量月票 20 點，一次背面就是 10%，百分比跳動明顯；這是額度小的代價。

## 5. 需要擁有者確認的問題

1. 三級價格 **99／199／399**，額度 **20／42／86 點**，是否接受？或改成兩級（199／399）？
2. 年票「送 2 個月」（月費 × 10）是否接受？要不要給更深的折扣，接受年票 100% 用完時毛利低於 30%？
3. 毛利底線：月票 100% 用完 ≥ 40%、年票 ≥ 30%，這個標準是否同意？
4. 有月票時是否停止「免費每月補到 10 點」（建議停止）？
5. 上傳免費以後，註冊贈點維持 60，還是降到 30？60 點現在等於約 12 套試穿。
6. 「重畫商品圖」從 2 點改成 3 點？
7. Packshot 作為可選付費動作，是否維持 3 點？
8. 現行月方案、年方案是否同時停賣，讓已購買的會員用到期滿？
9. 等級名稱：輕量／標準／進階，或其他名稱（例如 Lite／Plus／Pro）？
10. 免費上傳的每日上限（現在照片處理每 24 小時 60 張）是否維持？
11. 請確認目前的 Supabase、Vercel 方案與綠界實際費率（最低 NT$5、每筆 NT$1），以便校正固定成本與淨收入。

## 來源

- 匯率：[Wise USD→TWD 歷史](https://wise.com/us/currency-converter/usd-to-twd-rate/history)、[Yahoo Finance TWD=X](https://finance.yahoo.com/quote/TWD=X/)（2026-11-19 約 32.94，依搜尋摘要；正式定價前請再核對）
- FASHN：https://help.fashn.ai/plans-and-pricing/api-pricing
- Supabase：https://supabase.com/pricing
- Indyx：https://adapty.io/paywall-library/indyx/ 、https://www.myindyx.com/versus/indyx-vs-cladwell
- Acloset：https://www.acloset.app/announcements/subscription-plans-overview-eb9fc8/ 、https://aipicks.jp/tool/acloset/pricing
- Smart Closet：https://apps.apple.com/id/app/id1198057728
- Whering：https://apps.apple.com/gb/app/id1519461680
- Picsart：https://support.picsart.com/hc/en-us/articles/35102132133149-Picsart-Subscription-Plans-Explained-Monthly-vs-Yearly-Options
- Shopify 試穿外掛：https://apps.shopify.com/snapit-ai-virtual-try-on 、https://www.perfectcorp.com/business/blog/ai-clothes/virtual-try-on-api-pricing
- 台灣價格：https://www.spotify.com/tw/promo/va-60dt/ 、https://technews.tw/2026/04/11/youtube-raises-youtube-premium-s-prices-in-the-us/ 、https://www.bnext.com.tw/article/83303/dcard-premium-2025 、https://www.money101.com.tw/blog/kkbox-%E6%9C%88%E8%B2%BB-%E5%AD%B8%E7%94%9F%E6%96%B9%E6%A1%88-hifi-%E8%A9%A6%E7%94%A8
- 年繳折扣：https://revenuecat.com/state-of-subscription-apps-2024/
- AI 毛利：https://a16z.com/questioning-margins-is-a-boring-cliche 、https://resources.rework.com/libraries/ai-startup-growth/ai-vs-saas-gross-margins 、https://www.revenuecat.com/blog/growth/ai-feature-cost-subscription-app-margins
