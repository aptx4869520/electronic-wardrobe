# ADR 0062: Restore the approved mannequin mesh and protect its junctions

Date: 2026-11-02

## Decision
The owner rejected v13's pointed/dark head, neck seam, shoulder/arm join and horizontal groin band, and explicitly requested the original approved silhouette as the starting point. Supersedes ADR 0061's head projection, lower biharmonic extension, shoulder-cap reconstruction and neutral defaults. Retain its measurement definitions and adult ranges.

Start again from the retained approved v10 OBJ, not from v12/v13's deformed positions. Reuse only the harmonic arm labels/weights from preparation. Keep the connected source head, neck, shoulder and branching pelvis topology. Fair the head lightly in place; protect source hands. No ellipsoid head replacement or lower cage extension. The source Blender file is untouched.

Scale native cross-sections continuously around leg axes below the torso. Round only the middle trunk with a broad C2 blend within the same topology. Preserve the source's smoothed depth centreline: forcing the original posterior pelvis onto a central cylinder creates another abdominal transition trough. Preserve the native groin and shoulder/neck transitions. Arm clearance samples actual trunk bounds and translates each arm through harmonic weights, preserving hand geometry.

Neutral defaults are 175 / 36 / 82 / 60 / 86 cm (height / shoulder points / chest / waist / hips), restoring a slender starting silhouette within the retained adult control limits. This is a stylized neutral starting body, not a population mean. Measured correction remains shared by browser/server; two corrections during dragging reduce release jumps.

Active identity `studio-neutral-v14` regenerates binary, default specification, profile, masks, static images, four shape references and thirteen placement references together. Keep earlier assets for existing records. No dependency, schema, cloud or paid inference changes. Broader hemisphere fill and softer key lighting keep the interactive white mannequin bright with restrained shading.

## Validation and limits
Use actual BodyStage/BodyPanel components for browser checks and enlarged head/shoulder/groin views, plus independent Python/TypeScript profile, mask and measurement checks. Crown regressions now protect the approved shape and triangle areas rather than demanding the rejected replacement ellipsoid. Preserve hand rigidity and independent hip tape under waist changes.

This is still a five-measurement geometric approximation. Very large or uncommon combined measurements can produce stylized limb/pelvis proportions; there is no independent thigh/arm volume or cloth simulation. Do not claim anatomical equivalence or fit prediction. Existing pre-made anonymous demo outfits remain historical. Signed-in paid try-on and physical mobile performance are not part of this verification.
