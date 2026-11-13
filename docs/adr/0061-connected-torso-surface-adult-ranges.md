# ADR 0061: Connected torso sections, clearance pose and defined adult measurements

Date: 2026-11-02

## Status
Accepted scope: owner requested correction of rib protrusions, layered abdomen, narrow-shoulder arm contact, flat-looking head, shoulder tips and adult male/female control ranges, then asked to continue to completion. Supersedes ADR 0060's active model, deformation supports, shoulder surrogate and ranges. Active identity is `studio-neutral-v13`.

## Evidence and decision
Local linear expansion preserved tape values but multiplied the inherited torso outline, leaving visible rib/abdominal ridges. A shoulder-width change also moved arms directly into the trunk. Keep the existing five-value BodySpec and shared browser/server builder, adding a connected procedural surface to the model binary.

- Use shape-preserving cubic interpolation (independent offline reference: SciPy PchipInterpolator) of hip/waist/chest sections. No additional extrema between measurement anchors; a larger waist produces a single abdominal peak. An elliptical neutral trunk removes the inherited rib band.
- A curvature-minimizing lower cage extension retains the bifurcating groin/thigh topology; preserve hands and feet. Posterior pelvic centering separates buttock volume from the anterior abdominal bulge.
- Arm clearance is a separate display pose. It preserves about 1.5 cm in the reference frame below the axilla, without changing the shoulder landmarks. Hands move rigidly. Height subsequently scales everything uniformly.
- Round the head with an ellipsoid and smooth shoulder tips. Preserve angular layout at the crown; a height-only projection collapsed two equal-height vertices, caught and fixed before delivery.
- Binary surface arrays store section directions, blend/pose weights and lower extension coefficients. `base` is now raw reference geometry, not the final neutral picture; `buildBody` applies the surface/pose. Browser and Python reference implement this independently. One measured correction during dragging reduces the nonlinear surface's release jump.
- New identity regenerates body, defaults, masks, profile, pictures, four body fixtures and thirteen garment-placement references together. No new runtime dependency, DB schema change, cloud mutation or paid image inference.

## Measurement definitions and range rationale
Shoulders now mean straight distance between acromial/bony shoulder points, with zero fixed tape offset. The previous joint-plus-10-cm surrogate confused this with outer shoulder breadth. The calibrated model landmarks remain an approximation, not a validated anatomical scan.

City University's [biacromial definition and tables](https://personal.cityu.edu.hk/meachan/online%20anthropometry/chapter2/Ch2-18.htm) distinguish this from [bideltoid outer breadth](https://personal.cityu.edu.hk/meachan/online%20anthropometry/chapter2/Ch2-17.htm). The tables cover Hong Kong, British, US and Japanese adults; they are historical population references, not 2026 universal limits. The listed female low percentiles are around 31.5–33 cm and male high percentiles around 39.5–43.5 cm, depending on the population.

Girth definitions and practical clothing coverage were cross-checked with Nike's official body-measurement charts for [men](https://img.nike.com.hk/resources/sizecart/mens-tops-sizing-chart_en.html) and [women](https://img.nike.com.hk/resources/sizecart/womens-tops-sizing-chart_en.html); these are body sizes, not garment dimensions. Sources checked 2026-11-02. This product deliberately omits extreme tails; the limits are an engineering selection informed by these sources, not population percentiles or physiological boundaries.

| Control | cm |
| --- | --- |
| Height | 145–200 |
| Shoulder-point width | 32–46 |
| Chest | 72–124 |
| Waist | 56–112 |
| Hips | 78–126 |

Neutral default: 175 / 36 / 90 / 74 / 94 cm in the UI order. Bounds remain independent of height. Existing out-of-range URL values are held to the new bounds; old try-on records/photos remain preserved.

## Validation and remaining limits
Full offline reconstruction from retained v10 source through v12 preparation completed; source Blender remains unchanged. Tests compare TypeScript measurements, images and masks with four Python references and garment placement with thirteen independent references. Added monotonic-rib, single-abdomen, hip-plateau, arm-gap, ellipsoid and non-degenerate crown checks. A temporary local actual-component harness checked the reported small-chest cases with new lower bounds, fuller waist, narrow shoulders/large torso, a fifteen-step shoulder sweep, head/shoulder closeup and 390 px layout; removed before final build.

This is a neutral geometric approximation, not an anatomical/medical model or cloth fit simulation. Bust projection, independent limb dimensions and body asymmetry are not captured. Arm spacing is a deliberate display pose. Full signed-in paid try-on and real mobile-device performance were not rerun; historical anonymous demo outfit photos stay unchanged.
