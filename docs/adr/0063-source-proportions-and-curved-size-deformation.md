# ADR 0063: Source proportions, curved sizing and diffuse finish

Date: 2026-11-02

## Decision
Owner reported striped leg highlights, straight hip sides and unnatural arms, then supplied the approved v10 front image as the explicit initial-shape standard. Supersedes ADR 0062's rebased default, fixed hip plateau, assumed tape heights, uniform graph/Taubin fairing and middle-trunk projection. Retain the five-value contract, shared browser/server builder and height-independent centimetres.

The source waist minimum is near normalized height .68; hip maximum .555 and chest .79. Earlier tape planes .645 / .56 / .735 did not follow these source landmarks. Their absolute-circumference projection distorted the reference even at zero control values.

V15 uses the source as the zero-deformation reference. PCHIP interpolates relative scale ratios between feet, thighs, hip, waist, chest and neck. All ratios equal one at reference; there is no fixed hip slab or neutral ellipse rebase. A hip measurement stays independently reachable while neighboring vertices can move to retain a curved transition. Do not freeze a horizontal region to satisfy a tape regression.

Fair original geometry using a cotangent Laplacian with triangle-area mass and implicit diffusion (three 1.6e-5 m2 steps). This uses physical scale instead of irregular edge counts and avoids Taubin inflation. Fix original hands, feet and head/neck. Fair the shoulder displacement field itself with an implicit solve so its blend does not form mask strips. Keep separate arm clearance and original hand geometry.

Use diffuse-only Lambert material in the browser and zero specular coefficient in the independent Python and server rasterizers. Geometry fairing removes the leg normal ridges; material changes remove reflection. Keep modest diffuse shading for readable form.

The source is a stylized display mannequin. Its actual reference girths are about chest 72, waist 44, hip 72 cm at 175 cm height. These are not relabeled as an average adult. Lower waist and hip input bounds now include the reference (44 / 72 cm); remaining limits are retained. BodyPanel explains the reference proportions; personal inputs still represent actual model measurements. This deliberately prioritizes the owner's newly supplied silhouette over the previous adult-only default bounds.

New identity `studio-neutral-v15` regenerates binary, profiles, default sizes, masks, images and placement references together. Original Blender source and previous assets remain untouched. No dependencies, schema, cloud or paid inference changes.

## Validation
Check real BodyStage/BodyPanel at the reference and combined personal sizes. Compare source/reference silhouette and physical-source displacement, not only girths. Retain crown/hand protection, independent tape, finite triangles, measurement and Python/TS raster parity checks. The model remains a five-measurement stylized approximation without independent limb volumes or cloth fit simulation.

## Implementation refinement during the same checkpoint

Large-body previews showed that multiplying a sparse scale curve by the inherited source circumference could retain extra abdominal ridges. The final operation adds the difference between target and source PCHIP circumference curves to a densely sampled source section, then converts that change to a native radial scale. The difference is exactly zero at reference; single hip/waist/chest anchors retain curved transitions. Head/neck support fades to zero by .875 of height and the non-torso denominator is guarded. This replaces the initial multiplicative ratio interpolation described above; all previous default/measurement/source regressions remain.
