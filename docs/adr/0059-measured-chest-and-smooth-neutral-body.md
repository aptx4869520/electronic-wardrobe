# ADR 0059: Measured chest control and smoother neutral-body geometry

Date: 2026-11-02

## Status
Accepted scope: the owner requested correction of chest/groin artifacts and useful body controls including chest circumference. Supersedes ADR 0055's omission of chest and ADR 0058's active model/default ranges. The neutral default remains without sculpted breasts.

## Evidence and decision
The v10 source drawing and live GPU preview exposed chest folds and proximal-thigh rings. Repair the web derivative geometrically: a symmetric chest surface fit, supported depth diffusion, and broad hip/thigh smoothing after volume calibration. Keep v10 source and its Blender file intact. The new active identity is `studio-neutral-v11`; generated mesh, semantic masks, profiles, static pictures and reference fixtures change together. Lighting is not weakened to hide defects.

Five controls: barefoot height (140–205), back shoulder-point width (30–55), chest circumference (65–140), natural-waist circumference (50–130), fullest-seat circumference (70–145), all cm in 1 cm steps. These are software input limits validated numerically on the mesh, not anthropometric percentiles, universal anatomy limits or clothing size standards. Girth limits are independent of height. A short person is not forced to a small girth.

Keep the existing binary basis contract, adding a fourth girth basis and a chest tape band. Broad C2 transitions avoid narrow per-region lumps. Chest includes an arm-clearance displacement as the torso expands. Both browser and server solve and report actual measured dimensions; the existing reached-value/Apply behavior remains. Every body ID, preview identity and try-on cache key includes chest. Old four-value URL payloads get a neutral chest fallback and a new identity, never a stale cache match.

The shared frame uses 450 px/m (4.5 px/cm) so a 205 cm body fits without clipping. Python references and TypeScript/GPU projection use the same scale. Historical pre-made demo outfit images remain unchanged. No database schema changes, paid inference, cloud mutations or deployment.

## Accuracy boundary and further design
The same five measurements can correspond to different body shapes. This remains a continuous neutral-body approximation; matching circumferences alone does not validate anatomical accuracy, garment ease, stretch, drape or pressure. The chest control measures the torso, not cup size; it cannot infer breast projection, underbust or asymmetry.

For further fitting detail, prioritize inseam/torso-to-leg ratio (trouser rise and hem), upper-arm circumference (sleeves), thigh circumference (trousers), and separate bust projection/underbust (fitted tops). Each requires a measured deformation and placement contract plus independent validation; do not add cosmetic sliders that merely scale a limb or guess measurements from height. Neck/wrist/ankle detail is lower priority than those clothing-contact dimensions. No scientific fit claim follows from current unit-test parity.

## Reproduction and validation
`tools/mannequin/export_studio_body_v11.py` takes the retained v10 reduced OBJ and existing offline helper scripts. It writes into an isolated directory, exports the body and four independent Python body references, and rebuilds the 13-piece garment placement references. Generated defaults follow the repaired mesh's measured dimensions rather than invented body measurements. Tests cover chest independence, cache round trip, legacy input fallback, invalid chest values, and short/full vs tall/slim reachability. Live checks use actual BodyStage/BodyPanel in a removable anonymous local harness; full authenticated paid try-on remains a separate acceptance step.
