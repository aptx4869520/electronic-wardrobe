# Active body types v2: shape first, measure second

[ADR 0065](../../docs/adr/0065-style-first-body-sculptures.md) supersedes v1 target authoring. Keep original v15 below unchanged. `body-type-sculptures-v2.json` is the canonical shape blueprint; the website catalog is generated from measured sculptures.

```sh
OPENBLAS_NUM_THREADS=1 /Users/cieloyu/Git/electronic-wardrobe-assets/.venv-anny/bin/python /Users/cieloyu/Git/electronic-wardrobe/tools/mannequin/sculpt_body_templates_v2.py --helpers /Users/cieloyu/Git/electronic-wardrobe-assets/scripts --output /private/tmp/body-sculpt-v2-rebuild
OPENBLAS_NUM_THREADS=1 /Users/cieloyu/Git/electronic-wardrobe-assets/.venv-anny/bin/python /Users/cieloyu/Git/electronic-wardrobe/tools/mannequin/export_body_templates_v2.py --helpers /Users/cieloyu/Git/electronic-wardrobe-assets/scripts --sculpts /private/tmp/body-sculpt-v2-rebuild --output /private/tmp/body-types-v2-rebuild
```

The first step uses original source geometry without fitting slider dimensions. Review front/side/back renders and OBJ imports in Blender (Z up, front -Y; imported object rotation must be identity). The second step measures/rounds presets, calibrates to <2 mm maximum displacement and writes an isolated pack, catalog, references and report. It requires existing original and v1 binaries, preserving original arrays and legacy targets. Both steps use the existing offline environment; no download or paid inference.

After visual review, install `studio-neutral-v15-types-v2.bin` into `public/body/`, generated `body-templates.json` into `src/features/try-on/body/`, and `references.json`, four `*-front.png`, `*-masks.png`, `*-sculpt.npy` into `body/__fixtures__/templates-v2/`. Keep `templateRevision`, key suffix and array lookup consistent between browser/server. Never overwrite v1 keys/targets: `body-templates-v1.json` freezes its old catalog and `export_body_templates.py` remains its reproduction path. Preserve old fixtures in `__fixtures__/templates/` and original source files. Changing a released sculpture again needs another revision.

Run `npm run check` in the repository after installation; compare all five choices in the real BodyPanel/BodyStage, including side views, old saved keys and Apply/reload. Original v15 generated hashes must remain unchanged. No temporary QA route may remain in the production build.

# Active v15: source proportions and curved sizing

Active model **studio-neutral-v15**; [ADR 0063](../../docs/adr/0063-source-proportions-and-curved-size-deformation.md).

```sh
OPENBLAS_NUM_THREADS=1 /Users/cieloyu/Git/electronic-wardrobe-assets/.venv-anny/bin/python /Users/cieloyu/Git/electronic-wardrobe/tools/mannequin/export_studio_body_v15.py --helpers /Users/cieloyu/Git/electronic-wardrobe-assets/scripts --output /private/tmp/studio-v15-rebuild
```

The source has a stylized 44 cm waist at 175 cm height; preserve its supplied silhouette instead of silently rebasing it into adult-average measurements. Source hip/waist/chest planes are .555 / .68 / .79 of height. Target-minus-source circumference curves are zero at reference; there is one hip anchor and no cylindrical plateau. Physical cotangent/area fairing protects the source head, hands and feet. `surface_reference.py` and `body-surface.ts` independently mirror the sizing. Browser Lambert / offline `SPEC=0` / server zero specular must agree. Install all staged assets and active IDs together. Use an isolated output path; `--prepared` may reuse a preparation NPZ and `--preview-only` draws reference/full previews.

Earlier versions below are historical.

# Historical v14: approved native mannequin restored

Active model **studio-neutral-v14**; see [ADR 0062](../../docs/adr/0062-restore-approved-native-mannequin.md).

```sh
OPENBLAS_NUM_THREADS=1 /Users/cieloyu/Git/electronic-wardrobe-assets/.venv-anny/bin/python /Users/cieloyu/Git/electronic-wardrobe/tools/mannequin/export_studio_body_v14.py --helpers /Users/cieloyu/Git/electronic-wardrobe-assets/scripts --output /private/tmp/studio-v14-rebuild
```

The generator reads the original v10 positions from preparation (`source`, not v12 `vertices`), preserves the source junctions and hands, and shares native cross-section sizing, middle-trunk rounding and source depth centering with `body-surface.ts`. `--prepared` optionally reuses a preparation NPZ; `--preview-only` produces neutral and fuller previews. Head smoothing must remain within 6 mm of the approved source; preserve a broad crown and nonzero triangle areas. Do not restore the v13 lower extension or replacement egg head. Output must be isolated from the checkout; install the entire staged set and active references together.

The original `.blend` is unchanged. Neutral default is 175 / 36 / 82 / 60 / 86 cm in UI order. Ranges remain those in ADR 0061. The controls approximate shape rather than predict physical fit. Large combinations remain stylized because limb girths are not independent.

Earlier build instructions below are historical.

# Historical v13 connected surface

Active model **studio-neutral-v13**; see [ADR 0061](../../docs/adr/0061-connected-torso-surface-adult-ranges.md).

```sh
OPENBLAS_NUM_THREADS=1 /Users/cieloyu/Git/electronic-wardrobe-assets/.venv-anny/bin/python /Users/cieloyu/Git/electronic-wardrobe/tools/mannequin/export_studio_body_v13.py --helpers /Users/cieloyu/Git/electronic-wardrobe-assets/scripts --output /private/tmp/studio-v13-rebuild
```

The default run rebuilds v12 preparation from the retained v10 OBJ in a child process, then rebuilds the connected torso, rounded head, shoulder caps and pose. `surface_reference.py` is its independent Python runtime reference. `--preview-only` draws the neutral body; `--prepared` can explicitly reuse a preparation NPZ for local iteration. Never point output at the website checkout.

Install the entire staged set with the matching `body-surface.ts`/model parser and active references. The binary now has procedural section/pose arrays: raw `model.base` is not a rendered neutral body. The crown must have no zero-area faces. Keep chest/waist/hip interpolation, lower-body extension, posterior centering and arm clearance consistent between Python and TypeScript. Existing offline helper environment and cached thirteen-piece cutouts are prerequisites; no downloads, paid inference or cloud changes are performed.

Previous generators below are historical reproduction paths, not the active build command.

# Active v12 deformation repair

Active model is **studio-neutral-v12**. See [ADR 0060](../../docs/adr/0060-continuous-body-deformation-and-protected-hands.md).

```sh
OPENBLAS_NUM_THREADS=1 /Users/cieloyu/Git/electronic-wardrobe-assets/.venv-anny/bin/python /Users/cieloyu/Git/electronic-wardrobe/tools/mannequin/export_studio_body_v12.py --helpers /Users/cieloyu/Git/electronic-wardrobe-assets/scripts --output /private/tmp/studio-v12-rebuild
```

Same retained OBJ and offline helper prerequisites as below. This version replaces hard arm translations with harmonic weights, protects original hand geometry, joins torso control supports and scales the thighs about separate axes. `--preview-only` produces a front render and mesh/weight arrays; the full run also emits `generated/deformation-checks.npz` for geometry diagnostics. The generator only writes the isolated output directory. Install the entire generated set and active ID references together after checks.

Do not reintroduce height-only limb smoothing or independent torso bumps; see the hand/hip/continuity/shoulder regression tests in `body.test.ts`. Earlier v10/v11 generators below remain historical reproduction paths.

# Neutral mannequin web source

Active model: **studio-neutral-v11**, accepted body-control/artifact repair scope on 2026-11-02. See [ADR 0059](../../docs/adr/0059-measured-chest-and-smooth-neutral-body.md). Prior v10 generation and source remain available below.

Run v11 into an isolated output directory:

```sh
/Users/cieloyu/Git/electronic-wardrobe-assets/.venv-anny/bin/python /Users/cieloyu/Git/electronic-wardrobe/tools/mannequin/export_studio_body_v11.py --helpers /Users/cieloyu/Git/electronic-wardrobe-assets/scripts --output /private/tmp/studio-v11-rebuild
```

`--preview-only` generates a front render and mesh arrays without binary/fixtures. The full run repairs chest/groin geometry, exports the four girth bases (height scales uniformly), defaults, static pictures, masks, placement profile, four body references and 13 garment placement references. It uses the unchanged reduced v10 OBJ below, retaining source provenance. Outputs are staged, never automatically installed. No paid image-model calls, source downloads or database operations. The new chest identity also requires the associated runtime and URL/cache code; do not install this binary into a four-control runtime.

Frame projection is 450 px/m for the entire supported height range. Test input limits are independent centimetres, not population percentiles. Default sizes are measured after repair. Arm clearance follows chest expansion; no breast/cup shape, independent limb proportions or cloth physics is inferred.

# Previous v10 source and generation

The owner approved the flat-chested neutral Blender v10 and requested website integration on 2026-11-02. This replaces the active mesh/profile of ADR 0055; see ADR 0058.

Source: approved `mannequin-v10.blend`, retained in the project workspace at `output/mannequin-v10/`. `studio-neutral-v10.obj` is its 0.095-ratio Blender decimation, with transforms applied, Z up and front toward -Y: 48,162 vertices and 96,320 triangles. The high-resolution Blender source was not overwritten. Existing Anny-derived source provenance remains applicable; this is a derivative, not a newly licensed independent asset.

The adapter reuses the existing offline asset project's Python binary exporter, girth solver and rasterizer. It requires that project's `.venv-anny` (numpy, scipy, Pillow and existing helper prerequisites) and the 13 existing cached cut-outs in its real-experiment output directory. These cached local inputs are required for the independent garment placement references; the adapter does not regenerate or download them. No web runtime dependency was added. `helper-sha256.json` records the exact helper revisions used; the helper project has no Git metadata.

Run from absolute paths, replacing OUTPUT with a new isolated directory:

```sh
/Users/cieloyu/Git/electronic-wardrobe-assets/.venv-anny/bin/python /Users/cieloyu/Git/electronic-wardrobe/tools/mannequin/export_studio_body.py --helpers /Users/cieloyu/Git/electronic-wardrobe-assets/scripts --output /private/tmp/studio-v10-rebuild
```

Outputs are staged beneath the output directory, including binary, defaults, profiles, masks, static pictures and body fixtures. The generator does not install them or change import references. Review outputs before copying them into the website. It runs the existing reference reconstruction and fixture checks. No model downloads or paid inference are requested.

Default 175 / 38 / 44 / 73 cm follows this stylized mesh's measurements; these are mannequin proportions, not a person's saved measurements. Smooth regional morph fields are generated on the new topology, with two shoulder anchors and the existing tape offset. Impossible combinations retain the existing nearest-reachable indication. Pre-made demo outfit photos remain historical pictures.
