import sharp from "sharp";

// Studio backgrounds for a new photo try-on's portrait (ADR 0103, owner 2026-11-23: clean, empty studios
// of different styles, no objects). Each is drawn here: a wall curving into the floor, soft light falling
// off to the sides and, for some, a fine grain. The white studio stays the default (white-studio-reference).

import { BRIGHT_STUDIO, STUDIOS, type Studio, type StudioId } from "@/features/try-on/services/studio-background-ids";

export { isStudioId, STUDIO_IDS, type StudioId } from "@/features/try-on/services/studio-background-ids";

// Daylight from a window out of frame (owner, 2026-11-23): the far side a little darker, two soft panes
// of light on the wall and one on the floor. No window or object is drawn.
const WINDOW_LIGHT = `<defs><linearGradient id="dim" x1="0" y1="0" x2="1" y2="0"><stop offset="0" stop-color="#8a8172" stop-opacity="0.32"/><stop offset="0.55" stop-color="#8a8172" stop-opacity="0"/></linearGradient>
<filter id="soft" x="-20%" y="-20%" width="140%" height="140%"><feGaussianBlur stdDeviation="22"/></filter></defs>
<rect width="768" height="1024" fill="url(#dim)"/>
<g filter="url(#soft)" fill="#fffaf0" opacity="0.75"><polygon points="430,120 610,160 560,560 380,520"/><polygon points="640,170 760,196 720,600 600,572"/>
<polygon points="300,760 560,790 640,900 380,880" opacity="0.6"/></g>`;

// How the light falls off from the middle to the corners: [distance, darkness]. Every stop is the edge's
// own colour; fading from transparent white instead passed through grey, a pale ring on the dark studios
// (owner, 2026-12-10). The steps ease in, so no oval shows where the falloff begins.
const FALLOFF = [[0.2, 0], [0.45, 0.06], [0.65, 0.18], [0.85, 0.38], [1, 0.55]] as const;

function svgOf(studio: Studio): string {
  return `<svg xmlns="http://www.w3.org/2000/svg" width="768" height="1024" viewBox="0 0 768 1024">
<defs>
<linearGradient id="wall" x1="0" y1="0" x2="0" y2="1">
<stop offset="0" stop-color="${studio.top}"/><stop offset="0.55" stop-color="${studio.mid}"/>
<stop offset="0.74" stop-color="${studio.cove}"/><stop offset="0.86" stop-color="${studio.floor}"/><stop offset="1" stop-color="${studio.floor}"/></linearGradient>
<radialGradient id="light" cx="0.5" cy="0.42" r="0.75">${FALLOFF.map(([at, opacity]) => `<stop offset="${at}" stop-color="${studio.edge}" stop-opacity="${opacity}"/>`).join("")}</radialGradient>
<filter id="grain"><feTurbulence type="fractalNoise" baseFrequency="0.9" numOctaves="2" seed="7"/><feColorMatrix type="saturate" values="0"/><feComponentTransfer><feFuncA type="linear" slope="${studio.grain}"/></feComponentTransfer></filter>
</defs>
<rect width="768" height="1024" fill="url(#wall)"/>
${studio.window ? WINDOW_LIGHT : '<rect width="768" height="1024" fill="url(#light)"/>'}
${studio.grain ? '<rect width="768" height="1024" filter="url(#grain)"/>' : ""}
</svg>`;
}

// "bright" is the default studio (BRIGHT_STUDIO); "soft-white" is drawn by white-studio-reference.ts.
type Drawn = Exclude<StudioId, "soft-white"> | "bright";
const references = new Map<Drawn, Promise<Uint8Array>>();
export function studioReference(id: Drawn): Promise<Uint8Array> {
  let reference = references.get(id);
  if (!reference) {
    const studio = id === "bright" ? BRIGHT_STUDIO : STUDIOS[id];
    reference = sharp(Buffer.from(svgOf(studio))).jpeg({ quality: 92 }).toBuffer().then((bytes) => new Uint8Array(bytes));
    references.set(id, reference);
  }
  return reference;
}

// The portrait step's words for a studio, in the same frame as the white studio's.
export function studioPrompt(base: string, id: Drawn): string {
  return `${base} Use ${(id === "bright" ? BRIGHT_STUDIO : STUDIOS[id]).words}, the wall curving continuously into the floor, soft diffused lighting and subtle natural contact shadows. No hard horizon, visible corners, props, furniture, text or frames. Use background_reference for the empty studio setting. Match the product's colour, fabric, details and shape.`;
}
