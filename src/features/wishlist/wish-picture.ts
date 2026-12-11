// Which version of a wish's picture is shown, written in its address so no column is needed (ADR 0114):
// "cut=1" the cutout (its photo is kept), "cut=0" the photo (its cutout is kept), neither: only a photo.
export type WishPictureKind = "cutout" | "photo";

export const wishPictureKind = (imageUrl: string): WishPictureKind => (/[?&]cut=1(&|$)/.test(imageUrl) ? "cutout" : "photo");
