// How a member's pixel character is drawn (ADR 0092). Our own words: no brand, studio or game is named.
// Based on the 2026-11-20 trial's "B" prompt, with the head brought down to about a third of the height
// (owner: closer to "A"). A live run of that showed two faults, now fixed: "a 64×96 sprite" made the
// model draw a tiny figure (blurred once enlarged), and listing "bag" made it add one. Then the owner
// asked for the photo's own pose and B's look with a slightly smaller head; "2.5 to 3 heads" came out
// near four, so it is "about 2.5" now.
export const CHARACTER_MODEL = "google/nano-banana";

export const CHARACTER_PROMPT = [
  "Turn the person in this photo into a pixel art character sprite: full body, in the same pose as in the photo (the same stance and the same arm and leg positions), centred, on a plain pure white background.",
  "Keep their face shape, skin tone, hairstyle and hair colour, and every piece they actually wear, with its colours, stripes and prints as in the photo. Do not add anything they are not wearing.",
  "Chibi proportions about two and a half heads tall, the head only a little smaller than a typical chibi head, big shiny eyes, small mouth, light blush.",
  "Clean pixel art with clearly visible square pixels, a dark one-pixel outline, a limited palette and flat shading with one shadow tone.",
  "The figure fills the picture: the top of the head near the top edge and the feet near the bottom edge. Hard square pixels, no smoothing or anti-aliasing.",
  "No text, no frame, no background objects, no ground shadow.",
].join(" ");

// The kept sprite's height in grid pixels (112 chosen over 96 and 128 on the trial, 2026-11-20); its
// width follows the figure. The profile shows it at twice this (character-card.module.css .sprite).
export const CHARACTER_GRID_HEIGHT = 112;
export const CHARACTER_COLOURS = 32;
