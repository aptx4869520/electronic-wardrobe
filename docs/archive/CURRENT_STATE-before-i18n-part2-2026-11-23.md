# Current State

Updated: 2026-11-23 · `feature/midterm-integration` · Production follows this branch (see the warning; check `get_deployment electronic-wardrobe-01.vercel.app`).

ROADMAP (owner's order of 2026-11-23; ask before each migration):
1. Chinese/English part 2 (in progress): account menu, closet category names (GARMENT_FILTER_LABELS),
   piece record, Compose, Model, Calendar, Packing, Plans, Settings' other rows, server messages.
   Part 1 pushed (src/i18n: cookie `ordrobe-locale`, read in the root layout inside Suspense).
2. Button style: DONE (ADR 0101; A+B tokens in globals.css on 24 button rules + icon bases; D on the
   recommended pass's buy button). Other quiet/outlined buttons can move to var(--raise-light) as met.
3. Direct messages (ADR 0095: Realtime private channel `inbox:<member>` as a doorbell only; content
   always through the server, friendship and blocks checked each time). Needs a messages migration.
4. Dark mode (System / Light / Dark in Settings; keep garment photos on a light tile; recheck charts).
5a. Weather outfit groundwork (local commit, NOT pushed): src/features/weather/outfit-basis.ts (clo per
   piece from the ASHRAE-handbook tables via Wikipedia/Engineering ToolBox, requiredClo heuristic,
   warmth check with a removable layer, colour strategy); migration 20261123110000_outfit_preferences
   applied LOCALLY only (cloud needs owner approval); Settings -> Outfit preferences (sensitivity,
   commute, layering, styles, rotation, notes to the AI). Model comparison: tools/eval (Haiku NT$0.03,
   Sonnet 0.43, Opus 0.86 per pick; 0/60 rule breaks each; looks too alike -> redesign with this basis).
   Next: first-use 3-question card, occasion at pick time, like/dislike feedback, prompt v2 + rerun.
5. Weather outfit, paid: APPROVED as proposed (rule pick free once a day; AI pick 1 point, free once a
   day on Plus/Pro; try-on at its usual price). Cost check in the 2026-11-23 report: every model tier
   stays under the lowest point price (NT$4.4 on Pro); measure real tokens with count_tokens first.
6. Home page: sample docs/proposals/home-sample.html (animation -> intro + sign-in; returning browser ->
   one-tap continue; signed in -> straight to /closet). Waiting for the owner's look at it.

- 2026-11-23 WEATHER ON COMPOSE (pushed): WeatherChip over the look stage, CWA F-C0032-001 via
  `todayWeather` (src/features/weather), sky pictures with depth by the CWA's Wx number. CWA_API_KEY is
  set (local + Vercel, by the owner); parser checked against a real answer for 臺北市; the owner saw
  Taichung on Preview. Closet List shows "Worn N× · last <day>" and cost per wear in the middle (own
  closet only, hidden on phones). Wish form compact (picture square + two columns, 680px).
- 2026-11-23 CURRENCY + WEATHER PLACE (ADR 0100; pushed, cloud migration
  20261123100000_member_preferences applied and read back). Settings -> Preferences:
  currency (usePrice/PriceScope on closet, wishes, add form, dashboard; Plans' approximation) and weather
  place. Verified: npm run check (387), browser (USD shows US$ on list, wishes, dashboard). Weather
  itself is NOT built yet: needs the owner's CWA API key (opendata.cwa.gov.tw) as CWA_API_KEY.
- 2026-11-23 WISH PICTURES + TRY A WISH (pushed 4c1707f; cloud migration 20261123090000_wish_image
  applied and read back). Pictures: shrunk in the
  browser, sharp WebP at workspaces/<ws>/wishes/<id>.webp in garment-images, served by
  /api/wish-image/<id> (session workspace only; other ids 404). "Try it on" on a wish card (picture +
  kind) opens WishTryOn: TryOnView with [wishId, up to 4 owned pieces]; try-on accepts wish_ ids
  (planFor resolves them via the wishes dependency). Verified: npm run check (384), browser upload +
  dialog peek (3 points shown); a real FASHN try-on of a wish was NOT run (paid).
  Closet List is back to the original centred rows, wider (880px), per owner; the table version and
  its helpers were removed. Wish category uses MorphSelect.
- 2026-11-23 PAST TRIPS (pushed 44d5679): lists whose last day is before the browser's today sit under
  "Past trips" (read-only; "Pack this again" copies owned pieces, unticked). Known gap: a list's days
  cannot be edited after creation. Waiting for owner: weather (Open-Meteo free tier is non-commercial
  only; Ordrobe has paid passes, so it needs a paid plan or another source) and currency (NT$/USD).
- 2026-11-22 POLISH after owner's Preview check (pushed 63cdf49 to `feature/supabase-auth`, Preview): site date field
  `src/components/date-picker/` (icon at rest or "22 Nov 2026", own month in a native popover so it sits
  above the piece record's modal <dialog>; follows the field each frame) on piece record, add form and
  packing From/To; feedback shows a turning arc from the press (`.spin`) before the tick/cross; wishes
  are cards (heart badge, category chip, price, shop domain link, Bought it, trash on hover) and the
  form's Close is an x icon. Verified: npm run check (381 + 3 new date-picker tests), browser on the
  local test account (date saved to purchased_on). NOT reproduced: "a line on the piece image" after a
  feedback press (asked owner for a screenshot). Waiting for owner: packing archive / paid ideas, List
  view layout (proposed table columns on desktop).
- 2026-11-22 FREE TIER PART 2 (ADR 0099), pushed to `feature/supabase-auth` (de238a5, Preview) with the
  migration applied to the cloud and read back: ring-and-tick feedback
  (`src/components/action-feedback/`) on in-place buttons; purchase date (garments.purchased_on, form +
  record, spending by month); /packing lists (from Calendar); own wishes on Closet -> Wishlist with
  "Bought it" -> piece bought today. Migration 20261122110000_purchase_date_packing_wishes applied
  LOCALLY only; cloud needs owner approval BEFORE pushing (pages would fail without the tables).
  Verified: npm run check (381), test:db 95, browser on the local test account.
- 2026-11-22 PASSES + FREE TIER (ADR 0099), local commits 44329ab..cb08099 NOT pushed: Standard/Plus/Pro
  passes NT$199/399/799 (year = 10 months) filling plan points to 42/86/180 each month (grant reference
  carries plus:/pro: so moving up mid-month refills); "% used" on Points & passes; sign-up 30; uploads
  free (Replicate cutout, original kept when FASHN is set, packshot = 3-point touch-up). Closet List/
  Grid/Cloud (grid+cloud photo-only), "Worn today" on a piece (outfit_days, no migration), "Not worn
  lately" card, photo dark/blur hint, donut reads the hovered part in its centre. Migration
  20261122100000_pass_tiers applied LOCALLY only; must go to the cloud (owner approval) BEFORE pushing,
  or Plus/Pro checkout fails. Verified: npm run check (376), test:db 90+calendar, browser checks on a
  local test account (textonly@ordrobe.test; its samples' created_at moved to 2026-06 and a fake local
  Plus pass sub_localtest1, local only). Still to build (each needs a migration, ask first): purchase
  date, packing lists, own wishlist.
- 2026-11-22 SAVED PIXEL CHARACTERS (ADR 0098, pushed to `feature/supabase-auth`, Preview only):
  migration 20261122090000 applied to the CLOUD (owner approved) and read back (migration list + schema
  dump: table, columns, FK set null, RLS on, no anon/authenticated grants). "+" sits in the first empty
  place (last with no limit); when all 7 are taken the "+" is the 8th place and pressing it offers one
  more place for 1 point. Guide has a "Pixel character" section. No earlier characters exist anywhere
  (cloud storage has no `characters/`), so the owner will make some on Preview. NOT verified: a signed-in
  run on Preview (owner doing it). Points card under the avatar made smaller.
  Proposals waiting for owner decisions (not built): `docs/proposals/0003-monthly-allowance.md` (option C
  monthly allowance shown as %; ECPay recurring needs eligibility check), `free-features-inventory.md`
  (uploads cost 3 points = main paywall; text-only garments backend-ready, form blocks it),
  `free-photo-cleanup.md` (no clean free in-browser cutout; keep Replicate cutout + tidy layer).
  Speed measured on Preview (guest): Cloud view loads full-size cutouts as textures (demo PNGs ~2 MB each,
  11 MB on /closet); /model re-renders once after a client `?look=` redirect; functions bom1 + Supabase
  ap-south-1 (same region; Taiwan users pay the round trip to Mumbai).
- 2026-11-21 NAME + DOMAIN (ADR 0096): product renamed Ordrobe in everything members see (39 places, on
  `feature/supabase-auth`); owner bought `ordrobe.com` and `ordrobe.app` at Cloudflare. Phase 4 uses
  https://ordrobe.com. Mail done and read back (dig): `support@ordrobe.com` -> Cloudflare Email Routing ->
  owner's Gmail; Resend domain `ordrobe.com` Verified (Tokyo, Forge: `send` CNAME, `resend._domainkey`);
  DMARC `p=none`; Gmail "Send mail as" via smtp.resend.com with its own Sending-only key (test mail OK).
  `ordrobe.app` sends/receives nothing (null MX, `spf -all`, DMARC reject). Resend receiving stays OFF
  (it would take the root MX). `CONTACT_EMAIL=support@ordrobe.com` set in Vercel (all 3 envs, read back).
  Phase 4 OAuth done (cloud /auth/v1/settings: github+google true; authorize redirects checked):
  GitHub OAuth App "Ordrobe"; Google client "Ordrobe (Production)" (own client, NOT the `1810...` one
  the local .env uses, now "Ordrobe (Local)"); consent screen "Ordrobe", Testing, 3 basic scopes.
  Real sign-in (secret check) waits for phase 5 Preview.
  Turnstile: existing widget renamed "Ordrobe", `ordrobe.com` added (3/10 hostnames); cloud CAPTCHA on
  with its secret. Checked: sign-up and email link without a token -> captcha_failed; a forged token ->
  Cloudflare `invalid-input-response` (so the secret itself is accepted). Add the supabase-auth Preview
  alias to the widget in phase 5.
  Phase 4 dashboard done by owner 2026-11-22: SMTP via Resend (own key "Supabase SMTP", sender
  `Ordrobe <support@ordrobe.com>`), password min 8 + letters and digits, Secure password change on,
  Before User Created hook on, Site URL https://ordrobe.com, Redirect URLs `https://ordrobe.com/**` and
  `https://electronic-wardrobe-git-*-aptx4869520-8417s-projects.vercel.app/**` (checked with a bogus
  /verify: both allowed, evil.example and another team's alias fall back to ordrobe.com).
  Vercel PREVIEW only (Production untouched): NEXT_PUBLIC_SUPABASE_URL, NEXT_PUBLIC_SUPABASE_ANON_KEY
  (sb_publishable_, accepted by the cloud), SUPABASE_SERVICE_ROLE_KEY (sb_secret_ "vercel-preview",
  sensitive, unverified), RESEND_API_KEY ("Ordrobe app (Preview)"), EMAIL_FROM. No Development copies.
  Phase 5 on Preview (2026-11-22, details in ADR 0094): Turnstile, password rule, SMTP mail, email
  link, GitHub + Google joined to one account, hook sees the real IP -- all passed. Sign-in page tidied,
  Open Gmail, branded account emails (`supabase/templates/`, pasted in the dashboard too), Settings
  shows linked methods + masked email; fixed linked accounts reading as "other" (lost VIP list).
  Later the same day: sign-up with a registered address now says so (ADR 0094, replaces option B);
  already-registered mail branded; service key, Resend app key, EMAIL_FROM checked by that mail; signed-in
  pages under CSP clean (owner). Administrators (ADR 0097): ADMIN_EMAILS (Preview only) -> no daily
  try-on limits + Profile > Members (checked on Preview by owner). Account menu opens beside its button
  inside the header; centre links (721-1090px) and Grid/Cloud fade while it is open.
  Still to check: a purchase with the consent tick. Phase 6: ADMIN_EMAILS + SITE_URL in Production.
  NOT done: Vercel domain + Production env (phase 6).
- 2026-11-21 SIGN-IN MOVE TO SUPABASE AUTH (ADR 0094, proposal 0002; chat ADR 0095 comes after).
  Branch `feature/supabase-auth` (from `feature/all-fashn-try-on`, NOT pushed): phases 0-3 done and
  checked locally in the browser (all four sign-in methods, linking, reset, sign-out, CSP report-only).
  Added `/privacy` and `/terms` (+ `/privacy/zh`, `/terms/zh`, Chinese prevails; linked under the login form; contact address from env
  `CONTACT_EMAIL`, set in Vercel). Google's consent screen can be published only once `/privacy` is
  live on the production domain (phase 6); until then it stays in Testing with the owner as test user.
  Plans review sheet: Pay stays off until the member ticks the terms / no 7-day cancellation box;
  `startCheckout(product, agreed)` refuses without it (`consent-required`), so every order row means
  agreement (no column; add one if a dated record per order is ever needed). Checked on a removed temp page.
  Cloud test data was deleted earlier (owner-approved); Firebase's 5 users kept. Production still runs
  Firebase. Local Supabase config matches production intent (email+phone confirmation, Turnstile test
  secret in root `.env`, hook + local Vault key). Cloud: migration 20261121090000 applied and read back,
  Vault key made (2026-11-21); the hook is not yet switched on in the dashboard. NOT done: rest of
  phase 4 (owner: Cloudflare Turnstile, prod OAuth apps, Supabase dashboard, Vercel env), phase 5 Preview checks
  (Resend "already registered" mail, DB role reading `auth.users`, real client IP in the hook, forged
  Turnstile token refused, signed-in CSP). Spike branch `spike/supabase-auth` is reference only.
- 2026-11-21 FRIEND NOTIFICATIONS (ADR 0093, on `feature/all-fashn-try-on`): requests and suggested
  looks show the sender's name and pixel-character face (`FriendFace`: character head, else picture,
  else initial) in the friends page's waiting rows, the header menu's waiting pills, and a pop-up under
  the header (`InboxPopup`; new items found by reading the inbox every 60s while visible, announced IDs
  kept in localStorage `wardrobe:inbox-seen`). No migration. Character card: empty stage now shows only
  its floor shadow; 40px above and below. Verified: unit + friend DB tests, temp page at 375/1280px.
  NOT verified: signed-in run with real friends on Preview.
- 2026-11-20 PIXEL CHARACTER (ADR 0092, pushed to `feature/all-fashn-try-on`, cloud migration applied
  and read back): profile overview card makes a pixel sprite from one photo with google/nano-banana
  (photo not kept; consent tick first; photo cut to the person first). Two looks the member picks:
  "Chibi" (trial B) and "My pose" (run 11 "R": its own "copy the pose exactly" sentence, about 2.5 heads; checked
  in runs 11-12, pose kept 13 of 15). Cleaned to a 112px-tall 32-colour PNG
  (`character-pixels.ts`), kept at `characters/<user>.png`, served by `/api/character/<user>`. First run
  free (`character_free_used_at`), then 1 point; failures give it back. Live runs 5-8 checked the looks on
  7 photos (ADR 0092). NOT verified: a signed-in run on Preview. To tune the looks, edit
  `CHARACTER_PROMPTS` in `src/features/profile/character-style.ts` (no migration needed).
- 2026-11-19 SIZE FIELD (ADR 0091): `garments.size` from the tag (XS–XL, 1–4, F / OS, EU 34–46 for
  shoes, or written in); bags keep none; Price moved last on the add form. Migration 20261119110000
  applied local AND cloud (owner approved; read back in migration list). Verified: unit + local DB tests
  (66), `npm run check`, the form's lists via a removed temp page. NOT verified: signed-in save.
- 2026-11-19 DRESS/SKIRT/SHOE KINDS (ADR 0089): dress sleeves, skirt lengths (old `skirt` rows →
  `midi-skirt`), 16 shoe kinds, "Footwear" shown as "Shoes", bomber jacket drawing, more room above the
  drawing. Migration 20261119100000 applied local AND cloud (owner approved; read back in migration list).
- 2026-11-19 COAT DEFAULT: outerwear with no kind is named "Coat" (`noKindLabel`) and is the form's default;
  no new stored value or migration. The measuring drawing is pinned to the top at one size for every kind.
- 2026-11-19 SLEEVELESS NAMES: stored value stays `sleeveless`; shown as "Tank top" under tops and "Vest"
  under outerwear (`subcategoryLabel`). Label only, no migration.
- 2026-11-19 TOP/OUTERWEAR KINDS (ADR 0088): tops long-/short-sleeve, outerwear blazer/jacket, with
  drawings. Migration 20261119090000 applied local AND cloud ieadpsrroowrjdlgnszz (owner approved,
  `supabase db push --linked`, read back in `migration list`). Verified: unit + local DB tests (64 passed),
  drawings on removed temp route. NOT verified: signed in.
- 2026-11-19 SHORTS SIZES (ADR 0087): shorts keep the trousers' sizes via `sizeKindOf` (still laid on by
  the image models); skirt drawing back to a plain A-line. Outerwear kinds discussed, not changed.
- 2026-11-19 DRESS SIZES + DRAWINGS (ADR 0086, branch `feature/all-fashn-try-on`): dresses keep shoulder,
  chest, length via `sizeKindOf` (`layeringKindOf` still null, so the image models still lay dresses on).
  Measuring drawings now also detail trousers, skirt, tank top, waistcoat, dress; hip-length shirt, tailored
  coat cuff. Verified: unit tests, drawings on removed temp routes. NOT verified: signed-in form/detail.
- 2026-11-19 RECEIPT EMAIL + DIAGRAMS (ADR 0085; diagrams/form in d05861d, Next 16.4.6 in 5b719df): after a
  payment is recorded, one receipt email via Resend (after(), idempotency key per order); address read
  from the member's Firebase account. INACTIVE until the owner verifies a domain in Resend and sets
  RESEND_API_KEY (sensitive) + EMAIL_FROM in Vercel (and SITE_URL for the link). Add sizes now draws
  trousers and skirts; the new-piece form no longer overlaps and is regrouped. Verified: unit + DB tests,
  receipt HTML at 375px, form at 1280/375px via removed temp routes. NOT verified: a real Resend send.
- 2026-11-19 PREPAID PLANS (ADR 0084, uncommitted, branch `feature/all-fashn-try-on`): monthly/yearly plans
  are one ECPay payment each (no 定期定額, which needs 特約賣家); buying again adds the period after the
  current end. Plan points per month paid for (`monthsLeft`), not per calendar month. ADR 0082 renewing
  rows (status active) still renew/cancel. ECPay page in English (Language=ENG). /plans: review sheet
  before ECPay, reminder in a plan's last 7 days; guide answers "Does a plan renew by itself?". Also
  uncommitted: Plans Questions moved to the guide, Points history card. No migration. Verified: unit
  tests, `npm run test:db` (63 passed), ECPay stage accepted an ENG order (English page), sheet at 1280 and
  375px via a removed temp route, lint/typecheck/build. NOT verified: signed-in purchase end to end; no
  email reminder (the site sends no email).
- 2026-11-18 SKIRTS + MEASURE DIAGRAM (ADR 0083, uncommitted): skirts are laid on the mannequin for the free
  preview (layering/skirt.ts; waist + 総丈 required, hem optional; band at the body's narrowest row). Add sizes
  for tops/outerwear/sleeveless shows a line drawing whose arrow lights for the size being typed. Verified:
  skirt unit tests (waist, length, hip cover, flare), a render of three shapes, diagram via a removed temp
  route. NOT verified: a real hung skirt photo; the form signed in. Trousers/skirt diagrams not drawn yet.
- 2026-11-17 PHOTOS TABS + LOCAL PRICES (uncommitted): /photos has two tabs, Photos (photo try-ons) and Mannequin
  looks (?view=looks, finished mannequin pictures; delete retires a front with its back). A finished photo
  try-on jumps to /photos?new=<id> and opens large (mannequin try-ons stay on Model, owner's choice). Photos
  refreshes after a try-on finishes or a photo is deleted (revalidatePath). /plans shows prices in the
  visitor's currency from x-vercel-ip-country (fixed rates in local-prices.ts, 2026-11-17; charged in NT$,
  said beside each price), costs moved into a folded Questions list. Verified: unit + DB tests (85),
  layouts via removed temp routes. NOT verified signed-in, or a foreign country on a deployment.
- 2026-11-17 POINTS + ECPAY (ADR 0082, branch `feature/all-fashn-try-on`, NOT deployed): ledger `credit_entries`
  (pools plan/paid), `payments`, `subscriptions` (migration 20261117090000, applied local AND cloud ieadpsrroowrjdlgnszz on 2026-11-17 with the
  owner's approval; the old Production code ignores the new tables). Vercel Preview has ECPay's published TEST
  merchant (ECPAY_* preview only, ECPAY_MODE=stage); Production has no ECPAY_* yet (owner adds their own). Try-on, photo try-on and uploads spend points
  (refund on failure); /plans (account menu) buys packs and monthly/yearly plans via ECPay AIO, /plans/result.
  Verified: ECPay CheckMacValue example; ECPay stage accepted our one-time and recurring orders (payment page),
  rejected a wrong key; `npm run test:db` 84 passed; forged notifications get 400; /plans at 1440 and 375px
  (signed-in view via a removed temp route). NOT verified: a signed-in payment end to end (needs the owner to
  sign in), e-invoices (not built). Touch up costs 2 (packshot redo) or 1 (repair), refunded only if unfinished. Local .env.local has ECPay's PUBLIC test merchant;
  the owner's own merchant values go only into Vercel env (with ECPAY_MODE=production, SITE_URL).
  Vercel TRY_ON_UNLIMITED_EMAILS (sensitive, production + preview) overwritten 2026-11-17 with the owner's
  address only (owner chose; the old list could not be read); takes effect on the next deploy.
  Local DB note: 20261114090000/20261114100000 were applied but unrecorded; repaired locally with
  `supabase migration repair --local --status applied`.
- 2026-11-17 ALL TRY-ON ON FASHN (ADR 0081, local, not committed): every garment, dress, shoes, bag and worn
  accessory by Try-On Max (balanced 1k, seed 42), the back by Edit turning the finished front, the cutout by
  Background Remove. Keys `fashn1|` / `back5|` (older pictures not reused). Laying on by code is only the free
  preview; IDM-VTON, flux-canny-dev, Gemini openings and Replicate are gone from try-on; no FASHN key = no
  try-on. Uploads and Touch up unchanged (phase two). Verified: unit tests, `npm run test:db` on local Supabase
  (79 passed, twice). `test:db` now runs files one at a time: the site-limit test reads a site-wide count the
  layered test changes, so in parallel it failed 1 in 3. Fixed a stale upload test (`packshotSetAside`, from 96f3a81).
  Branch `feature/all-fashn-try-on` (pushed, NOT merged, Production untouched). Cutout stays on FASHN.
  NOT verified: a real look through the site. ADR 0080 (points, ECPay) proposed, no schema yet. Never store payment credentials in files.
- 2026-11-16 OUTERWEAR BY FASHN (ADR 0079): with FASHN's key a jacket or coat is put on by Try-On Max as
  an upper-body step (was nano-banana-2-lite, worn open, which hung it like a cape); such looks keyed
  `classic3|`. Two paid comparisons (bare mannequin, over a shirt) in the ADR. Verified: plan unit tests,
  `npm run check`. NOT verified: a member's real look through the site (owner's Yohji1: "Try on again").
- 2026-11-16 360° (257bba3, on Production): a piece's 3D switch reads "360°", as Compose's.

- WARNING (found 2026-11-16): Vercel's Production Branch is now `feature/midterm-integration`. EVERY push
  to it deploys Production (target production, aliases electronic-wardrobe-01 / -beta). There is no
  separate Preview for this branch any more: ask before pushing. 86861e2 (closet rail) and 3b1391c went
  to Production this way; the owner approved 3b1391c after the fact. Smoke check: /closet loads, /closet/new
  redirects to login.
- 2026-11-16 BRANDS + PACKSHOT DETAILS (ADR 0075 addendum, on Production): the Brand list also offers the
  member's own brands (from their pieces; Add a piece reads them with `brands()`, a piece's details from
  the loaded closet). The packshot prompt (upload and Touch up) names the piece's colour and material
  as ones to keep. Verified: unit tests (`ownBrands`, `packshotPrompt`, packshot upload), `npm run check`.
  NOT verified: the new DB test (local Supabase was not running), the lists signed-in, a real FASHN run.

- 2026-11-16 CLOSET RAIL (a14fe57, on Production): on a phone the closed filter rail's 18px strip showed each
  category's count cut in half down the left edge; the list now fades in only as the rail opens. ESLint skips
  `.ua/` (an analysis tool's ignored files had broken `npm run check`). Verified: 375px and 800px locally, check passed.

- 2026-11-14 FRIEND PICTURE (ADR 0078): migration 20261114100000 adds `outfits.friend_try_on_id`
  (applied local + cloud 2026-11-14). Model shows under each look what friends see, "Show friends this
  picture" (confirm) / "Stop sharing"; `keptTryOnPictures` prefers the pinned picture, else default body.
  Deleting a piece or changing a look's pieces clears the pin. NOT verified signed-in.
- 2026-11-14 BODY + SIZES (ADR 0077): migration 20261114090000 adds `workspaces.body`
  (applied local + cloud 2026-11-14). Model reads it on the server, Apply
  saves it (`saveMemberBody`), the address no longer carries `body=`, friends see the default mannequin.
  New-piece form: closed "Add sizes" for tops/outerwear/vests/trousers, saved by `createGarment`.
  Verified: repository unit tests, local migration. NOT verified: signed-in Apply → reload on Production.
- 2026-11-13 SHAPE NOTE (ADR 0075): optional "Add a shape note" on the new-piece form (added to Packshot's
  prompt); Touch up on a side with `original-source` redraws the packshot (FASHN packshot + background-remove,
  random seed) with an optional note and warns when its outline differs. Paid test on the owner's coat: 0.525
  without a note (panel lost), 0.726 with one (panel kept, darker). Verified: unit tests, layout via a removed
  temp route at 800px. NOT verified: a real Touch up redo / upload with a note on Production.
- 2026-11-13 PHOTO VERSIONS (ADR 0074, local, not deployed): uploads with Packshot also make the photo's own
  cutout; outline IoU < 0.65 (silhouette.ts) uses the photo cutout instead, and the other version is kept as
  `alternate-*.webp`. "Use photo cutout" / "Use packshot" under Touch up switches (old packshots cut from
  `original-source` on request). Verified: unit tests (silhouette + upload/switch fakes), button layout at
  800px and 375px via a removed temp route. NOT verified: a real upload/switch with Replicate + FASHN, and the
  owner's asymmetric coat (front should get "Use photo cutout"). Logs: "Packshot outline check".
- 2026-11-13 CLOUD deployed (bdb45e0 + 89b586e, dpl_5AwxmL4rgEY3YuR92s6v4SGwUYfh READY).
- 2026-11-13 PRODUCTION: 7e7904c (the 11-02–11-11 working tree, committed; npm run check 261 tests + build passed)
  deployed as dpl_7dmDBLeAsVbXWqbVi6pn3t1DFhmT, READY, aliases electronic-wardrobe-01 / -beta.vercel.app;
  /, /closet, /model, /login return 200. Signed-in flows and paid FASHN runs on Production not yet tried.
  Before this, Production ran `feature/closet-grid` (10-11 base + health check), auto-deployed 11-11 because
  GitHub's default branch is closet-grid. Next: owner sets Vercel Production Branch to
  `feature/midterm-integration`, or the next push to closet-grid reverts Production. closet-grid's
  `src/lib/server/database/config.ts` pooler-error commits are not in midterm.

- 2026-11-13 PHOTOS (ADR 0070, local, not yet deployed): top-nav /photos lists finished photo try-ons
  (download / delete / Try on). Try on opens /model?photo=<id>; My photo also has "Saved photos". Jobs from a
  saved photo use `photo3-saved|` keys and Try-On Max only. Delete retires the row (still counts) and removes
  the file. No migration. Verified: unit tests, local SQL, visitor redirect, layout via a temporary preview
  route (desktop + 375px). NOT verified signed-in: real list/delete/Try on with Production data.
- 2026-11-13 CLOUD (ADR 0073, local): Closet circle replaced by a WebGL cloud (garment-cloud-view/-scene,
  cloud-layout). Checked locally on the demo closet at 800px and 375px: pieces load, depth fade, wheel zoom,
  click opens the detail. The browser pane was hidden, so animation and drag were seen one frame at a
  time; real keyboard Tab focus and phone pinch are not verified.
- 2026-11-13 PIECES (ADR 0072, deployed 4b6a7be): migration 20261113090000 adds try_on_looks.garment_ids;
  applied to local and cloud (ieadpsrroowrjdlgnszz) before the deploy. Photo guide examples: d632d18.
  Fixed 2026-11-13: try-on-layered.integration.test.ts read the 160 cm head at a fixed y=180 (old mannequin);
  on v15 that pixel is backdrop. It now finds the crown (175 cm ≈ y193, 160 cm ≈ y258) and expects 225–320.
- 2026-11-13 Photos page: no Try on button; click opens the photo full size (16cb990, deployed).
- 2026-11-13 TAB BAR (ADR 0071): phones (≤720px) navigate by a fixed bottom tab bar; checked at 375px on
  /, /closet, /outfits, /model (scrolled to the end), /calendar and /photos→login; 800px unchanged.
  New fixed bottom controls must add `var(--tab-bar-height)`.
- 2026-11-13 DEPLOYED: manifest fix 7fc6f56, failure logging 0de7c3c, time-based photo progress ea0b179;
  owner confirmed a successful Production photo try-on. Production Branch is now midterm (push = deploy).
- 2026-11-13 FIX (deployed 7fc6f56): My photo try-on failed within a second on Production because the
  garment-images bucket accepts JPEG/PNG/WebP only and the job wrote `manifest.json` (415 invalid_mime_type,
  reproduced on local Supabase). The step plan now rides on the look key (`photo2-white-studio|<hash>|po`,
  p plain / o outer layer); person.jpg is written last and polls wait for it. Legacy manifest jobs still read.
  FASHN itself verified: product-to-model + tryon-max with the site's exact inputs both completed (~7 credits).

## 目標
Supabase 外部唯讀健康檢查已啟用每 6 小時排程；手動查詢成功，待確認首筆自動執行。
MODEL 保留人台與原有尺寸操作，新增 My photo 個人照片試穿；雙區匯入參考使用者提供畫面。

## 目前狀態
- Latest-version PREVIEW deployed READY: https://electronic-wardrobe-733c70vr5-aptx4869520-8417s-projects.vercel.app (dpl_3HqKe8Vv9vsLdPokTtSKbJhGNdHH), existing electronic-wardrobe project prj_rCplfSeIXPVPyiVJqTelsmcds6xA, CLI inspect independently confirmed target preview/Ready. Based on current dirty working tree at fa9f45f plus all accepted app changes; no Git push/commit of app work. Full npm run check passed: lint/types, 261 tests/82 gated skipped, 18-route build. Safe snapshot `/private/tmp/electronic-wardrobe-deploy-20261111` has 565 source files with SHA256 manifest alongside; excludes local env/MCP/Git/build caches. Initial missing tools/ops typecheck dependency fixed in snapshot, 5 native tests passed. User completed official CLI authorization. Existing Preview env names confirmed; no credentials changed. Vercel authentication protection retained; signed-in app data/paid FASHN runtime not verified after deployment. Production unchanged.
- Local wardrobe-unavailable issue diagnosed: app log showed ECONNREFUSED 127.0.0.1:54322; Colima was stopped. Started existing Colima instance; original Supabase DB/Storage/gateway containers auto-restored healthy. Docker psql read-only SELECT 1 passed. No credentials/config/schema/app-code change or data reset. Owner must refresh their authenticated page; authenticated UI recovery remains unverified because available browser profile has no signed-in tab. On future local startup start Colima before Next.js.
- Health check LIVE SUCCESS: owner created the dedicated account and updated Secrets for original wardrobe project ieadpsrroowrjdlgnszz. GitHub manual run https://github.com/aptx4869520/electronic-wardrobe/actions/runs/43008292997 passed 5 native tests and real TLS-verified read-only SELECT 1 at 2026-11-11 11:00:25 UTC (19:00:25 Asia/Taipei). Owner explicitly approved automatic activation; SUPABASE_HEALTH_ENABLED=true read back at 2026-11-11 11:03:40 UTC, workflow state active and target ieadpsrroowrjdlgnszz verified. First actual scheduled run still pending; cron next nominal Taiwan time 2026-11-11 20:23 (may delay). No secret contents read or logged.
- Photo guide imagery updated at owner request: flat-lay uses the supplied dress-on-wood photograph as a single larger example; final front/back pair uses a dark coat instead of the white shirt. Hover/focus/touch behavior retained. Actual 390px browser confirmed the wood-floor photo and dark-coat front/back pair load; larger flat-lay card stays within the viewport. Temporary route removed; focused lint/type checks passed.
- New garment uploads now default to FASHN Packshot + transparent background removal when FASHN is configured, per owner approval (ADR 0068). Existing images and optional Nano Touch up are unchanged. Server-recovered side is preserved; source masks/hook trimming skipped for reframed output. Private original-source sidecars follow replacement/deletion cleanup. Legacy remover remains only when no FASHN key is configured.
- New-piece photo guide adds six hidden image examples, hover/focus/tap reveal and Escape/outside/blur/scroll dismissal. Existing local images reused; no paid generation.
- Removed the photo footer sentence about FASHN/Closet at owner request, plus its unused CSS. Dedicated Paste buttons and their clipboard-read helper removed at owner request; keyboard paste on both focusable import areas remains intact.
- Member MODEL adds Mannequin try-on / Your photo try-on switch, with descriptions distinguishing adjustable 3D display from personal-photo generation. Original mannequin geometry, dimensions, front/back and generation remain intact; photo inputs survive switching modes during the current visit.
- Product: upload/paste/drop a product image, select an owned saved look, or search/pick up to eight wardrobe pieces. Person: upload/paste/drop, preview/remove locally. Uploads do not create Closet records. No persistent person-photo gallery.
- Only explicit Try it on submits files. Existing preparation strips metadata, caps edges and adds a white JPEG background; server independently verifies raster bytes, dimensions/limits, session/workspace and owned garment media.
- Owner-approved face-first pipeline: Product to Model creates the first full-length 3:4 portrait from face_reference + fixed white seamless studio reference; later garments use Try-On Max preserving that portrait/background. New photo2-white-studio keys hash portrait prompt/background; legacy photo1 jobs retain their original pipeline. Shared quotas/ownership/cleanup/concurrency remain intact. See ADR 0067 for authorization and provider cost.
- Private job inputs/manifest support polling. Provider starts are reserved and compare both prediction and step, preventing duplicate/stale starts. Observed completion/failure attempts source/step cleanup. Results use owner-only signed reads and download; no public sharing/profile/calendar integration.
- No schema, dependency, credentials, cloud configuration, deployment, commit or push changes. Earlier mannequin/UI state and its validation are preserved in [the previous checkpoint](docs/archive/CURRENT_STATE-before-personal-photo-2026-11-03.md).

## 已知問題
- Packshot API price is not independently listed in the reviewed API price table; additional background removal is 1 credit/output, as accepted by owner. Generative product fidelity and actual paid processing remain unverified. New-piece route requests 120s hosting budget; production support not verified. Original sidecar has no restore UI.
- Face-only input cannot reconstruct actual body proportions; generated identity, white-studio consistency and clothing fidelity require live review.
- No real paid FASHN generation or authenticated cloud/DB end-to-end test performed. Generated appearance, result/download browser flow and actual multi-piece quality remain unverified against the live provider. Mock tests do not establish these results.
- Abandoned processing jobs clean temporary objects only on a later timeout poll; no scheduled cleanup installed. Object deletion is best effort. Page reload loses local selections; an in-progress job may be recovered by resubmitting the same inputs, subject to current allowance UI.
- Browser import handlers were checked with non-person test images. The native file chooser tool denied local paths, so file-input events used same-origin fixture Files instead. Clipboard/drop handlers were exercised synthetically; OS clipboard permission/native drag affordance remains unverified.
- Existing body templates are visual approximations, not personal scans or cloth-fit simulation; large changes far from presets can still distort. Physical-device performance and existing THREE.Clock warning are unchanged.

## 試過但放棄的做法與原因
- 2026-11-19 Telling Try-On Max a skirt's length / shoe's kind in the prompt (was ADR 0090, commit dropped,
  never pushed). Paid A/B (7 runs, seed 42, default mannequin): the told skirt length overrode the photo
  (a deliberately wrong "mini" drew a mini; "midi" also zoomed the framing); slingbacks only slightly
  clearer; knee-boots came out shorter than the photo. Not worth the risk or the look-key change.
- Reusing mannequin generation would place/cut out a supplied person incorrectly. Personal-photo jobs therefore reuse storage/quota infrastructure with a separate pipeline. No fake person gallery or automatic generation on import.

## 關鍵檔案
- `src/features/model-studio/components/look-showcase.tsx`: mode integration; `personal-photo-studio.tsx` / `.module.css`: imports, wardrobe picker, preview, polling and download.
- `src/features/try-on/actions/photo-try-on.ts` / `.test.ts`: authenticated action boundary and request validation.
- `src/features/try-on/services/photo-try-on-service.ts` / `.test.ts` and `white-studio-reference.ts`: content cache, ownership, quota, step reservations, FASHN progression and cleanup.
- `src/features/try-on/server/photo-try-on-service-for.ts`: verified workspace wiring with existing private store and FASHN adapter.
- `next.config.ts`: 6 MB server-action ceiling; prepared photo limit is 2 MB each. `prepare-photo.ts`: optional white background without changing existing callers.
- [ADR 0066](docs/adr/0066-personal-photo-try-on-mode.md), ARCHITECTURE.md and docs/UI_TUNING.md: scope/lifecycle and layout controls. Original/v1/v2 compatibility remains ADR 0065.

## 注意事項
Preserve unrelated dirty mannequin/UI work and legacy asset identities. Sources and results must remain private; do not add raw photos to URLs or public look caches. Paid inference was not run by this checkpoint. Temporary QA route removed before production build. New SQL step comparison is optional, so existing mannequin callers retain their behavior.

## 下一步
- Owner opens the new Preview URL and signs in → verify personal Closet/Compose/MODEL → if unavailable check Preview cloud DB/Storage configuration, not local Colima or health-only GitHub Secrets. No paid generation was run.
- Check the next actual Database health run with event=schedule → expect success against original wardrobe project → if absent inspect GitHub schedule status. Activation and manual real-query success are verified; first scheduled execution is pending.
- Owner opens MODEL → Your photo try-on, chooses a clear front-facing face portrait and one product → local previews should appear before submission → if unavailable, check verified session/FASHN/storage configuration without printing credentials.
- With owner-authorized paid usage, generate one piece → inspect person identity/framing and download → if it fails, first distinguish action/session failure from FASHN processing/storage failure; then test multiple owned pieces.
- Before a broader launch, decide a scheduled cleanup/retention policy → abandoned job objects should expire predictably → inspect private storage lifecycle rather than assuming client polling always completes.

## 驗證方式
- Health check: 3 offline tests passed for read-only SQL/TLS/target binding/credential placement/CA cleanup/failure results; lint and typecheck passed. Full test suite: 261 passed / 82 gated tests skipped. Actual CLI without Secrets correctly exits 1 with missing-health-configuration and no connection. Real psql/TLS/SELECT 1 success verified by run 43008292997; automatic schedule enabled with owner approval; first scheduled execution still pending.
- Packshot: 5 focused fake HTTP/storage tests passed (request schema, side, transparency, failure/timeout/no repeated starts, mask skip and source cleanup). Desktop 1440px hover and 390px tap/Escape/Tab focus checked: panel within viewport, no console errors after using the actual Suspense boundary; temporary route removed. Final npm run check passed: lint/types, 258 tests passed / 82 gated tests skipped, 18-route production build. No paid API/DB/cloud run.
- Face-first/white studio: 15 focused action/service tests passed using fake providers, including actual first-step reference fields, bounded bright backdrop, later-step model_image chaining and legacy job resumption. Full check passed: lint/types, 253 tests passed / 82 gated tests skipped, 18-route production build; desktop 1440px and mobile 390px UI checked without console errors. Temporary UI route removed; no paid generation.
- 2026-11-04 menu fix: MorphSelect now defaults to single-line options; separate bounded text span retains swatches/checks. Grid columns use minmax(0,1fr), preventing long-label min-content overflow. Actual 390px browser: normal and extra-long options both 38px high, right edge 338px; long name visibly ellipsizes. Temporary harness removed; lint, typecheck and git diff --check passed.
- Import polish: menu moved to its own row; 26px measured menu-to-actions separation, smaller image fan and wider action/drop-hint spacing. Buttons reuse icon-label reveal (44px at rest, Paste 83px on hover); touch labels retained. Saved-look options opt into single-line 320px viewport-bounded popup with ellipsis/full-name title. Actual desktop 1440×1000 and mobile 390×844 visually checked, no horizontal overflow; long Coat, shirt and trousers option stays 38px high. UI polish final check passed: lint/types, 252 tests and 18-route build; 82 gated tests skipped.
- Browser actual components in temporary member-shaped mock harness: desktop 1440×1000 and mobile 390×844. Upload change handlers, synthetic paste/drop, two local previews, mode persistence, wardrobe search/selection and saved-look keyboard End/Enter checked. Mobile document width 390; image and preview heights both 250 after overflow fix. No console errors observed. Anonymous allowance disables generation.
- Focused backend/action tests: 14 passing, fake provider/store/repository only. Covers metadata/bytes, dimensions, session and file boundaries, scoped wiring, foreign IDs/keys, shared quotas, content caches, ordered outputs, concurrent/stale polls, cleanup and failure retry allowance.
- Final `npm run check` passed after the step-aware regression: lint, typecheck, 252 tests passed / 82 skipped, and 18-route production build. Temporary QA route absent; `git diff --check` passed. No live generation inferred.
