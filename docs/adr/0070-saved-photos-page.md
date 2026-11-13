# ADR 0070: Photos page and try-ons from a saved full-length photo

Date: 2026-11-13 · Status: Accepted (owner chose option C and a top-navigation page)

Finished photo try-ons were already kept privately (Supabase `garment-images`, `try_on_looks` row ready), but nobody could see or delete them, and every new try-on re-ran Product to Model from the face (about 5 credits and 75 s; identity and build also drifted between runs).

Decision: a members-only **Photos** page (top navigation, `/photos`) lists every finished photo try-on, newest first, with download, delete and **Try on**. Try on opens Model → Your photo try-on with that picture as the starting image (`/model?photo=<id>`); My photo's person area also offers **Saved photos**. A job started from a saved photo uses the key prefix `photo3-saved|<hash>|<plan>` and runs Try-On Max for every step (about 2 credits and 25 s each). The saved picture's bytes are copied into the job's own `person.jpg`, so deleting the source later cannot break a job in progress.

Only generated full-length pictures are kept, never the uploaded face photo (still deleted when a job ends). Delete retires the row (it still counts toward that day's limit, so deleting cannot refill quota) and removes the image file. Every check is bound to the signed-in workspace; ids from the browser only find that member's rows, and only ready photo try-ons with objects under the workspace's own prefix qualify.

No schema change or migration: the listing filters existing `try_on_looks` rows by key prefix (`starts_with`).

Known limit, accepted by the owner: pieces already worn in a saved photo can remain when a new look does not replace them (e.g. a jacket stays if the new look has no outer layer). The page tells the member and suggests photos with simple clothes. A separate clean base portrait (extra 5 credits) was considered and deferred.

Addendum 2026-11-13 (owner): the Photos page drops its Try on button; clicking a photo opens it full size (closed by Escape, the close button or any click). Wearing new pieces on a kept photo starts from Model → Your photo try-on → Saved photos; `/model?photo=<id>` still works.
