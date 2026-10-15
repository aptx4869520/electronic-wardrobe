# ADR 0015: Model studio shows garments on an invisible body

Date: 2026-10-16

## Status

Accepted by the owner on 2026-10-16. Supersedes the fitting step and the visible mannequin in
ADR 0014 (decisions 2–4); the route, URL looks, TRELLIS generation and slot rules stay.

## Context

Fitting the generated garments onto the mannequin (shrinkwrap in ADR 0014, then a conform-and-push
refit) tore the meshes and left white streaks; the owner found the result unusable. Rendering the
raw TRELLIS garments showed clean meshes without the streaks: the damage came from reshaping them,
and from inner layers showing through outer ones. Shoes and the bag, which were only scaled and
placed, already looked right. A rebuild with template garments and cloth simulation (3–4 days) was
considered and dropped once this was clear.

## Decisions

1. Every garment is placed rigidly, like the shoes and bag: uniform scale and position from the
   mannequin's anchors, no reshaping (`fit_garments.py`, rigid by default).
2. The mannequin is not drawn while anything is worn; the body is invisible, as in ghost-mannequin
   product photos. A visible or translucent mannequin was tested and shows the body through the
   unfitted garments. While nothing is worn it appears as a faint outline so the stage is not empty.
3. Tops and the dress worn under outerwear use a copy per outer garment with every face outside the
   outer garment's visible surface removed (`nest_inner.py`); what remains is hidden inside or shows
   through openings. Shrinking the inner garment instead was tried and could not fit a puffy knit
   inside a fitted blazer.
4. The default look is blazer, poplin shirt, ink denim and trainers, a combination that layers cleanly.

## Consequences

- 32 model files (20 garments, 12 trimmed inner copies), about 12 MB in total.
- The acid knit under the slate blazer still drapes over the lapels; the knit under the coat shows
  small specks at the sides. Both are allowed but not used as defaults.
- Proportions come from scaling only, so a garment can be longer or wider than a real fit.
- Member garments would need the same placement and trimming on the server (final-term work).
