# Handoff

Current checkpoint: [CURRENT_STATE.md](CURRENT_STATE.md). Latest decision: [ADR 0069](docs/adr/0069-external-read-only-database-health.md).

MODEL now provides additive Mannequin / My photo modes with local product/person imports, owned wardrobe/saved-look selection, shared quotas and a separate private FASHN pipeline. Original mannequin geometry, sizing and generation remain intact. No schema/dependency/deployment change and no paid inference performed.

Previous mannequin/UI checkpoint, presets, asset identities and verification are preserved in [the archived current state](docs/archive/CURRENT_STATE-before-personal-photo-2026-11-03.md). Sculpture compatibility remains governed by [ADR 0065](docs/adr/0065-style-first-body-sculptures.md); rebuild instructions: [tools/mannequin/README.md](tools/mannequin/README.md).

Use CURRENT_STATE for completed validation and remaining live-service limitations. Never run paid inference merely to recheck the import UI.

Latest UI polish: separate selection/action rows and more breathing room; photo actions use shared icon-label reveal, saved-look options stay on one line, and mode captions explicitly name try-on. Spacing control points and the optional MorphSelect singleLine behavior are in docs/UI_TUNING.md.

Face-first checkpoint: new personal-photo jobs use Product to Model with face_reference and a fixed white cyclorama reference, then Try-On Max for later pieces. New photo2-white-studio cache namespace; old photo1 jobs remain compatible. UI asks for a face portrait and states generated body proportions. Owner approved first-piece 5 credits / later-piece 2 credits; no paid inference performed.

New-piece checkpoint: owner approved default Packshot + transparent removal; source-aligned masks skipped, private original retained with asset cleanup. Optional Nano Touch up remains separate. Six inline hidden photo-example cards support hover/focus/touch. No paid inference; actual quality/cost and hosting duration require live review. See ADR 0068 and CURRENT_STATE.

Database health (2026-11-06): prepared GitHub Actions cron every 6 hours and a fixed read-only psql script with project/TLS validation. OFF pending default-branch publishing plus dedicated health Secrets/Variables. No live DB query or cloud configuration changed. Follow tools/ops/README.md; verify manual and scheduled runs before calling it active.

2026-11-07: isolated local `chore/supabase-health` review at `/private/tmp/wardrobe-health-review-20261107`, based on live default `feature/closet-grid` (`7844ec9`). 3 native Node tests passed; secrets/variables absent; explicit publication approval pending. Do not merge the dirty app branch to enable this schedule.

2026-11-11: owner approved publishing health-only files and manual testing. Published 0f76bb9/df69a8b to default feature/closet-grid. Run 42990023853 passed 4 offline tests but refused connection: recognized pooler host, username project suffix mismatch. Owner must correct URL username in GitHub Secret; no password/TLS/SQL validation yet. Auto schedule remains false. See CURRENT_STATE for next step.

Latest 2026-11-11 test: 42994274614 failed target validation after URL Secret and PROJECT_REF changed during testing. PROJECT_REF now ieadpsrroowrjdlgnszz; previous cedcipmgojwsqedoswmu attempt reached DB connection but failed without a recognized category. 5 native tests pass. Confirm intended project and consistent settings before retry. Auto schedule remains false.

2026-11-11 19:00 Asia/Taipei: original wardrobe project ieadpsrroowrjdlgnszz manual test succeeded after owner created account/updated Secrets. Run 43008292997: 5 native tests passed; TLS-verified read-only SELECT 1 returned ok:true. Automatic schedule remains false pending explicit activation approval. Previous failed-run notes are superseded by this success; see CURRENT_STATE.

2026-11-11 19:03 Asia/Taipei: owner explicitly approved every-six-hour automation. GitHub SUPABASE_HEALTH_ENABLED=true read back, workflow active, original project ID verified. Manual SELECT 1 already successful; first scheduled run pending (next nominal Taiwan 20:23). Local dev started on 127.0.0.1:3000 at owner request.

2026-11-11 local startup fix: Colima stopped caused app ECONNREFUSED at 127.0.0.1:54322. Started existing Colima; original DB/Storage containers auto-restored healthy and read-only SELECT 1 passed. No reset or cloud/config/code changes. User refresh of authenticated page is still required to verify member UI.

2026-11-11 deployment preparation: latest dirty working tree passed full check (261 tests/82 skipped, 18-route build). Safe source snapshot at /private/tmp/electronic-wardrobe-deploy-20261111 with SHA256 manifest; no environment files or MCP config uploaded. Existing Vercel MCP project lookup returned 404. Official CLI device authorization is pending owner completion; target is existing project Preview, not Production. No deployment URL yet.

2026-11-11 deployment success: latest local app working tree deployed to existing electronic-wardrobe Preview, dpl_3HqKe8Vv9vsLdPokTtSKbJhGNdHH, https://electronic-wardrobe-733c70vr5-aptx4869520-8417s-projects.vercel.app. CLI inspect confirms preview/Ready. Production unchanged. Initial omitted tools/ops dependency fixed in deployment snapshot; native 5 tests pass. Full local check passed (261 tests/82 skipped/18-route build). Safe snapshot and SHA256 manifest retained under /private/tmp/electronic-wardrobe-deploy-20261111; no local env or MCP uploaded. Existing Vercel auth protection retained; signed-in data and paid provider flow remain unverified. No app Git commit/push performed.

2026-11-27 本機方案卡片：折扣百分比與劃線原價同列；條列採懸掛縮排，換行對齊首字。lint/typecheck/build 與隔離瀏覽器桌機／手機版面通過；未驗收完整登入頁、未提交或部署。詳見 CURRENT_STATE.md。

2026-11-27 點數卡片方案標籤：方案頁、個人頁右上角同步顯示 VIP／付費名稱，免費不顯示；VIP 優先。Profile 從伺服器既有 memberTier 讀取有效方案，無 schema／權限變更。lint、typecheck、build 通過；實際 JSX 的六種方案分支與兩處 CSS 的桌機／手機隔離版面通過。完整登入頁未驗收；未提交／部署。

2026-11-27：高解析勾選框已套用使用者選定 D 滑動開關（personal-photo-studio.module.css / .hd，JSX role=switch），保留原有控制狀態。lint/typecheck/build 與隔離瀏覽器點擊／鍵盤／停用／窄螢幕驗證通過；未提交／部署、未付費生成。

2026-11-27 照片工具與媒體庫：已完成本機程式（ADR 0104），Model「生成」上傳、Photos 照片／影片／自動分類、修圖／裁切／擴圖／升畫質另存。沿用現有表，12點預留實際結算；真實 PostgreSQL 回滾測試與實際 UI 元件預覽通過，未付費實測／部署／提交。最新狀態與驗證見 CURRENT_STATE.md。

## 2026-11-27 — Shared media collections

Owner-approved ADR 0105 adds a shared collection library, multi-collection membership, create/rename/delete and collection-specific photos/videos filters. New `src/features/media-collections/`; `/photos` composes existing photo/video viewers. Migration `20261127054512_media_collections.sql` applied only locally. Production must migrate before deploying the retirement cleanup. Originals stay when a collection or membership is removed. See CURRENT_STATE.md for final validation and known boundaries.

2026-11-27 follow-up: main Photos navigation/page becomes Library / 媒體庫 (media filters remain Photos / Videos). Generate empty uploader now centers below the anchored introduction through a dedicated remaining-space grid row; mobile subtracts header/tab navigation once. Temporary component preview removed; see CURRENT_STATE.md for verification.

Studio navigation follow-up: see ADR 0106 for the query overwrite bug and null Native History state requirement. Studio / 創作室; Photo tools / 照片工具; hover icon navigation, right-anchored categories and 3:4 empty uploader. Local review switches to `npm run start` after build; no cloud deployment. Temporary routes removed.

2026-11-27 refinements: Studio mode buttons now use distinct dress-form/person-portrait/crossed-tools icons with hover labels; Library photos/video/collections match shared responsive gutters and 1600px inner content width. Empty 3:4 uploader moved up one third of its flexible top gap. ADR 0107 adds second-row hanger clothing advice; existing weather API unchanged. See CURRENT_STATE.md for checks.

2026-11-27 button rule: repo AGENTS.md now prohibits enclosing button focus rings. Studio mode group anchors a 138px base width at right, labels expand left; touch keeps readable centered labels. Global button outlines cannot override this policy; Studio keyboard focus uses a short under-icon marker, image focus a bottom marker. Actual hover/right-edge, click, Tab and 390px layout checked; temporary route removed.

2026-11-27 weather toolbar A accepted: horizontal weather/hanger/What to wear; hover labels, delayed/slower weather fold. Shared pointer/keyboard reveal behavior now prevents sticky text after clicks/dialog focus return, documented in project AGENTS.md. No provider calls or points logic changed. Temporary preview route removed.

2026-11-27: 正背面改為 stageFooter 內置中分段控制，未選取 border/shadow 均無；Lint、typecheck、build通過。獨立 CSS 預覽寬窄版通過；登入人台整合視覺仍待驗收。

2026-11-27 Studio completion: ADR 0108 implements create/swap model, face swap, packshot and alpha PNG removal in shared photo tools, plus twelve single-line ICON entries centered on the mannequin column. `action` URL selects tools; uploads persist across switches. Fixed prices 4/6 (+6 for face reference), BG2; face/packshot use bounded fast Agent reserve12/actual settlement. Existing crop/edit/reframe/upscale/video preserved. Original retention, workspace checks, refund CAS and private categories reused; no schema/cloud/paid generation. See CURRENT_STATE.md for current validation and remaining live-test boundary.

Final checkpoint: 483 passed/109 skipped; local PostgreSQL settlement 1 passed (rollback); final lint/typecheck/build passed. Real component browser checks: stage/rail center delta0, hover anchors unchanged, 390px internal single-row scroll/no document overflow, pointer labels collapse and MorphSelect close restores borderless focus. Temporary review route and owned tabs removed. No live paid generation or cloud deployment.

2026-11-27 reusable Library + real FASHN smoke completed: see ADR0109 and docs/qa/fashn-2026-11-27/README.md. Five media sections, saved faces/clothes/scenes/model picker throughout Studio/photo try-on/scene-change; no new table. Ten successful real generations used19credits, private originals unchanged, test-account net38points. Real provider ImageLoadError spent−4/refund+4, API0. Local bucket rejected JSON manifests: fixed via 20261127134000 migration (local only), public=false/anonymous denied. Auth CAPTCHA left intact; signed-in browser E2E remains unverified, Actions test uses fixed context. Full check486passed/111skipped, build32routes. Synthetic test Auth/workspace/simulated payment/13storage objects cleaned; outputs retained as QA artifacts. No cloud/commit/push/deploy.

2026-11-30 接手（Claude）：另一代理的創作室／媒體庫工作停在 11-27、未提交，已讀其 CURRENT_STATE 與 ADR 0104–0109。本輪：`ordrobe.com` 接上 Preview 分支並公開（Vercel 網域＋保護例外、Cloudflare A/CNAME，Turnstile 與 Supabase 原已設定），外部實測 200、`www` 308、登入頁與 Turnstile 正常；語言改為依瀏覽器、無法判斷用英文；首頁移除大圖上的字。lint 與全部單元測試（486 passed）通過；未提交、未部署。詳見 CURRENT_STATE.md。

2026-11-30 創作室／媒體庫本機驗收：選圖器全部帶入正確（建立模特兒臉部參考／背景、照片試穿商品／臉／背景、換臉主照片＋網址參考、媒體庫「用於創作」連結）；未付費生成。為驗收，本機「Wardrobe owner」工作區暫掛模擬 Pro 訂閱 sub_localpro1 與兩張合成參考圖，整個產品不再需要測試時才移除（步驟見 CURRENT_STATE.md 注意事項）。
（雲端 migration 兩支已套用並讀回；npm run check 通過後提交推送。）

2026-12-07 線上驗收（ordrobe.com，使用者自己登入的帳號）：唯讀部分：五區媒體庫、收藏集、創作室選圖器都正常。寫入部分：上傳合成參考圖 → 「衣服圖」篩選時不出現 → 建立模特兒的臉部參考選圖器帶入並顯示縮圖 → 建立「QA 測試」收藏集並加入 11-27 照片（顯示 1 張） → 刪除收藏集，原照片保留 → 移除參考圖。以上全部通過，測試資料都已清掉，沒有付費生成。注意：參考圖的「移除」按一下就刪，沒有確認步驟。

2026-12-10 VIP 與推薦碼（ADR 0110）：擁有者選樣張 C＋點開 A、名稱定為 VIP，並同意本機資料表。本機已完成：發放／調整／撤銷 VIP、VIP 點數包換點與每月上限、註冊推薦碼與新人點數、會員頁的推薦來源。migration `20261210090000` 只套本機；在全新資料庫重放全部 41 支成功。瀏覽器以四個拋棄式帳號驗收深淺色、800px 與 375px，測試帳號已刪。未驗證：真實通過 Turnstile 的註冊、Google／GitHub 帶推薦碼回來、綠界真實付款。雲端 migration 已由擁有者同意後套用並讀回，再提交推送 `feature/supabase-auth`。推薦分潤未做，前置是付款退款狀態。

2026-12-11 weather pill on narrow stages: place, temperature and rain now fit at 375px; the view switch drops to the second row at a stage width of 480px and below. CSS plus the hover text only; fold timing and the hanger panel unchanged. Checked with live CWA data on a temporary route (removed), signed out; not yet seen on a signed-in /outfits. See docs/UI_TUNING.md.

2026-12-11 CI 修正：zod 升 4.6.7；`ci.yml` 的資料庫測試前新增隨機臨時 `sign_up_hash_secret`。雲端資料庫未動；GitHub CI 已確認四項全過（`e026d9b`）。詳見 CURRENT_STATE.md。

2026-12-11 開發工具漏洞：`npm audit fix` 更新 cross-spawn 7.1.2、typescript-eslint 8.75.0 及其相依，只動 lock 檔的開發用套件；`npm audit` 0 個漏洞，`npm run check` 通過。
