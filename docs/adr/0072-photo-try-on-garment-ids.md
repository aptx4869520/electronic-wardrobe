# ADR 0072: Record which pieces a photo try-on wore

Date: 2026-11-13 · Status: Accepted (owner chose a column over packing ids into the look key)

The Photos page should name the pieces each picture wore (on hover; phones see them when a photo opens). Rows only kept a content hash, so the pieces were unknown.

Decision: `try_on_looks.garment_ids text[]` (nullable, at most 8), written when a photo try-on is claimed. `null` means not recorded (pictures made before this, and mannequin try-ons); `{}` means an uploaded product photo; otherwise the garment ids in dressing order. Ids are not foreign keys: a picture outlives a deleted piece. Names are looked up from the member's current wardrobe when the page renders, so renames follow and deleted pieces are left out.

Packing ids into `look_key` (no migration) was rejected: the key is an identity, and overloading it again makes later queries ("which photos used this piece") awkward.

Rollout order matters: the code reads the column, so the migration must reach the cloud database before the code is deployed. The migration is additive and nullable, so the running app is unaffected by it. Revert: drop the column after reverting the code.
