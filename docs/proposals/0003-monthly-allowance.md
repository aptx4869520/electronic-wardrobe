# 提案 0003：月訂閱額度（以百分比顯示）加上加購點數

狀態：提案，尚未決定（2026-11-22）。擁有者已選「方案 C」：月訂閱給每月額度，會員看到的是「本月已用 35%」；額度用完才扣加購點數。本文件只是研究與設計，沒有改程式、沒有 migration。決定後要新增一筆 ADR（會取代 ADR 0084 的部分內容）。

## 要解決的問題

目前會員買的是「點數」：免費每月補到 10 點、預付月方案每月 32 點（上限 64），或買點數包（不過期）。擁有者想改成像 Claude／Cursor 的用量條：訂閱方案給一個「本月額度」，以百分比呈現；超出的部分才用另外買的點數。

要回答的事：

1. 現在的點數、退款、購買怎麼運作（這套要保留成內部單位）。
2. 綠界（ECPay）能不能做信用卡定期定額自動扣款，限制是什麼；台灣自動續約的消費者保護規定。
3. 資料模型、扣點順序、週期重置、續約失敗／取消／升級、百分比算法、管理員與無限帳號、方案分級。
4. 最強的反對論點、風險與分階段實作。

## 1. 現況（已讀程式碼確認）

### 點數帳本

- `supabase/migrations/20261117090000_points_and_payments.sql`：三張表。
  - `credit_entries`：只增不改的帳本，餘額＝`delta` 加總。`pool` 只有 `plan`（註冊 60、免費每月補到 10、方案每月點數）與 `paid`（買的點數，不過期）。`reason`：`signup_grant`、`monthly_grant`、`subscription_grant`、`purchase`、`spend`、`refund`、`adjustment`。唯一索引 `(workspace_id, reason, reference, pool)` 讓重送與重複通知只算一次。沒有 `expires_at` 欄位（ADR 0080 提過，ADR 0082 沒做）。
  - `payments`：每筆結帳一列，`merchant_trade_no` 唯一，`product` 限 `pack50/150/400`、`monthly`、`yearly`。
  - `subscriptions`：`status` 只有 `active`（定期定額，會續扣）與 `canceled`（不再扣款，點數給到 `current_period_end`）；`charges` 記成功扣款次數；每個 workspace 最多一筆 `active`。
- `src/features/credits/pricing.ts`：`POINT_COST`（試穿每件 2、去背 1、背面 2、上傳 3、照片試穿每件 2、修圖 2／1、像素角色 1、角色欄位 1）、`FREE_POINTS`、`PLAN_POINTS`、`PACKS`、`PLANS`、`monthKey()`（台北時區的月份）。
- `src/features/credits/credit-ledger.ts`：
  - `grantDue()`：**讀或扣點數時才發放**，不靠排程。註冊 60 點一次；有方案時每月發方案點數（補到上限 64）；沒方案時每月補到 10。定期定額方案以日曆月為 reference，預付方案以「剩幾個月」（`monthsLeft`）為 reference（ADR 0084）。
  - `spendPoints()`：鎖 workspace 列 → `grantDue` → 讀餘額 → 不足回 `short`；足夠就先扣 `plan` 再扣 `paid`，各寫一筆 `spend`。
  - `refundPoints(prefix)`：把 reference 開頭相符、還沒退過的 `spend` 原路退回原本的 pool。
  - `createPostgresPointsAccount()`：試穿以外（上傳、像素角色、角色欄位）每次一個交易。
- 呼叫端：試穿在 `src/features/try-on/repositories/postgres-try-on-repository.ts` 的 claim 交易裡扣點，失敗（`advance` 到 failed 或 `fail`）就退；照片試穿 `src/features/try-on/services/photo-try-on-service.ts`；像素角色與角色欄位 `src/features/profile/services/member-character.ts`；修圖見 ADR 0082 附錄。

### 購買（ECPay AIO）

- `src/lib/server/payments/ecpay.ts`：CheckMacValue（SHA-256）、`checkoutForm()`（已支援定期定額的 `PeriodAmount/PeriodType/Frequency/ExecTimes/PeriodReturnURL`，目前不使用）、`cancelRecurring()`（CreditCardPeriodAction `Action=Cancel`）。
- `src/features/payments/services/payment-service.ts`：
  - `startCheckout`：記一筆 pending 訂單、回傳簽好的表單，由瀏覽器送去綠界；仍有 `active` 定期定額方案時拒絕再買方案。
  - `recordPayment`：驗簽、MerchantID、金額相符才算；`ReturnURL`（`/api/payments/ecpay/notify`）與 `OrderResultURL`（`/api/payments/ecpay/result`）都會呼叫，只算一次並回傳 `newlyPaid` 給收據信（ADR 0085）。點數包寫一筆 `purchase`；方案則新增或延長 `subscriptions`（預付，status 存 `canceled`）。
  - `recordRenewal`：`/api/payments/ecpay/period`，處理 ADR 0082 時代的定期定額續扣，`current_period_end` = 首次付款 + N 期 + 3 天寬限。
  - `cancelPlan`：呼叫綠界終止，成功才改成 `canceled`。
- `src/features/payments/actions/payments.ts`：`startCheckout(product, agreed)`，沒勾「同意立即提供、不適用 7 日解除權」就拒絕。
- `src/features/payments/components/plans-view.tsx`：`/plans` 顯示餘額（plan／paid 分開）、方案到期提醒、取消按鈕（只對續扣方案）。

### 管理員與無限帳號

- `TRY_ON_UNLIMITED_EMAILS`（`limitsFor()` in `src/features/try-on/services/try-on-service.ts`）：`charge: false`，完全不扣點，UI 顯示無限符號。
- `ADMIN_EMAILS`（`src/features/admin/admin-access.ts`，ADR 0097）：不受每日限制，但**照常扣點**，除非也在無限名單。

### 為什麼現在是預付方案

ADR 0084：綠界客服頁把定期定額列為「特約賣家」才能開的服務，擁有者的帳號不確定能不能開，所以 11/19 改成一次付清的預付方案，不自動續約。**這仍是方案 C 的最大前提，見第 2 節。**

## 2. 查證結果

### 2.1 綠界信用卡定期定額（官方技術文件，2026-11-22 讀取）

| 項目 | 內容 | 來源 |
|---|---|---|
| 參數 | `PeriodAmount`（每期金額，須等於 TotalAmount，整數新台幣）、`PeriodType` D/M/Y、`Frequency`（D 1–365、M 1–12、Y 只能 1）、`ExecTimes`（至少 2；D、M 最多 999，Y 最多 99） | [AIO 定期定額 ?p=2868](https://developers.ecpay.com.tw/?p=2868) |
| 首期 | 第一次授權失敗，訂單不進排程，要重新建單 | 同上 |
| 金額 | 每期金額固定，不能改；不能與分期、紅利折抵併用 | 同上 |
| 扣款日 | 月／年週期遇到該月沒有的日期，改在當月最後一天 | 同上 |
| 連續失敗 | 失敗 6 次自動取消之後的扣款（從第 2 期起算，補授權失敗也算） | 同上 |
| 卡別 | 不支援銀聯；國外卡需另開功能；VISA、JCB、MASTER | 同上 |
| 每期通知 | 第 2 期起每次授權後 POST 到 `PeriodReturnURL`，欄位含 `RtnCode`、`Amount`、`TotalSuccessTimes`、`ProcessDate`、`gwsr`、`CheckMacValue`；**每期只送一次，沒收到要用查詢 API 查**；回 `1|OK` | [定期定額通知 ?p=5631](https://developers.ecpay.com.tw/?p=5631) |
| 查詢 | 「信用卡定期定額訂單查詢」可查每次授權明細 | [?p=2892](https://developers.ecpay.com.tw/2892/) |
| 終止／補授權 | `CreditCardPeriodAction`：`ReAuth`（最近一期失敗時補授權，測試環境不能測）與 `Cancel`（終止之後的扣款，**不能重新啟用**，要重建訂單）；已停用回 `90100149`；其他變更只能在廠商後台 | [?p=2900](https://developers.ecpay.com.tw/?p=2900) |
| 誰能開 | 客服頁：特約賣家可開通分期、定期定額、國外卡、銀聯；一般會員只能一次付清與紅利折抵 | [support.ecpay.com.tw/25120](https://support.ecpay.com.tw/25120/) |

推論與未證實：

- **未證實**：擁有者目前的綠界帳號類型能否開定期定額、要不要升特約、費率與審核條件。官方頁沒寫費用。要直接問綠界業務。
- **文件沒寫清楚**：失敗的那一期會不會送 `PeriodReturnURL`（?p=5631 的說明寫「成功授權後」，但欄位又說 RtnCode 非 1 要查後台）。設計上兩種都要處理，並用查詢 API 對帳。
- **未證實**：綠界是否提供消費者自己終止的介面。依文件，終止 API 是商店呼叫的，所以會員取消一律經由本站按鈕 → 本站呼叫 `Cancel`。會員當然也可以找發卡銀行止付，那會變成連續失敗。
- 不能改金額 ⇒ 升級／降級只能「終止舊訂單 + 會員重新刷卡建新訂單」，而且建新訂單必須由會員瀏覽器送出綠界頁面，不能在背景替會員換方案。

### 2.2 台灣消費者保護（自動續約）

| 項目 | 內容 | 狀態 |
|---|---|---|
| 法源 | 消保法第 17 條：主管機關可公告特定行業定型化契約應記載／不得記載事項，違反的條款無效，第 56-1 條可罰 | 已確認（[台北市法規轉載的消保處函](https://laws.gov.taipei/law/Interpretation/RelatedLaw/FE339774)、[經濟部 105 年版全文](https://gcis.nat.gov.tw/mainNew/matterAction.do?method=showFile&fileNo=t70262_p)） |
| 現行規範 | 「零售業等網路交易定型化契約應記載及不得記載事項」，現由數位發展部主管 | 已確認（[行政院頁面](https://www.ey.gov.tw/Page/DFB720D019CCCB0A/cfed6708-23de-47a0-a828-0548d8004515)） |
| 2026 修正草案 | 2026-01-16 預告修正前言及不得記載事項第 9 點：不得預設同意自動續約扣款、不得記載「續約扣款前不另通知」、同意前清楚揭露續約期間、金額、週期與取消方式、不得妨礙取消（「易進易出」）；勾選框須未預選 | 草案內容已確認（[CNA 2026-06-13](https://www.cna.com.tw/news/ahel/202606130025.aspx)、[數產署草案預告](https://moda.gov.tw/ADI/services/laws-regulations/draftforum/1093)） |
| 是否已生效 | 報導稱 2026 年 6 月送行政院消保處審議，核定後由數發部公告 | **未證實**：沒找到核定或生效公告（數發部法規系統對自動抓取回 403）；請擁有者或律師查行政院公報 |
| 提前幾天通知 | 草案報導沒有寫天數 | **未證實** |
| 7 日解除權 | 本站條款已用「通訊交易解除權合理例外情事適用準則」，付款前勾選同意後不適用 | 依現有條款；續約那幾期是否同樣適用，**需請律師或會計師確認** |

不管草案是否生效，建議直接照它的原則設計（明示勾選、續扣前通知、一鍵取消），成本不高，也避開將來改版。

## 3. 設計

### 3.1 核心想法

點數帳本保持唯一的內部單位。訂閱的每個計費週期發一筆會到期的「額度」（allowance）入帳，用的是同一個帳本；UI 只是把「這期發了多少、還剩多少」換算成百分比。買的點數照舊是 `paid`，永不過期。

```
會員動作（試穿、上傳…）── 成本以點數計（POINT_COST 不變）
        │
        ▼
spendPoints：鎖 workspace → grantDue（含開新額度期、結算過期期）
        │
        ├─① allowance（本期額度，會到期）
        ├─② plan（舊的註冊／免費／預付方案點數，過渡期）
        └─③ paid（買的點數，不過期）
        │
        ▼
UI：有額度期 →「本月已用 35% · 12/5 重置」；額度用完 →「本月額度已用完，正在使用點數：剩 48 點」
```

### 3.2 資料模型（草圖，不是 migration）

**credit_entries（改）**

- `pool` 加 `allowance`。
- `reason` 加 `allowance_grant`、`expiry`。
- 加 `period_id text null references allowance_periods(id)`：額度相關的發放、扣用、退回、到期都指向它，讓「這期用了多少」可直接加總，不必用 reference 字串猜。
- 唯一索引不變（`allowance_grant` 的 reference = period id）。

**allowance_periods（新）**：每個額度期一列。

| 欄位 | 說明 |
|---|---|
| `id` | |
| `workspace_id` | |
| `subscription_id` | 來源訂閱 |
| `tier` | 當期方案等級（快照，方案之後改名或改量不影響舊期） |
| `starts_at`, `ends_at` | 半開區間 [starts, ends) |
| `granted` | 本期發的點數（含升級時帶入的餘額，見 3.5） |
| `closed_at` | 結算（寫 `expiry`）的時間；null 表示仍開著 |

唯一 `(subscription_id, starts_at)`，避免同一期開兩次。

**subscriptions（改）**

- `plan` 改成 `tier`（或另加 `tier`，保留 `plan` 給舊資料）。
- `billing`：`recurring`（定期定額）或 `prepaid`（一次付清的月票，見 3.8 備案）。
- `status`：`active`（會續扣）、`past_due`（該扣沒扣到，寬限中）、`canceled`（不再扣，用到 `paid_through`）、`ended`。
- `anchor_at`：第一期開始時間，用來算每期邊界。
- `paid_through`：已付款涵蓋到何時（取代 `current_period_end` 的語意，可沿用欄位名）。
- `canceled_at`、`ended_reason`（`member`、`failed_payments`、`upgrade`、`admin`）。
- 仍維持每個 workspace 最多一筆 `active`／`past_due`。

**subscription_charges（新）**：每一次扣款一列。定期定額的續扣共用同一個 `MerchantTradeNo`，塞不進 `payments.merchant_trade_no unique`，所以另開表。

| 欄位 | 說明 |
|---|---|
| `subscription_id`, `sequence`（= TotalSuccessTimes） | 唯一，重複通知只算一次 |
| `amount_ntd`, `status`（`paid`／`failed`）, `provider_trade_no`（gwsr）, `processed_at`, `rtn_msg` | 對帳、收據、發票用 |

`payments.product` 的 check 要加新方案的產品代號。

**方案目錄放在程式碼**（`pricing.ts` 加 `TIERS`），不進資料庫，和現在 `PACKS`、`PLANS` 一致。

### 3.3 扣點順序

1. `allowance`：目前開著的額度期。
2. `plan`：舊的註冊 60 點、免費補點、ADR 0084 預付方案剩下的點數（過渡期，見 3.9）。
3. `paid`：買的點數。

一次動作可能跨池扣（例如額度剩 1、成本 2）：沿用現在 `spendPoints` 的拆法，寫成依序走過池子清單，每池一筆 `spend`。refund 已經是「退回原池」，不用改。

**額度期已經結束才退款**（例如期末最後一分鐘開始的試穿在下一期才失敗）：建議退到 `paid`，而不是退回已過期的額度。理由：失敗本來就不該讓會員吃虧；這種情況很少；會員很難故意製造失敗。代價是極少量額度變成不過期點數。（待擁有者決定，見第 6 節。）

### 3.4 週期與到期

- 期間以 `anchor_at` 的「日」為準，每月同一天（綠界遇到沒有的日期會扣在月底，期邊界也照做：1/31 開始的方案，2 月的期從 2/28 起）。年繳方案仍每月重置一次額度，只是一年扣一次款。
- **延續現在「讀的時候才發放」的做法**：`grantDue` 先結算過期的期（寫一筆 `expiry`，delta = 該期剩下的額度，`closed_at` = now），再看訂閱的 `paid_through` 是否涵蓋現在，涵蓋才開新期並寫 `allowance_grant`。不需要排程就能正確；排程（3.6）只是為了通知與對帳。
- 額度**不累積**到下一期（這是「百分比」好懂的前提；要累積就會出現超過 100% 的狀況）。
- 餘額計算 `readBalance` 改為三池；`allowance` 池在結算後自然歸零。

### 3.5 續約失敗、取消、升級、降級

```
           首期付款成功（ReturnURL）
                    │
                    ▼
               ┌─ active ──────── 會員取消 ──► canceled ── paid_through 到 ──► ended
               │    │                               ▲
  續扣成功 ────┘    │ 期末 + 寬限內沒收到成功通知     │ 會員取消
  （paid_through    ▼                               │
   延一期）      past_due ── 補扣成功 ──► active      │
                    │                               │
                    └── 綠界連續 6 次失敗或超過寬限 ──► ended（failed_payments）
```

- **續扣成功**：`PeriodReturnURL` 驗簽、MerchantID、金額相符 → 寫 `subscription_charges`，`paid_through = anchor + TotalSuccessTimes 期`。寄收據信（ADR 0085 機制）。
- **續扣失敗或沒收到通知**：期末沒有成功紀錄 → `past_due`。**不發新一期額度**（因為沒收到錢），會員仍可用買的點數；`/plans` 顯示「付款未成功，請更新卡片或重新訂閱」。寬限 N 天（建議 3–7 天）內每天用查詢 API 對帳；綠界補扣成功就回到 `active` 並補開本期。超過寬限或綠界因 6 次失敗自動停用 → 呼叫 `Cancel`（已停用回 90100149 也視為結束）→ `ended`。
  - 另一種做法是寬限期內先給額度（像 ADR 0082 的 3 天寬限）。對會員友善，但收不到錢就是白送 FASHN 成本。建議不先給，待決定。
- **取消**：`/plans` 一個按鈕、二次確認，呼叫 `Cancel`（不能復原）→ `canceled`；本期額度照常用到 `paid_through`。重新訂閱要重新刷卡（綠界限制）。取消流程不能比訂閱難（2026 草案「易進易出」）。
- **升級**（例如 輕量 → 標準）：因為綠界不能改金額，做法是：會員在本站確認 → 瀏覽器送新方案的定期定額訂單 → 新訂單首期成功後，本站呼叫舊訂單 `Cancel`，舊期立即結算，新期從現在開始。舊期沒用完的額度**帶進新期的 `granted`**（一次性，避免會員覺得升級吃虧），不做金額按比例退款（退款要在綠界後台操作，成本高）。新訂單成功但舊訂單取消失敗時，要有重試與管理員提醒，否則會被扣兩份（**最大的實作風險之一**）。
- **降級**：不能等到期末在背景自動換，因為新訂單需要會員親自刷卡。建議：會員按降級 → 立即終止舊訂單（舊方案用到 `paid_through`）→ 到期前 3 天提醒會員刷低階方案。或者簡化成「取消後再訂閱」。待決定。

### 3.6 需要的排程（新基礎設施）

`vercel.json` 目前沒有 cron。自動續約至少需要一個每日工作（Vercel Cron 呼叫受密鑰保護的 route）：

1. 續扣前 N 天寄通知信（金額、日期、取消連結）。年繳尤其重要。
2. 對帳：前一天應扣而沒收到通知的訂閱，用查詢 API（?p=2892）補記成功或標記 `past_due`。
3. 超過寬限的訂閱終止。

額度的發放與到期仍在讀取時完成，排程壞掉也不會算錯點數，只會少寄信或晚發現失敗。

### 3.7 百分比怎麼算、怎麼顯示

```
granted   = 本期 allowance_grant（含升級帶入）
remaining = 本期 allowance 池加總（grant + spend + refund）
usedPct   = (granted − remaining) / granted × 100
```

- 顯示時**無條件進位**到整數，但只有 `remaining = 0` 才顯示 100%；有用過但不到 1% 顯示「<1%」。進位讓會員不會因為「顯示 99%」以為還有很多。
- 若 `remaining` 小於最便宜的動作成本（1 點），視同用完。
- 每個付費動作前顯示成本：有額度時顯示「約 4%」（cost / granted），額度不夠會跨到點數時顯示「額度 2% + 1 點」。
- 主要位置：`/plans` 的進度條、個人頁的點數卡（`profile-shell.tsx` 現在顯示數字或無限符號）、試穿面板。文案例：「本月已用 35% · 12 月 5 日重置」；用完：「本月額度已用完 · 正在使用點數，剩 48 點」；無訂閱：只顯示點數。
- **透明度**：方案說明頁要寫出 100% 大約等於什麼（例如「約 N 套上衣加褲子的試穿」），否則百分比對消費者來說是黑箱，也和「清楚揭露」的要求衝突。
- 計算放在 `credit-ledger.ts` 新增 `readAllowance()`，回傳 `{ granted, remaining, usedPercent, resetsAt }`，伺服器算好再給 UI，避免前後端算法不一致。

### 3.8 綠界開不了定期定額時的備案

模型設計成「額度期的來源」可以是定期定額，也可以是預付：

- `billing = 'prepaid'`：會員一次付清 1 個月（或 12 個月），每個月開一個額度期，到期不續；`paid_through` 由付款延長，和 ADR 0084 現在的延長方式相同。
- UI 一樣顯示百分比與重置日，只是多一個「到期前續買」提醒。

所以第 1 階段可以先上預付版本，不必等綠界審核；拿到定期定額後再加 `recurring`。

### 3.9 免費會員與舊資料

- 免費會員：選項 (a) 維持現在的「註冊 60 點 + 每月補到 10 點」，只顯示點數；(b) 免費也改成小額度，同樣以百分比顯示。建議 (a)：免費額度做成百分比，會讓「免費用完 100%」很快出現，反而推人離開；而且兩套顯示並存時，付費才看到百分比也是一種升級感。待決定。
- ADR 0084 預付方案的會員：方案照舊用到期滿，`plan` 池點數保留並排在額度之後扣。到期後不再賣舊的 `monthly`／`yearly` 產品。
- 不需要搬資料：額度從新訂閱開始才產生。

### 3.10 管理員與無限帳號

- `TRY_ON_UNLIMITED_EMAILS`（`charge: false`）：不經帳本，不受影響；UI 繼續顯示無限符號，不顯示百分比。
- `ADMIN_EMAILS`：照常扣點；若管理員有訂閱，就照常顯示百分比。建議加一個管理員工具：在 Members 列表對某會員寫一筆 `adjustment`（加點數或加本期額度），供客服補償，取代退刷。
- Members 列表（`src/features/admin/members.ts`）多顯示方案等級、本期已用百分比、訂閱狀態（尤其 `past_due`）。

### 3.11 方案分級（價格留空，由擁有者決定）

| 等級 | 月費 | 年費 | 每月額度（內部點數） | 大約可做 | 說明 |
|---|---|---|---|---|---|
| 免費 | 0 | — | 不給額度（現行 60 + 每月補到 10 點） | 每月約 2 套 | 見 3.9 |
| 輕量 | NT$〔待定〕 | NT$〔待定〕 | 〔例：40〕 | 約 8 套上衣 + 褲子 | |
| 標準 | NT$〔待定〕 | NT$〔待定〕 | 〔例：100〕 | 約 20 套 | 主推 |
| 進階 | NT$〔待定〕 | NT$〔待定〕 | 〔例：250〕 | 約 50 套 | 重度使用 |
| 加購點數 | 沿用 50／150／400 點包 | — | 不過期 | | 額度用完後使用 |

「約幾套」用 `POINT_COST.piece × 2 + POINT_COST.cutout = 5` 點計算。定價下限：ADR 0080／0082 附錄的算法（價格 ÷ 1.05 營業稅、扣 2.75% 刷卡費、1 點成本約 US$0.075），**假設額度全部用完**仍不能虧，因為百分比模式會鼓勵會員把額度用到 100%。另外加購點數的單價應高於訂閱內點數的單價，否則沒有人訂閱。

## 4. 最強的反對論點與風險

### 反對論點

1. **百分比隱藏單價，可能損害信任，也和揭露原則衝突。** 會員看不到「一次試穿花多少」，只看到條在動；如果之後調整 `POINT_COST`，等於暗中漲價。Claude／Cursor 能這樣做，是因為成本本來就難以預測（token 數不固定）；Ordrobe 每個動作的成本是固定的整數，直接顯示點數反而更清楚。反駁：百分比的價值在於降低「每按一次都在花錢」的心理負擔；可以兩者並列（百分比 + 動作前顯示成本）。
2. **兩種貨幣同時存在（百分比與點數），認知負擔加倍。** 額度用完後畫面從百分比切換成點數，會員要理解兩套規則與扣用順序。
3. **用戶規模還很小。** 目前主要是同學與測試帳號，自動續約的價值在留存，但要先有付費會員；ADR 0084 自己也寫「等付費會員夠多再回頭看定期定額」。這次改動牽涉 migration、排程、綠界申請、條款修改，可能比收益大。
4. **綠界能力限制大。** 可能需要特約賣家資格；不能改金額，所以升降級要重刷卡；通知每期只送一次；終止不可逆。這些都讓訂閱的「順」打折。
5. **月額度不累積，會被視為「沒用完就沒了」**，與現在「plan 點數可累積到 64」相比，對會員是退步。

### 風險

| 風險 | 影響 | 緩解 |
|---|---|---|
| 綠界不給開定期定額或費用高 | 方案 C 的自動續約做不出來 | 先上預付版（3.8），同時向綠界確認 |
| 升級時新訂單成功、舊訂單取消失敗 | 會員被重複扣款 | 取消重試、管理員警示、對帳排程；必要時在綠界後台退刷 |
| 漏收續扣通知 | 有付錢卻沒額度 | 每日用查詢 API 對帳；`grantDue` 只看 `paid_through` |
| 自動續約規範生效且要求更多（例如固定提前天數） | 需要再改流程 | 現在就做明示勾選、事前通知、一鍵取消 |
| 每期扣款都要開電子發票 | 目前沒有發票（ADR 0082 Not yet） | 正式收費前必須接綠界發票 API 或手動開；請會計師確認 |
| 額度給太多 | 全部用完時毛利為負 | 用「全部用完」情境定價；保留全站每日上限 |
| 時區與月底邊界 | 少給或多給一期 | 期邊界只由 `anchor_at` 與付款次數計算，寫單元測試（1/31、閏年、台北時區） |
| Preview 部署有 Vercel 驗證 | 綠界通知打不到 | ADR 0082 已知；續扣通知沒有瀏覽器回來的備援，只能在 Production 或對帳補記 |

## 5. 分階段實作

| 階段 | 內容 | 驗收 | 需要擁有者 |
|---|---|---|---|
| 0 決策與確認 | 回答第 6 節；向綠界確認定期定額資格與費用；向會計師／律師確認發票、7 日解除權、自動續約規範是否生效 | 寫成 ADR | 是 |
| 1 額度模型（預付） | migration：`allowance` 池、`allowance_periods`、`subscriptions` 新欄位；`grantDue`／`spendPoints`／`readAllowance`；方案目錄 `TIERS`；預付購買；`/plans` 與個人頁百分比 UI；條款更新 | 本機資料庫測試：發放、跨池扣、期末結算、退款跨期、月底日期；375px 與桌面畫面 | migration 前同意 |
| 2 定期定額 | 啟用 `checkoutForm` 的 period 參數；`subscription_charges`；`recordRenewal` 改寫；取消；`past_due` 與寬限；Vercel Cron（續扣前通知、對帳、終止）；續扣收據信 | 綠界測試環境：首期、模擬續扣、失敗、取消；正式環境一筆小額真實訂閱 | 綠界開通、cron 密鑰 |
| 3 升降級與發票 | 升級帶入餘額、雙訂單保護；降級流程；電子發票 | 測試環境完整走一次升級與降級 | 發票設定 |
| 4 收尾 | 停賣舊 `monthly`／`yearly`；Members 列表顯示方案與百分比；管理員補償工具 | 舊預付方案到期後行為正確 | 是 |

## 6. 待擁有者決定

1. 綠界：是否申請特約賣家／定期定額（費用與條件要先問）；拿不到時是否接受先上預付版。
2. 方案等級數量、各級月費與年費、每月額度點數。
3. 是否提供年繳；年繳是否每月重置額度。
4. 免費會員維持點數顯示，還是也改成小額度百分比。
5. 額度是否完全不累積（建議不累積）。
6. 續扣失敗時，寬限期內是否先給新一期額度；寬限天數。
7. 期末後才失敗的退款，退到 `paid`（建議）還是丟棄。
8. 升級時舊期未用額度是否帶入新期（建議帶入）；降級要「立即換」還是「到期後重新訂閱」。
9. 動作前顯示成本用百分比、點數，還是兩者並列。
10. 方案說明頁是否寫出「100% 大約等於幾套試穿」（建議要寫）。
11. 續扣前幾天寄通知信（建議 7 天，年繳 7–14 天）。
12. ADR 0084 預付方案的會員如何轉換（建議用到期滿，不主動轉）。
13. 正式收費前電子發票的處理方式（會計師）。
