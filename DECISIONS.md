# Decisions

Project decisions are maintained in the append-only [ADR directory](docs/adr/).

- 2026-11-02: [Restore approved mannequin and protect its junctions (ADR 0062)](docs/adr/0062-restore-approved-native-mannequin.md), superseding the rejected v13 surface choices.

- 2026-11-02: [Source proportions and curved sizing (ADR 0063)](docs/adr/0063-source-proportions-and-curved-size-deformation.md), superseding v14 default rebasing, tape planes and hip plateau.

- 2026-11-02: [Additive body-template selection (ADR 0064)](docs/adr/0064-additive-body-template-selection.md): preserve v15 original, select a baked shape and its preset sizes, then refine using existing controls.

- 2026-11-03: [Style-first body sculptures (ADR 0065)](docs/adr/0065-style-first-body-sculptures.md): author four shapes directly from the original, then measure/calibrate; new revision 2 preserves revision-1 saved shapes and the existing workflow.

- 2026-11-03: [Personal-photo MODEL mode (ADR 0066)](docs/adr/0066-personal-photo-try-on-mode.md): explicit own-photo scope, private inputs/results, shared quota/records and separate FASHN pipeline without schema changes.

- 2026-11-04: [Face reference and white studio (ADR 0067)](docs/adr/0067-face-reference-white-studio.md): owner-approved Product to Model first piece, fixed white backdrop, subsequent Try-On Max and legacy photo1 compatibility.

- 2026-11-04: [Default Packshot uploads and hidden photo examples (ADR 0068)](docs/adr/0068-packshot-uploads-and-photo-guidance.md): owner-approved FASHN Packshot + alpha removal for new uploads, private source retention and contextual guidance.

- 2026-11-06: [External read-only database health (ADR 0069)](docs/adr/0069-external-read-only-database-health.md): six-hour GitHub Actions schedule with manual opt-in, dedicated TLS credentials, no writes/public endpoint and no guaranteed pausing exemption.

- 2026-11-13: [Photos page and saved-photo try-ons (ADR 0070)](docs/adr/0070-saved-photos-page.md): finished photo try-ons listed on a top-navigation page with download/delete; any of them can start the next try-on with Try-On Max only (no new face portrait); no schema change.

- 2026-11-13: [Phone bottom tab bar (ADR 0071)](docs/adr/0071-phone-bottom-tab-bar.md): five main pages in a fixed bottom bar at ≤720 px; `--tab-bar-height` offsets content and fixed bottom elements; wide screens unchanged.

- 2026-11-13: [Record photo try-on pieces (ADR 0072)](docs/adr/0072-photo-try-on-garment-ids.md): nullable `try_on_looks.garment_ids` written at claim; Photos names them on hover and in the enlarged view; migration before deploy.

- 2026-11-13: [Closet cloud view (ADR 0073)](docs/adr/0073-closet-cloud-view.md): the circle becomes a WebGL cloud of floating cut-outs with drag, zoom and depth fog; hidden list for keyboards; stored view value unchanged.

- 2026-11-13: [Packshot outline check and two photo versions (ADR 0074)](docs/adr/0074-packshot-outline-check-and-photo-versions.md): new uploads also get the photo's own cutout; a packshot whose outline differs (IoU < 0.65) is set aside; the owner can switch versions per photo.

- 2026-11-13: [Shape notes and packshot touch-up (ADR 0075)](docs/adr/0075-shape-note-and-packshot-touch-up.md): optional shape note at upload; Touch up redraws the packshot from the original with a note, checks its outline, and keeps the photo cutout beside it.

- 2026-11-13: The home page's Kyoto shop film (ADR 0034/0035) is set aside until its scroll animation is finished; the hero now leads straight to the wardrobe section. `LandingFilm` and its video files stay in the project.

- 2026-11-13: [A piece's 3D view tilts and flips (ADR 0076)](docs/adr/0076-piece-3d-tilt-and-flip.md): the record's "360°" card turntable becomes a CSS 3D tilt towards the pointer with a flip to the back; Compose's look turntable and AR are unchanged.

- 2026-11-14: [Body in the account, sizes at upload (ADR 0077)](docs/adr/0077-body-in-account-and-sizes-at-upload.md): `workspaces.body` keeps the applied body, saved on Apply; Model opens on it, the address no longer carries it, friends see the default mannequin; the new-piece form takes the flat sizes.
- 2026-11-14: [Own-body picture shared with friends, pinned (ADR 0078)](docs/adr/0078-share-own-body-picture-with-friends.md): per look, `outfits.friend_try_on_id` pins the picture shown when the member shares; the server finds it from the look and body; amends ADR 0077 decision 4.

- 2026-11-22: [Three prepaid passes, free uploads, wider free tier (ADR 0099)](docs/adr/0099-passes-free-uploads-and-free-tier.md): Standard/Plus/Pro at NT$199/399/799 a month (a year = ten months) with 42/86/180 points filled up each month; sign-up 30; uploads cut out for free, packshot a 3-point touch-up; closet views follow the data.

- 2026-11-23: Pass prices stay NT$199/399/799 a month (ADR 0099), with a first-month offer to come with the tier table (amount and rule in that ADR); the yearly card shows the twelve-month price struck through and the saving as a percentage only. Owner: "選 A 加首月優惠 … 年費可以不要寫省多少而是用％數就好".
- 2026-11-23: Labels stay English in Chinese too (nav, section titles, setting names, short labels); sentences, options, actions, hints and messages are Chinese (amends ADR 0101). Words for i18n part 2 live in per-area dictionaries `src/i18n/messages/parts/{closet,compose,people,account}.ts`, mounted in en.ts / zh-TW.ts.

## 2026-11-23 — Free weather outfit: bottom sheet on Compose, no daily limit

Owner chose layout A of `docs/proposals/weather-pick-sample.html`: a "what to wear today" control
beside the weather pill opens a bottom sheet with the occasion, three looks side by side and "wear
this", which puts the look on the stage. The first time, the sheet asks three questions (cold or
heat, how they get about, layers or one piece) and saves them to the outfit preferences; they can
skip. The rule-based pick (`src/features/weather/outfit-pick.ts`) is free and unlimited, replacing
"free once a day" in the earlier paid-weather plan, because it costs nothing to run; the AI pick
stays priced in points.
- 2026-11-23: The Chinese site is Chinese throughout, labels included: nav, section and setting names, tabs, category, kind, season and style names, body shapes and units (replaces the "labels stay English" entry above). Only the brand Ordrobe and the pass names Standard/Plus/Pro stay as they are. Garment words come from `garment` in en.ts / zh-TW.ts through `garmentWords()` (`src/features/garments/garment-words.ts`); stored keys and the English names in `constants.ts` (input parsing, AI prompts) are unchanged. Owner: "應該都要是中文不是只有內容", "都要中文".
- 2026-11-23: First-month offer: the Standard pass bought by the month costs NT$99 the first time a workspace buys any pass, with its full 42 points; yearly passes and Plus/Pro are not discounted. Worst case (every point used) loses about NT$7 a member. Owner chose it from four options.
- 2026-11-23: [What each tier keeps, and the first-month offer (ADR 0102)](docs/adr/0102-tier-limits-and-first-month-offer.md): pieces 100/300/no limit, packing lists 3/10/no limit, wishes 20/100/no limit (free/Standard/Plus and Pro), a soft limit that never hides what is kept; Standard month NT$99 the first time a workspace buys a pass.
- 2026-11-23: [What Plus and Pro add beyond points (ADR 0103)](docs/adr/0103-pro-and-plus-extras.md): Pro is never held by the site's daily try-on limit; Pro keeps five named bodies (others one); FASHN features priced above their credits (look videos from photo try-ons only, 5/9/18 points; 2k +2 points a step; chosen backgrounds); no included try-ons; the AI weather pick on Claude Haiku 5.5, free 1 a day for Plus and 3 for Pro.
- 2026-11-23: Photo try-ons (ADR 0103): Pro picks a studio background for a new photo (white, warm beige, concrete grey, charcoal, black, window light; drawn in code, no objects); a new photo's first step costs 5 points (8 at 2k) since it is FASHN product-to-model with the face reference (5 credits). Owner: "背景樣稿 都改成選不同風格的乾淨空景", "第一步改收 5 點".
- 2026-11-23: Pro "change the scene" (ADR 0103): a photo re-rendered in a reference photograph's light and mood by Replicate google/nano-banana-pro 2K, 6 points; Pro may add their own outfit photos; Pro-only prices raised (1080p videos 12/24, 2k 10 then 5 a piece). Owner: "可以，跑 6 張比較", "Pro 專屬", "6 點", "照建議全部調".
- 2026-11-23: Photo try-ons (ADR 0103): Pro may give their own setting photo as the background when a photo is made (FASHN background_reference, same price as a studio, not kept afterwards); the Photos page's change of scene stays too. Points history names look videos and changed scenes apart from try-ons.
- 2026-11-24: Friend chat phase 1 (ADR 0095 addendum): conversations + messages tables, sending checked on every send (friends, administrator, block), 20 messages a minute, Realtime used only as a doorbell on `inbox:<auth uid>`; an administrator's conversation may be answered by the member (`admin_id`).
- 2026-11-24: Friend chat phase 2 (ADR 0095 addendum): share looks, pieces and kept photos by reference, read again with the friends' rules each time (owner: "跟著原物變"); desktop chat dock in sample B (round faces + one floating card), phone round button to /messages; new-message pop-up; administrators message any member from Profile → Members.
- 2026-11-24: Dark mode (samples `docs/proposals/dark-mode-samples.html`): warm charcoal palette, follows the system until the member chooses (kept in localStorage, set on <html data-theme> by a head script before first paint), switch in the account menu and beside "Log in" for visitors, circle reveal from the switch via the View Transitions API (sample A). Owner: "A 圓形展開", "暖炭灰", "跟隨系統", "帳號選單裡". Fixed dark panels, hero photo overlays, brand marks, garment swatches and the QR code keep fixed colours.
- 2026-11-24: Settings → Appearance: follow device / light / dark (owner: "設定加一個跟隨系統"); choosing "follow device" removes the stored choice.
- 2026-11-26: Weather "automatic" falls back to the connection's city (Vercel IP location headers) when no place is chosen and the browser gives no location; used for that answer only, never stored. Order: chosen place → browser location → IP location → ask. Owner: "天氣會一直要求選位置沒辦法用自動".
- 2026-11-26: Archive for pieces (Plus and Pro): reasons sold / given / donated / discarded / stored (stored = still owned, counts in stats); sale price and channel only for a sale; archived pieces leave the closet, weather picks and the piece limit but keep photos, record and worn history; old looks with an archived piece stay and mark it; on a downgrade the archive is hidden until an upgrade. List style A (grey cards). Owner: "A 灰階卡片", "封存＋加「收納中」", "不算", "隱藏到再升級", "保留並標示".

- 2026-11-27: [Photo tools and media library (ADR 0104)](docs/adr/0104-photo-tools-and-media-library.md): owner-approved Model upload/Generate, Photos/Video/automatic categories, edit/reframe/crop/upscale as separate outputs; existing workspace authorization and point/refund transactions; upscale reserves 12 and settles actual usage, no schema change.

- 2026-11-27: [Shared media collections (ADR 0105)](docs/adr/0105-shared-media-collections.md): owner approved shared collections with Photos/Video entry points and All/Photos/Videos detail filters; stable-ID many-to-many references, same-workspace FKs, private server-only access, collection deletion preserves media. Supersedes ADR 0104's no-custom-folder limitation only.

- 2026-11-27: [Studio URL navigation (ADR 0106)](docs/adr/0106-studio-url-navigation.md): Studio／創作室 + Photo tools／照片工具; selection derived from URL, preserve query and use null native history state; shared hover ICON navigation, right-anchored categories and portrait 3:4 uploader. Local review uses built production preview to avoid Fast Refresh.

- 2026-11-27: [Daypart weather advice (ADR 0107)](docs/adr/0107-daypart-weather-advice.md): separate second-row hanger popover, dated upcoming early/midday/evening suggestions from existing 12-hour CWA intervals, no invented hourly values or paid AI.

- 2026-11-27: Owner chose weather toolbar A: weather → clothing advice → What to wear, horizontal by default, responsive wrap when needed; 140ms press before 520ms weather opening/closing. Shared hover labels auto-collapse after pointer leaves without an outside click; keyboard focus preserved. Supersedes ADR 0107's separate second row; see its addendum.

2026-11-27: Owner approved front/back below the mannequin, centered within its stage; compact segmented control, no unselected border. Existing side state and Motion selection retained.

- 2026-11-27: [Studio FASHN tools (ADR 0108)](docs/adr/0108-studio-fashn-tools.md): mannequin-centered single-line ICON navigation; create/swap model, face swap, Packshot and alpha PNG removal via existing private media/ledger. Direct fixed prices, bounded Agent reserve/actual settlement; originals immutable.

- 2026-11-27: [Reusable Library assets (ADR 0109)](docs/adr/0109-reusable-library-assets.md): Photos/Videos/Models/Scenes/References, existing private row/key namespaces, shared fresh-URL picker, seven built-in scenes and saved source references. Local JSON-manifest MIME fix; cloud unchanged. Paid smoke evidence in docs/qa/fashn-2026-11-27/.

- 2026-12-10: [VIP and referral codes (ADR 0110)](docs/adr/0110-vip-and-referral-codes.md): administrator-given VIP until a date, packs at cost plus 10%, monthly cap, Pro features; sign-up referral codes with newcomer points. Referrer share not started. Migration must reach a database before the code does.

- 2026-12-10: [Looks that do not stay after a click (ADR 0111)](docs/adr/0111-looks-that-do-not-stay-after-a-click.md): a build-time PostCSS plugin holds back focus looks after a click and hover looks on touch screens, for every stylesheet; write the plain selectors.

- 2026-12-10: Owner chose Studio layout A (picture left, controls right, button in one place) from four drafts in [studio-layouts.html](docs/proposals/studio-layouts.html), with an empty grey frame and a picture icon instead of a figure. Values in docs/UI_TUNING.md. Supersedes the centred single column of ADR 0108.
- 2026-12-10: Clothing advice puts neighbouring parts of the day with the same advice on one row, its range covering them all. The source stays the 12-hour CWA forecast (ADR 0107).
- 2026-12-10: [Clothing advice by the hour, and by how it feels (ADR 0112)](docs/adr/0112-hourly-clothing-advice.md): county hourly forecast F-D0047-089 with the apparent temperature, the 12-hour forecast as the fallback. Supersedes the source named in ADR 0107 and in the line above.
- 2026-12-11: "What to wear", free and AI, also dresses for how it feels, from the rest of today's hourly forecast ([ADR 0112, addendum](docs/adr/0112-hourly-clothing-advice.md)).
- 2026-12-11: The new version is Production: `feature/midterm-integration` fast-forwarded to it and `ordrobe.com` serves Production instead of the Preview branch. Development stays on `feature/supabase-auth` (Preview); a release is a push to `feature/midterm-integration`, asked for first.
- 2026-12-11: The site is light until the member chooses (owner: 「網站改成預設是白色」). Supersedes "follows the system until the member chooses" of 2026-11-24; following the device stays as a choice in Settings → Appearance, now kept as `system` in localStorage.
- 2026-12-11: The new-piece page stays one column, in three spaced sections with the optional details folded, and the photo guide is a drawer that opens by itself once, before the member's first own piece (owner chose A with C's drawer). No switch in Settings: the link is always there and nothing opens again.
- 2026-12-11: Forms mark only what is required: a small faint red * after the name, and no "(optional)" anywhere (owner chose B of [required-mark-samples.html](docs/proposals/required-mark-samples.html)). Supersedes the * inside the box of 2026-12-10 and the owner's earlier wish for "(optional)" after every optional field.
- 2026-12-11: Size names, their one-letter codes, how to measure them and the size errors are words in both languages (`closet.sizes`); `measurements.ts` keeps only the ranges and is given the words.
- 2026-12-11: A title's explanation floats when the title is pointed at, with a small "?" that appears only then (always on touch screens), in one shared component, `InfoTip`, which replaces `SizeTip` and `HintLabel` (owner chose B). Costs, format rules, consequences and states stay visible. Other triggers compared in [info-tip-samples.html](docs/proposals/info-tip-samples.html).
- 2026-12-11: The heading More details is the button that folds its section, with the arrow right after it and what its fields are for, and that they are optional, in its floating explanation, instead of "Show / Hide" at the far right (owner).
- 2026-12-11: Add a shape note and Add sizes fold like More details: the arrow right after the words, no underline; the shape note explains why it is needed (owner).
- 2026-12-11: A piece keeps its collection (`2026-SS`, shown `SS26`) and style number, apart from the season it is worn in: [ADR 0113](docs/adr/0113-collection-and-style-number.md).
- 2026-12-11: A wish is written on one short line with the rest as icons that open in place, always visible instead of behind Add a wish; wishes are cards with the picture on top (owner chose C, shorter, and E's cards in [wish-form-samples.html](docs/proposals/wish-form-samples.html)).
- 2026-12-11: The shared list box closes only when something that contains it scrolls; text scrolling inside a field beside it used to close it.
- 2026-12-11: The piece's record panel is a board with a 5px edge whose content scrolls inside it, so the neck label can be sewn over the edge; it leaves room above for the close button (ADR 0113).
- 2026-12-12: The weather pill starts folded on every visit; the choice is no longer remembered (owner). Supersedes remembering it.
- 2026-12-12: The three actions under a look on Model keep their size and their names float above them (`.named` in `components/reveal-label`); what friends see of the look is said in an icon beside its name instead of a line of text (owner). Other icon buttons keep the label that opens beside them.
- 2026-12-12: Wishes are order tickets on a rail whose stub tears off when bought, and their pictures are cut out with the photo kept ([ADR 0114](docs/adr/0114-wish-tickets-and-cutouts.md)). Supersedes the cards of 2026-12-11; the one-line form stays.
- 2026-12-12: Compose's piece list drops its cards: one row with a magnifier that opens the search and the categories scrolling in one line, pieces standing on the page over a ground shadow, a corner ring to pick, and fades instead of hard cuts (owner chose A of [compose-archive-samples.html](docs/proposals/compose-archive-samples.html)). Calendar's list of looks to plan follows Studio's saved looks: no boxes, a bar beside the one pointed at.
- 2026-12-12: Settings run Profile → Friends and invites (friend code, add by code, referral code) → Privacy → Preferences → Outfit preferences → Sign-in and security (owner). The friend code left Privacy because it lets people find you, the opposite of what Privacy holds; the referral code left Account to sit with it.
- 2026-12-12: A planned or worn day on Calendar keeps its list of pieces (thumbnail and name) and loses its boxes: the state is a dot and its word, and remove, change look and open in Compose are bare icons whose names float (owner chose A of [calendar-planned-samples.html](docs/proposals/calendar-planned-samples.html)). This also restores the piece rows that 8c124e2 deleted by mistake.
