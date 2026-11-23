// The studio backgrounds' names and colours (ADR 0103), safe for the browser; their pictures are drawn
// on the server (studio-backgrounds.ts).

// The owner's pick from the samples (2026-11-23): warm beige, concrete grey and charcoal kept, black and
// window light added; sage and terracotta left out.
// "soft-white" is the first white studio, kept by name once the bright one became the default (owner,
// 2026-11-23: "加入這種更亮、更乾淨的版本 且改成預設"); its prompt and picture are the original ones.
export const STUDIO_IDS = ["soft-white", "warm-beige", "concrete-grey", "charcoal", "black", "window-light"] as const;
export type StudioId = (typeof STUDIO_IDS)[number];
export const isStudioId = (value: unknown): value is StudioId => typeof value === "string" && (STUDIO_IDS as readonly string[]).includes(value);

export interface Studio {
  readonly top: string;
  readonly mid: string;
  readonly cove: string;
  readonly floor: string;
  readonly edge: string;
  readonly grain: number;
  // Daylight through a window out of frame: soft slanted panes of light drawn on the wall.
  readonly window?: boolean;
  // How the prompt names it.
  readonly words: string;
}

// The default: bright, high-key and clean, like FASHN's own showcase pictures.
export const BRIGHT_STUDIO: Studio = {
  top: "#f7f8fa", mid: "#f4f5f7", cove: "#eceef1", floor: "#f2f3f5", edge: "#d5d8dd", grain: 0,
  words: "a bright high-key pure white seamless studio, large soft boxes lighting the person evenly from the front so the face is bright with very soft shadows, a crisp clean commercial fashion look with only a faint soft shadow under the feet",
};

export const STUDIOS: Readonly<Record<StudioId, Studio>> = {
  // Drawn by white-studio-reference.ts and named by the original prompt; these values are its swatch.
  "soft-white": { top: "#ffffff", mid: "#f6f6f3", cove: "#f2f2f0", floor: "#fafaf9", edge: "#e4e4e0", grain: 0, words: "" },
  "warm-beige": { top: "#eadfce", mid: "#e6d9c5", cove: "#dccdb6", floor: "#e3d6c2", edge: "#b9a688", grain: 0, words: "a warm beige seamless studio backdrop" },
  "concrete-grey": { top: "#d9d8d5", mid: "#d2d1cd", cove: "#c4c3bf", floor: "#cfcdc9", edge: "#8f8d88", grain: 0.18, words: "a light grey concrete studio wall and floor with a fine natural texture" },
  charcoal: { top: "#4a4947", mid: "#43423f", cove: "#383735", floor: "#403f3c", edge: "#1c1b1a", grain: 0.08, words: "a deep charcoal seamless studio backdrop with soft directional light" },
  black: { top: "#161616", mid: "#121212", cove: "#0c0c0c", floor: "#101010", edge: "#000000", grain: 0.05,
    words: "a pure black seamless studio backdrop, the person lit by a soft key light with a gentle rim light separating them from the black" },
  "window-light": { top: "#e9e4da", mid: "#e2dccf", cove: "#d6cfc1", floor: "#ddd6c9", edge: "#8a8172", grain: 0, window: true,
    words: "a warm off-white studio wall in soft natural daylight from a window out of frame, slanted panes of sunlight and soft shadows falling on the wall and floor" },
};

// The swatch a picker shows: the wall's colour.
export const studioSwatch = (id: StudioId | null) => (id ? STUDIOS[id] : BRIGHT_STUDIO).mid;
