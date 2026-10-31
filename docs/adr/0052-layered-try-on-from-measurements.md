# ADR 0052: Tops and trousers are laid on the mannequin by code from their sizes, then shaded

Date: 2026-10-30

## Status

Accepted by the owner: option A and one jsonb column on 2026-10-29 ("A 和 jsonb，先做第 0 階段"),
two required sizes on 2026-10-30 ("好 改成兩個必填尺寸"), this record and the phases on 2026-10-30
("先寫 ADR 逐步完成"). Extends ADR 0026 (try-on on request); the steps it describes stay as the
fallback.

## Context

ADR 0026 dresses the mannequin with image models. They decide lengths and widths themselves: one
mask width for every member's trousers (ADR 0026's consequences), a coat's hem wherever the model
puts it, and runs that differ (ADR 0041). Members asked for a picture that shows how *their* piece
fits, and the shops they buy second-hand from list each piece's flat sizes.

An experiment in `electronic-wardrobe-assets/scripts/real_experiment.py` (2026-10-28 to 10-30) lays
the hung photo itself on the mannequin. Code warps the cut-out with a triangle mesh to the size
the measurements give. The colour comes from the photo, and the pieces are stacked trousers, then
top, then outerwear. Only then does an image model add shading, guided by the composite's edges.
Results on 13 of the owner's pieces in 10 looks:

- The shaded picture kept the composite's outline: an edge-alignment score of 86–97%.
- One size alone did not set length (phase 0, 10 pieces). Read from the shoulder width, tops' length
  was off by −8 to +18%; read from the waist, trousers' was off by up to −14%. A hung photo's height
  to width ran 0.87–1.16 of the real piece's, because the hanger stretches it and the camera tilts.
- With a width for across and a length for down, each piece's size is as given. Sleeves read from
  the photo, which were not given, came within −6 to +7% (before, −9 to +17%).
- Still read poorly from the photo: hem width (−22 to −57%, the legs overlap on the wall) and the
  thigh. These are the optional sizes.

## Decisions

1. **Which looks.** A look is laid on by code when every clothing piece is one of these:
   - a top or outerwear with sleeves, or a vest;
   - trousers.

   Each piece also needs its required sizes. Shoes, bags and accessories are added afterwards by
   ADR 0026's image-model steps. Any other look uses ADR 0026's steps unchanged. That covers
   dresses, skirts, shorts, and pieces without sizes.
2. **Sizes.** Sizes are stored in one nullable `garments.measurements` jsonb column, in cm, as the
   shop lists them flat.

   | Kind | Required | Optional |
   |---|---|---|
   | Top, outerwear, vest | `shoulder` (肩幅) + `length` (着丈, from the back neck) | `sleeve`, `chest` |
   | Trousers | `waist` (flat ウエスト, as listed) + `total` (総丈) or `rise` + `inseam` (股上 + 股下) | `rise`, `hem` (裾幅), `thigh` |

   The app validates the keys and ranges; the database only stores the object. A new size later is a
   code change, not a migration.
3. **Placement.** The placement runs on the server in TypeScript, under
   `src/features/try-on/layering/`. It is a port of `real_experiment.py`'s `place_top`,
   `place_trousers` and `layers_for`. It reads the piece's cut-out and needs no AI step and no
   Python. The port must match the Python output on the experiment's 13 pieces: each layer's
   alpha at IoU ≥ 0.98.
4. **Shading.** A shading step runs before the background is cut away. `flux-canny-dev` takes the
   composite's edges and the prompt describes the pieces. Its light and shade are applied to the
   composite's own colours (gain^0.6), so cloth and print stay the photo's.

   Alignment is then checked:
   - If the score is under 60%, the step retries with seeds 42, 7, then 99.
   - If all three seeds fail, the look falls back to ADR 0026's steps. The member is not charged a
     second time for that look.
5. **Versioning.** Laid-on pictures are kept under their own key prefix, `layers1|`. The key also
   includes each piece's sizes, so changing a size makes a new picture. ADR 0041 turns the back
   from the finished front as before.
6. **The form.** The piece record asks for the required sizes of a supported kind, labelled as shops
   list them (肩幅, 着丈, ウエスト, 総丈 …), with the optional ones folded below. Leaving the sizes
   empty keeps the piece on ADR 0026's steps. Only a note says that adding them gives a truer fit.

## Phases

Each phase is checked before the next one starts.

1. This record.
2. The TypeScript port and its parity test against the Python output (the IoU in decision 3).
   Changes no data.
3. The migration adding `garments.measurements`, then the form and its validation. The cloud
   migration needs the owner's approval.
4. The new plan kind (placement, shading, cutout) in `try-on-plan.ts` and `try-on-service.ts`, with the
   fallback.
5. Verification on the Preview: the experiment's looks entered as a member, then compared with the
   experiment's pictures. Also checked: shoes added after, the back view, the fallback, and the daily
   limit counting once.
6. Production deploy, which needs the owner's approval.

## Consequences

- **Cost.** A laid-on look costs about US$0.025 for shading plus the cutout. ADR 0026's steps cost
  US$0.06–0.13. Placement itself makes no paid call.
- **Licences.** IDM-VTON is no longer used for these looks. `flux-canny-dev` is under the FLUX.1
  [dev] non-commercial licence; like IDM-VTON, that is fine for coursework but must be checked
  before any commercial use.
- **What the picture can show.** The look is only as good as the photo. Members are asked for a
  flat, front-up, hung photo (commit 03eeb5a). Measurement errors carry straight into the picture.
- **What the picture cannot show.** The pieces hang straight: sleeves stay down and nothing
  drapes. Tops can look boxy on the mannequin, partly because the pieces really are wider
  (shoulders of 48–54 cm on a mannequin of about 35).
- **Known limits.** The back neck is found as the first row at least 30% as wide as the shoulders.
  That rule was tuned on 9 tops, and a stand collar may still be counted. Elastic waistbands
  stretched on the hanger, and turn-ups, need their listed 総丈.

## Addendum, 2026-10-30: kinds tell trousers and sleeveless pieces apart

The placement must know trousers from a skirt, and a vest from a sleeved top, but bottoms and tops had
no kinds. The owner chose to extend ADR 0047's kinds over keeping it in the sizes ("擴充既有的種類欄位"):
bottoms can be trousers, a skirt or shorts, and tops and outerwear can be sleeveless. Migration
`20261030090000_garment_measurements` adds them with `garments.measurements`. Only trousers among bottoms
are laid on by code; a bottom of no kind uses ADR 0026's steps. The record asks for sizes on tops,
outerwear and trousers, and a member may save some and add the rest later. Changing a piece's category
clears its sizes; changing its kind keeps them.

## Addendum, 2026-10-31: phase 4, how the plan and the service carry it

- **Plan.** A laid-on look's steps are `lay`, one `shade` per seed (42, 7, 99), then shoes, an
  accessory and a bag as before, then the cutout. ADR 0026's steps for the same pieces follow in the
  same plan, from `plan.fallback`. Falling back moves the same record there, so the look counts once
  and keeps its key (`layers1|` with each laid piece's `#kind~sizes`). The member sees the steps of
  whichever part the look is in.
- **Laying on** runs inside the request that starts the look (about 1 s for three pieces). The
  composite is kept as step 0's picture (PNG) and is flux-canny-dev's control image. Each shading's
  result is checked against layers made again from the same images and sizes rather than stored ones:
  they come out the same for the same key. A failed shading counts as one that does not line up.
- **The stored image.** A piece's front image is cropped to it on a square with a margin, not the
  768 × 1024 photo the experiment used. It is brought back to 700 px tall on the mannequin's canvas
  first. At that height the 13 experiment pieces, stored as the site stores them, place as from their
  photos (IoU ≥ 0.97; at 820 px a small shirt fell to 0.91, because some steps are found in pixels).
  `layering.test.ts` checks this.
- **Parity of the shading.** On three of the experiment's looks with its own flux-canny-dev pictures,
  the port matched `real_experiment.py`: within 0.15 of 255 on the cloth, and within 0.01 in
  alignment. The ground differed by about 1 because the mannequin JPEG is decoded differently.
- **Not caught.** A cut-out that is not the piece it says (a box, a skirt filed as trousers) is still
  laid on, since the placement does not judge shapes. Only a placement that throws, such as a Storage
  read that failed, falls back at once.
- `keptTryOnPictures` now keys looks with each piece's kind and sizes. Before, a look with a bag of a
  given kind was keyed without it, so its kept picture never showed on a friend's page.
