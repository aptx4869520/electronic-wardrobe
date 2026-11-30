// The kinds of picture the Photos page keeps as photos (ADR 0070, 0103), by the start of their
// try_on_looks key. Made by FASHN photo try-ons: "photo2-white-studio|", "photo3-saved|", the old
// "photo1|". Kept without making anything: the member's own outfit photo, "own1|". Made by "change the
// scene" from one of these: "scene1|". All of them can be opened, deleted, made into a video, have their
// scene changed, or start a new photo try-on.
export const OWN_PHOTO_PREFIX = "own1|";
export const SCENE_PREFIX = "scene1|";
export const GENERATED_PHOTO_PREFIXES = ["photo2-white-studio|", "photo3-saved|", "photo1|"] as const;
export const KEPT_PHOTO_PREFIXES = [...GENERATED_PHOTO_PREFIXES, OWN_PHOTO_PREFIX, SCENE_PREFIX, "photo-tool1|", "library1|"] as const;
export const isKeptPhotoKey = (lookKey: string) => KEPT_PHOTO_PREFIXES.some((prefix) => lookKey.startsWith(prefix));
