// How a member's pixel character is drawn (ADR 0092). Our own words: no brand, studio or game is named.
// Based on the 2026-11-20 trial's "B" prompt, with the head brought down to about a third of the height
// (owner: closer to "A").
export const CHARACTER_MODEL = "google/nano-banana";

export const CHARACTER_PROMPT = [
  "Turn the person in this photo into a pixel art character sprite: full body, standing upright and facing forward with relaxed arms whatever the pose in the photo, centred, on a plain pure white background.",
  "Keep their face shape, skin tone, hairstyle and hair colour, and every piece they wear (hat, top, jacket, trousers or skirt, shoes, bag) with its colours, stripes and prints as in the photo.",
  "Cute but not oversized proportions: about three heads tall, the head about a third of the full height, big shiny eyes, small mouth, light blush.",
  "Clean pixel art with clearly visible square pixels, a dark one-pixel outline, a limited palette and flat shading with one shadow tone.",
  "Draw it as a low-resolution sprite about 64 pixels wide and 96 pixels tall, scaled up with hard square pixels and no smoothing or anti-aliasing.",
  "No text, no frame, no background objects, no ground shadow.",
].join(" ");

// The kept sprite's height in grid pixels (112 chosen over 96 and 128 on the trial, 2026-11-20); its
// width follows the figure. The profile shows it at twice this (character-card.module.css .sprite).
export const CHARACTER_GRID_HEIGHT = 112;
export const CHARACTER_COLOURS = 32;
