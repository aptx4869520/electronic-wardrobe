import sharp from "sharp";

// A fixed, empty 3:4 white cyclorama. Only the gentle floor falloff distinguishes wall/floor;
// no UI frame, person or hard horizon can be copied into the generated photograph.
const SVG = `<svg xmlns="http://www.w3.org/2000/svg" width="768" height="1024" viewBox="0 0 768 1024">
<defs><linearGradient id="cove" x1="0" y1="0" x2="0" y2="1">
<stop offset="0" stop-color="#ffffff"/><stop offset="0.58" stop-color="#fdfdfc"/>
<stop offset="0.77" stop-color="#f2f2f0"/><stop offset="0.9" stop-color="#fafaf9"/>
<stop offset="1" stop-color="#ffffff"/></linearGradient></defs>
<rect width="768" height="1024" fill="url(#cove)"/></svg>`;
let reference: Promise<Uint8Array> | undefined;
export function whiteStudioReference(): Promise<Uint8Array> {
  return reference ??= sharp(Buffer.from(SVG)).jpeg({ quality: 92 }).toBuffer().then(bytes => new Uint8Array(bytes));
}
