// How a member's pixel character is drawn (ADR 0092). Our own words: no brand, studio or game is named.
// Based on the 2026-11-20 trial's "B" prompt, with the head brought down to about a third of the height
// (owner: closer to "A"). A live run of that showed two faults, now fixed: "a 64×96 sprite" made the
// model draw a tiny figure (blurred once enlarged), and listing "bag" made it add one. Then the owner
// asked for the photo's own pose and B's look with a slightly smaller head; "2.5 to 3 heads" came out
// near four, so it is "about 2.5" now (POSE_PROMPT). Asking for "two heads, head 40% of the height" on
// top made the model drop the pose (live run 4), so a bigger head is offered as its own look instead.
// Live run 5 showed "about 2.5" came out chibi-like on most photos, so "My pose" barely differed from
// "Chibi". A slimmer text (runs 6 to 9) drew about 3.3 to 4 heads but kept the pose less steadily
// (the owner saw it), so "My pose" went back on "about 2.5" (owner, 2026-11-20: "改回原本的措辭").
// "Exactly three heads" (run 7) was the least steady (2.2 to 3.8) and once changed an outfit's colour.
// Runs 10 to 12 moved the pose into a sentence of its own ("copy their pose exactly ... do not
// straighten") and kept the body words short: the pose held in 13 of 15 runs with "about 2.5" and drew
// 2.2 to 3.8 heads; naming the head's share of the height (run 11 "S") made the pose slip again. That
// text (run 11 "R") is "My pose" now (owner: "My pose 改用 R").
export const CHARACTER_MODEL = "google/nano-banana";

const POSE_PROMPT = [
  "Turn the person in this photo into a pixel art character sprite: full body, centred, on a plain pure white background.",
  "Copy their pose exactly: the same body angle and lean, the same position of each arm, hand, leg and foot, and anything held in the hands, as in the photo. Do not straighten or simplify the pose.",
  "Keep their face shape, skin tone, hairstyle and hair colour, and every piece they actually wear, with its colours, stripes and prints as in the photo. Do not add anything they are not wearing.",
  "Cute proportions about two and a half heads tall: a big head and a small, slim body. Big shiny eyes, small mouth, light blush.",
  "Clean pixel art with clearly visible square pixels, a dark one-pixel outline, a limited palette and flat shading with one shadow tone.",
  "The figure fills the picture: the top of the head near the top edge and the feet near the bottom edge. Hard square pixels, no smoothing or anti-aliasing.",
  "No text, no frame, no background objects, no ground shadow.",
].join(" ");

// The 2026-11-20 trial's "B" text (big head, standing, front view), which the owner liked, with "her"
// and the trial photo's own list of pieces replaced by words that fit any member.
const CHIBI_PROMPT = [
  "Turn the person in this photo into a pixel art chibi character sprite: full body, standing, front view, centred, on a plain pure white background.",
  "Keep their face shape, skin tone, hairstyle and hair colour, and every piece they actually wear, with its colours, stripes and prints as in the photo. Do not add anything they are not wearing.",
  "Large head, small body, big shiny eyes, small mouth, light blush.",
  "Clean pixel art with clearly visible square pixels, a dark one-pixel outline, a limited palette and flat shading with one shadow tone.",
  "No text, no frame, no background objects, no ground shadow.",
  "Draw it as a low-resolution sprite about 64 pixels wide and 96 pixels tall, scaled up with hard square pixels and no smoothing or anti-aliasing.",
].join(" ");

// The two looks a member picks from (owner, 2026-11-20): "chibi" is the trial's B, "pose" follows the
// photo's pose (live run 11's "R" text).
export const CHARACTER_STYLES = ["chibi", "pose"] as const;
export type CharacterStyle = (typeof CHARACTER_STYLES)[number];
export const isCharacterStyle = (value: unknown): value is CharacterStyle =>
  typeof value === "string" && (CHARACTER_STYLES as readonly string[]).includes(value);

export const CHARACTER_PROMPTS: Readonly<Record<CharacterStyle, string>> = { chibi: CHIBI_PROMPT, pose: POSE_PROMPT };

// The kept sprite's height in grid pixels (112 chosen over 96 and 128 on the trial, 2026-11-20); its
// width follows the figure. The profile shows it at twice this (character-card.module.css .sprite).
export const CHARACTER_GRID_HEIGHT = 112;
export const CHARACTER_COLOURS = 32;
