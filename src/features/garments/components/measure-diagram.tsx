"use client";

import { type MeasurementKey, type SizeKind, type DrawingCut } from "@/features/garments/measurements";
import { useMessages } from "@/i18n/client";
import styles from "@/features/garments/components/measure-diagram.module.css";

// Where each flat size is measured, drawn in detail on a shirt (tops), a coat, blazer or jacket (outerwear), a tank top or a waistcoat (sleeveless),
// a dress, trousers, shorts or a skirt laid flat. The size being typed is drawn dark and the rest fade, so the line to measure is
// unmistakable; a filled size shows its number on its label. Pressing a label moves to its field.

type Point = readonly [number, number];

// An arrow with a head at each end, drawn as lines so it takes its colour from its state.
function Arrow({ from, to }: { readonly from: Point; readonly to: Point }) {
  const [x1, y1] = from;
  const [x2, y2] = to;
  const length = Math.hypot(x2 - x1, y2 - y1);
  const ux = (x2 - x1) / length;
  const uy = (y2 - y1) / length;
  const head = (x: number, y: number, dir: 1 | -1) => {
    const bx = x - dir * ux * 7;
    const by = y - dir * uy * 7;
    return `M${bx - uy * 4},${by + ux * 4} L${x},${y} L${bx + uy * 4},${by - ux * 4}`;
  };
  return <path d={`M${x1},${y1} L${x2},${y2} ${head(x2, y2, 1)} ${head(x1, y1, -1)}`} />;
}

interface Mark {
  readonly key: MeasurementKey;
  readonly from: Point;
  readonly to: Point;
  // The label's centre: beside the garment, so it never covers the drawing or another arrow.
  readonly label: Point;
  // Where a dashed line from the label meets its arrow; none when the label sits right by it.
  readonly leader?: Point;
}

// A coat laid flat (420 x 330), after the measuring charts of Japanese shops: shirt collar, a fly
// front, set-in sleeves with buttoned cuffs, slanted pockets and a curved hem.
// A shirt (tops) is the same shape, hip length, with a shirt-tail hem. Sleeveless: a tank top (tops) or a
// waistcoat (outerwear).
// The length arrow ends at the back of the hem: 226 for a shirt or a sleeveless piece, 248 for a blazer,
// 212 for a jacket, 300 for a coat.
const topMarks = (hem: number, short: boolean): readonly Mark[] => [
  { key: "shoulder", from: [172, 26], to: [248, 26], label: [210, 11] },
  short
    ? { key: "sleeve", from: [262, 44], to: [288, 94], label: [318, 24] }
    : { key: "sleeve", from: [259, 46], to: [319, 164], label: [318, 24] },
  { key: "chest", from: [161, 134], to: [259, 134], label: [62, 112], leader: [161, 134] },
  { key: "length", from: [210, 38], to: [210, hem], label: [62, hem - 34], leader: [210, hem - 34] },
];


// Trousers: waistband with loops, a fly, slanted pockets, pleats into creases, turned-up hems.
const TROUSER_MARKS: readonly Mark[] = [
  { key: "waist", from: [150, 22], to: [270, 22], label: [210, 8] },
  { key: "rise", from: [228, 30], to: [228, 140], label: [356, 64], leader: [228, 84] },
  { key: "thigh", from: [149, 154], to: [209, 154], label: [70, 154], leader: [149, 154] },
  { key: "inseam", from: [220, 148], to: [225, 302], label: [356, 252], leader: [223, 252] },
  { key: "hem", from: [156, 318], to: [204, 318], label: [70, 318], leader: [156, 318] },
  { key: "total", from: [292, 30], to: [292, 306], label: [356, 186], leader: [292, 186] },
];

// An A-line skirt: a plain waistband, darts, soft folds, a stitched hem. Its kind is its length: the
// hem's side at y 128 (mini), 208 (midi, also a skirt of no kind) or 286 (maxi), the sides flaring as one.
const skirtHem = (cut: DrawingCut | null) => (cut === "mini-skirt" ? 128 : cut === "maxi-skirt" ? 286 : 208);
const skirtSide = (y: number) => Number((167 - (35 * (y - 44)) / 242).toFixed(1));
const skirtMarks = (h: number): readonly Mark[] => [
  { key: "waist", from: [168, 22], to: [252, 22], label: [210, 8] },
  { key: "total", from: [312, 30], to: [312, h + 6], label: [372, Math.round((30 + h) / 2)], leader: [312, Math.round((30 + h) / 2)] },
  { key: "hem", from: [skirtSide(h), h + 26], to: [420 - skirtSide(h), h + 26], label: [70, h + 26], leader: [skirtSide(h), h + 26] },
];

// Shorts: the trousers' top with short legs.
const SHORTS_MARKS: readonly Mark[] = [
  { key: "waist", from: [150, 22], to: [270, 22], label: [210, 8] },
  { key: "rise", from: [228, 30], to: [228, 140], label: [356, 64], leader: [228, 84] },
  { key: "thigh", from: [144, 154], to: [208, 154], label: [70, 154], leader: [144, 154] },
  { key: "inseam", from: [221, 148], to: [224, 202], label: [356, 186], leader: [223, 186] },
  { key: "hem", from: [141, 220], to: [204, 220], label: [70, 220], leader: [141, 220] },
  { key: "total", from: [296, 30], to: [296, 206], label: [356, 124], leader: [296, 124] },
];

// A dress fitted to a tied waist and flaring to the hem, without sleeves, with short ones (also a dress
// of no kind) or long ones.
type DressSleeves = "none" | "short" | "long";
const dressMarks = (sleeves: DressSleeves): readonly Mark[] => [
  { key: "shoulder", from: [172, 26], to: [248, 26], label: [210, 11] },
  ...(sleeves === "short" ? [{ key: "sleeve", from: [258, 44], to: [284, 94], label: [318, 24] } as const]
    : sleeves === "long" ? [{ key: "sleeve", from: [258, 46], to: [302, 194], label: [318, 24] } as const] : []),
  { key: "chest", from: [165, 124], to: [255, 124], label: [62, 140], leader: [165, 124] },
  { key: "length", from: [210, 38], to: [210, 306], label: [62, 262], leader: [210, 262] },
];

// The coat's right half drawn from its left one: x mirrored about the centre line.
const mirror = (d: string) => d.replace(/(-?\d+(?:\.\d+)?),(-?\d+(?:\.\d+)?)/g, (_, x: string, y: string) => `${420 - Number(x)},${y}`);

// The left sleeve's end (the right one mirrored). A coat's: the hem's stitching, a vent and three
// buttons beside it. A shirt's: a cuff band with its button, and the sleeve placket above it.
const COAT_CUFF_STITCH = "M114.3,165.6 L137.1,177.5";
const COAT_VENT = "M128.1,178.4 L140,155.3";
const COAT_CUFF_BUTTONS: readonly Point[] = [[127.2, 171.2], [130.4, 164.9], [133.6, 158.7]];
const SHIRT_CUFF = "M118,158 L141,170";
const SHIRT_PLACKET = "M134.1,166.4 L142.3,150.4";
const SHIRT_CUFF_BUTTON: Point = [126.5, 170];
const SLEEVE_SEAM = "M172,53 Q178,96 160,128";
const SHORT_SLEEVE_SEAM = "M172,53 Q176,94 160,128";
const SHORT_SLEEVE_STITCH = "M146,96.4 L164,108.4";

// Trousers' left half (the right one mirrored).
const LOOP = "M163,28 L163,48 M168,28 L168,48 M163,28 L168,28";
const SLANT_POCKET = "M176,44 Q166,70 145.7,86";
const SLANT_STITCH = "M181,44 Q171,74 145.5,92";
const SLANT_FACING = "M168,44 Q161,60 146.6,70";
const PLEAT = "M185,44 L184,64";
const CREASE = "M184,64 Q181,150 180,290";
const TURN_UP = "M155.3,292 L204.5,292";
const TURN_UP_FOLD = "M155.6,298 L204.3,298";

const SHORTS_HEM = "M141.3,200 L204.4,200";

// The skirt's left half: darts under the band; folds falling from below them to the hem.
const DART = "M184,44 L187,84 L190,44";
function skirtFolds(h: number): string {
  const outerTop = Math.max(92, 44 + 0.25 * (h - 44));
  const outerEnd = skirtSide(h) + 12;
  const innerTop = Math.max(96, 44 + 0.35 * (h - 44));
  const innerEnd = Number((196 - (10 * (h - 44)) / 242).toFixed(1));
  return `M180,${outerTop} Q${((180 + outerEnd) / 2 + 2).toFixed(1)},${((outerTop + h) / 2).toFixed(1)} ${outerEnd},${h + 1} `
    + `M196,${innerTop} Q${((196 + innerEnd) / 2 + 1).toFixed(1)},${((innerTop + h) / 2).toFixed(1)} ${innerEnd},${h + 5}`;
}

// A shirt collar in layers: the back of the collar and, inside it, the neckline; between the leaves
// the collar band's front closing at the top button; over it the two leaves folded down.
function Collar() {
  return (
    <>
      <path d="M188,41 Q210,33 232,41" />
      <path className={styles.fine} d="M196,47 Q210,42 224,47" />
      <path className={styles.fine} d="M196,47 L210,60 L224,47" />
      <path d="M188,41 L184,59 L205,70 L196,47 M232,41 L236,59 L215,70 L224,47" />
      <circle cx="210" cy="64" r="1.9" />
    </>
  );
}

// Without sleeves. Tops: a tank top, its scoop neck showing the back neckline behind, bound neck and
// armholes, a stitched hem. Outerwear: a waistcoat, a V front over the back's lined neck, buttons,
// welt pockets, darts and pointed fronts.
const TANK_BINDING = "M177,54 Q179,108 164,133";
const VEST_FACING = "M177,55 Q176,102 163,128";
const VEST_WELT = "M170,176 L192,174 L192,179 L170,181 Z";
const VEST_DART = "M186,158 L187,200";

function Sleeveless({ shirt }: { readonly shirt: boolean }) {
  if (shirt) {
    return (
      <>
        <path d="M186,50 L172,53 Q174,110 160,132 L158,222 Q210,230 262,222 L260,132 Q246,110 248,53 L234,50 Q210,100 186,50" />
        <path d="M186,50 Q210,60 234,50" />
        <path className={styles.fine} d={`M190,52 Q210,106 230,52 ${TANK_BINDING} ${mirror(TANK_BINDING)} M158.1,217 Q210,225 261.9,217`} />
      </>
    );
  }
  return (
    <>
      <path d="M186,50 L172,53 Q170,100 158,130 L158,194 L200,228 L208,224 L216,228 L262,194 L262,130 Q250,100 248,53 L234,50" />
      {/* The back's neckline and its lining inside the V; the fronts, the right one over the left. */}
      <path d="M186,50 Q210,42 234,50 M186,50 L209,140 M234,50 L208,152 L208,224" />
      <path className={styles.fine} d={`M193,55 Q210,49 227,55 ${VEST_FACING} ${mirror(VEST_FACING)} ${VEST_DART} ${mirror(VEST_DART)}`} />
      {[166, 186, 206].map((y) => <circle key={y} cx="213" cy={y} r="1.8" />)}
      {/* A chest welt pocket and two lower ones. */}
      <path d={`M228,100 L246,97 L246,102 L228,105 Z ${VEST_WELT} ${mirror(VEST_WELT)}`} />
    </>
  );
}

// The dress's left half where it is drawn twice.
const DRESS_SLEEVE_SEAM = "M172,53 Q176,92 165,116";
const DRESS_SLEEVE_STITCH = "M148.6,93.7 L165.2,103.4";
const DRESS_ARMHOLE_BINDING = "M176,55 Q175,96 168.5,114";
const DRESS_CUFF = "M128.1,187.3 L148.1,195.3";
const DRESS_DART = "M188,128 L190,164";
const DRESS_FOLD = "M184,190 Q172,244 158,300";
// From the shoulder round the sleeve (or the armhole) to the underarm, left side.
const DRESS_SLEEVE: Record<DressSleeves, string> = {
  none: "Q170,96 165,116",
  short: "L146,98 L163,108 L165,116",
  long: "L126,196 L146,204 L165,116",
};

// Round neck with the back neckline showing behind it and a facing inside; set-in sleeves (short ones
// hem-stitched, long ones ending in a buttoned cuff) or bound armholes; darts to a waist seam under a tie
// belt and its bow; soft folds; a hem stitched twice.
function Dress({ sleeves }: { readonly sleeves: DressSleeves }) {
  const left = DRESS_SLEEVE[sleeves];
  // The right side is the left mirrored and walked the other way, from the underarm back to the shoulder.
  const right = { none: "Q250,96 248,53", short: "L257,108 L274,98 L248,53", long: "L274,204 L294,196 L248,53" }[sleeves];
  return (
    <>
      <path d={`M188,48 L172,53 ${left} Q166,150 171,170 L128,296 Q210,312 292,296 L249,170 Q254,150 255,116 ${right} L232,48 Q210,82 188,48`} />
      <path d={`M188,48 Q210,56 232,48 ${sleeves === "none" ? "" : `${DRESS_SLEEVE_SEAM} ${mirror(DRESS_SLEEVE_SEAM)}`}`} />
      <path className={styles.fine} d={`M192,51 Q210,90 228,51 ${DRESS_DART} ${mirror(DRESS_DART)} ${
        sleeves === "short" ? `${DRESS_SLEEVE_STITCH} ${mirror(DRESS_SLEEVE_STITCH)}`
          : sleeves === "none" ? `${DRESS_ARMHOLE_BINDING} ${mirror(DRESS_ARMHOLE_BINDING)}` : ""}`} />
      {sleeves === "long" ? (
        <>
          <path d={`${DRESS_CUFF} ${mirror(DRESS_CUFF)}`} />
          <circle cx="137" cy="195.6" r="1.5" />
          <circle cx="283" cy="195.6" r="1.5" />
        </>
      ) : null}
      {/* The belt over the waist seam, its bow and two ends. */}
      <path d="M170.6,166 Q210,172 249.4,166 M171.6,177 Q210,183 248.4,177" />
      <path d="M210,175 Q196,163 193,175 Q196,187 210,175 Q224,163 227,175 Q224,187 210,175 M206,178 L199,204 M214,178 L221,204" />
      <circle cx="210" cy="175" r="2.4" />
      <path className={styles.fine} d={`${DRESS_FOLD} ${mirror(DRESS_FOLD)} M129.7,291 Q210,307 290.3,291 M131.3,286 Q210,302 288.7,286`} />
    </>
  );
}

// The top of trousers and shorts: waistband with its stitching, the end of its overlap, a button and
// belt loops; the fly's stitched J and the seam on to the crotch; slanted pockets with their stitching
// and the facing showing inside them.
function TrouserTop() {
  return (
    <>
      <path d="M150,30 L270,30 L271,44 L149,44 Z M216,30 L216,44" />
      <path className={styles.fine} d="M151,41 L269,41" />
      <circle cx="210" cy="37" r="2.6" />
      <path d={`${LOOP} ${mirror(LOOP)}`} />
      <path d="M210,44 L210,124 M198,44 L198,106 Q199,120 210,124" />
      <path className={styles.fine} d="M210,124 L210,140" />
      <path d={`${SLANT_POCKET} ${mirror(SLANT_POCKET)}`} />
      <path className={styles.fine} d={`${SLANT_STITCH} ${SLANT_FACING} ${mirror(SLANT_STITCH)} ${mirror(SLANT_FACING)}`} />
    </>
  );
}

// A blazer, hip length: a notched lapel in layers (the collar round the back, the lapels rolling from
// it to the top button, the back neckline inside the V), two buttons, fronts curving open below them,
// a chest welt pocket, flap pockets, darts, set-in sleeves with buttoned vents.
const BLAZER_BODY = "M186,50 L172,53 L112,170 L135,182 L160,128 L158,232 Q160,247 180,249 L192,249 Q206,244 210,194";
const BLAZER_LAPEL = "M188,41 L182,62 L189,66 L176,72 Q186,120 210,154";
const BLAZER_ROLL = "M196,47 L210,154 M182,62 L196,57";
const BLAZER_FLAP = "M165,194 L195,194 L194,205 L166,205 Z";
const BLAZER_DART = "M186,130 L187,192";

function Blazer() {
  return (
    <>
      <path d={`${BLAZER_BODY} ${mirror(BLAZER_BODY)} M210,154 L210,194`} />
      <path d={`${SLEEVE_SEAM} ${mirror(SLEEVE_SEAM)}`} />
      <path d="M188,41 Q210,33 232,41" />
      <path className={styles.fine} d={`M196,47 Q210,42 224,47 ${BLAZER_ROLL} ${mirror(BLAZER_ROLL)} ${BLAZER_DART} ${mirror(BLAZER_DART)}`} />
      <path d={`${BLAZER_LAPEL} ${mirror(BLAZER_LAPEL)}`} />
      {[168, 186].map((y) => <circle key={y} cx="214" cy={y} r="2.1" />)}
      <path d={`M238,118 L253,115 L253,120 L238,123 Z ${BLAZER_FLAP} ${mirror(BLAZER_FLAP)}`} />
      <CoatCuffs />
    </>
  );
}

// A jacket drawn as a bomber: a ribbed collar, cuffs and waistband gathering a full body and sleeves;
// a zip with its pull; slanted flap pockets; on the left sleeve a zipped pocket with pen slots.
const ribs = (count: number, from: [Point, Point], to: [Point, Point]) =>
  Array.from({ length: count }, (_, i) => {
    const t = (i + 1) / (count + 1);
    const at = ([a, b]: [Point, Point]) => `${(a[0] + (b[0] - a[0]) * t).toFixed(1)},${(a[1] + (b[1] - a[1]) * t).toFixed(1)}`;
    return `M${at(from)} L${at(to)}`;
  }).join(" ");
// Shoulder, a full sleeve gathered into its cuff, the underarm, a full body gathered into the band.
const BOMBER_BODY = "M186,50 L172,53 Q138,98 114,160 L118,161 L113,173 L131,182 L137,171 L140,173 Q150,150 160,128 Q152,168 163,196 L166,198 L166,212 L210,212";
const BOMBER_COLLAR = "M186,50 L188,34 Q199,31 210,31";
const BOMBER_POCKET = "M168,146 L175,144 L184,182 L177,184 Z";
const BOMBER_COLLAR_RIBS = ribs(5, [[188, 34], [210, 31]], [[186, 50], [210, 54]]);
const BOMBER_CUFF_RIBS = ribs(4, [[118, 161], [137, 171]], [[113, 173], [131, 182]]);
const BOMBER_BAND_RIBS = ribs(14, [[166, 198], [254, 198]], [[166, 212], [254, 212]]);

function Jacket() {
  return (
    <>
      <path d={`${BOMBER_BODY} ${mirror(BOMBER_BODY)}`} />
      <path d={`${SLEEVE_SEAM} ${mirror(SLEEVE_SEAM)} ${BOMBER_COLLAR} ${mirror(BOMBER_COLLAR)}`} />
      {/* The collar's seam to the body and the inside of the collar behind its front. */}
      <path className={styles.fine} d="M186,50 Q198,54 210,54 Q222,54 234,50 M192,38 Q210,34 228,38" />
      {/* The zip, its teeth either side and its pull. */}
      <path d="M210,31 L210,212" />
      <path className={styles.fine} d="M207.5,33 L207.5,210 M212.5,33 L212.5,210" />
      <path d="M207,38 L213,38 L212,50 L208,50 Z" />
      <path d={`${BOMBER_POCKET} ${mirror(BOMBER_POCKET)}`} />
      {/* The sleeve pocket: its zip and two pen slots. */}
      <path d="M268,88 L282,83 L290,106 L276,111 Z" />
      <path className={styles.fine} d="M269.5,92 L283.5,87 M277,96 L279.5,103 M281,95 L283.5,102" />
      {/* Ribbed collar, cuffs and waistband. */}
      <path d="M118,161 L137,171 M302,161 L283,171 M166,198 L254,198" />
      <path className={styles.fine} d={`${BOMBER_COLLAR_RIBS} ${mirror(BOMBER_COLLAR_RIBS)} ${BOMBER_CUFF_RIBS} ${mirror(BOMBER_CUFF_RIBS)} ${BOMBER_BAND_RIBS}`} />
    </>
  );
}

// A coat's sleeve ends: the hem's stitching, a vent and three buttons.
function CoatCuffs() {
  return (
    <>
      <path className={styles.fine} d={`${COAT_CUFF_STITCH} ${mirror(COAT_CUFF_STITCH)}`} />
      <path d={`${COAT_VENT} ${mirror(COAT_VENT)}`} />
      {COAT_CUFF_BUTTONS.flatMap(([x, y]) => [<circle key={`${x}l`} cx={x} cy={y} r="1.5" />, <circle key={`${x}r`} cx={420 - x} cy={y} r="1.5" />])}
    </>
  );
}

function Outline({ kind, shirt, cut }: { readonly kind: SizeKind; readonly shirt: boolean; readonly cut: DrawingCut | null }) {
  if (kind === "dress") return <Dress sleeves={cut === "long-sleeve" ? "long" : "short"} />;
  if (kind === "sleeveless-dress") return <Dress sleeves="none" />;
  if (kind === "top" && cut === "blazer") return <Blazer />;
  if (kind === "top" && cut === "jacket") return <Jacket />;
  if (kind === "shorts") {
    return (
      <>
        {/* Short legs, a little wider at the hem, each hem stitched. */}
        <path d="M149,44 Q144,90 146,110 L141,206 L204,206 L210,140 L216,206 L279,206 L274,110 Q276,90 271,44" />
        <TrouserTop />
        <path className={styles.fine} d={`${SHORTS_HEM} ${mirror(SHORTS_HEM)}`} />
      </>
    );
  }
  if (kind === "trousers") {
    return (
      <>
        {/* Legs, from the waistband round the outside and back up the inside to the crotch. */}
        <path d="M149,44 Q144,90 146,110 L156,306 L204,306 L210,140 L216,306 L264,306 L274,110 Q276,90 271,44" />
        <TrouserTop />
        {/* A pleat under the band running into the pressed crease. */}
        <path d={`${PLEAT} ${mirror(PLEAT)}`} />
        <path className={styles.fine} d={`${CREASE} ${mirror(CREASE)}`} />
        {/* Turn-ups: the cuff's top edge and the fold inside it. */}
        <path d={`${TURN_UP} ${mirror(TURN_UP)}`} />
        <path className={styles.fine} d={`${TURN_UP_FOLD} ${mirror(TURN_UP_FOLD)}`} />
      </>
    );
  }
  if (kind === "skirt") {
    const h = skirtHem(cut);
    const side = skirtSide(h);
    const stitch = (y: number) => `M${skirtSide(y)},${y} Q210,${y + 12} ${420 - skirtSide(y)},${y}`;
    return (
      <>
        <path d={`M167,44 L${side},${h} Q210,${h + 12} ${420 - side},${h} L253,44`} />
        {/* A plain waistband with its stitching (the zip is at the side, out of sight). */}
        <path d="M168,30 L252,30 L253,44 L167,44 Z" />
        <path className={styles.fine} d="M169,41 L251,41" />
        {/* Darts under the band, soft folds falling from them, a hem stitched twice. */}
        <path d={`${DART} ${mirror(DART)}`} />
        <path className={styles.fine} d={`${skirtFolds(h)} ${mirror(skirtFolds(h))} ${stitch(h - 10)} ${stitch(h - 14)}`} />
      </>
    );
  }
  if (kind === "sleeveless") return <Sleeveless shirt={shirt} />;
  // A shirt ends at the hip, its tails curving lower at the centre; a coat runs longer.
  const hem = shirt
    ? "L158,204 Q166,226 188,222 Q210,230 232,222 Q254,226 262,204"
    : "L156,296 Q210,306 264,296";
  const bottom = shirt ? 226 : 300;
  const pair = ([x, y]: Point) => [<circle key={`${x}l`} cx={x} cy={y} r="1.5" />, <circle key={`${x}r`} cx={420 - x} cy={y} r="1.5" />];
  // A short-sleeved shirt is the same shirt with its sleeves ending above the elbow, hem-stitched.
  const short = shirt && cut === "short-sleeve";
  const [leftSleeve, rightSleeve, seam] = short
    ? ["L144,100 L162,112 L160,128", "L260,128 L258,112 L276,100", SHORT_SLEEVE_SEAM]
    : ["L112,170 L135,182 L160,128", "L260,128 L285,182 L308,170", SLEEVE_SEAM];
  return (
    <>
      {/* Shoulders, sleeves and body in one line; the set-in sleeves' seams. */}
      <path d={`M186,50 L172,53 ${leftSleeve} ${hem} ${rightSleeve} L248,53 L234,50`} />
      <path d={`${seam} ${mirror(seam)}`} />
      {short ? (
        <path className={styles.fine} d={`${SHORT_SLEEVE_STITCH} ${mirror(SHORT_SLEEVE_STITCH)}`} />
      ) : shirt ? (
        <>
          <path d={`${SHIRT_CUFF} ${mirror(SHIRT_CUFF)}`} />
          <path className={styles.fine} d={`${SHIRT_PLACKET} ${mirror(SHIRT_PLACKET)}`} />
          {pair(SHIRT_CUFF_BUTTON)}
        </>
      ) : (
        <CoatCuffs />
      )}
      <Collar />
      {/* The front placket down to the hem. */}
      <path className={styles.fine} d={`M205,70 L205,${bottom} M215,70 L215,${bottom}`} />
      {shirt ? (
        <>
          {/* Yoke seam, a chest pocket, a row of buttons. */}
          <path className={styles.fine} d="M174,68 Q210,76 246,68" />
          <path d="M226,104 L248,104 L248,132 L237,138 L226,132 Z" />
          {[92, 120, 148, 176, 204].map((y) => <circle key={y} cx="210" cy={y} r="1.8" />)}
        </>
      ) : (
        <>
          <circle cx="210" cy="82" r="2.2" />
          {/* Slanted pockets. */}
          <path d="M170,186 L178,184 L188,224 L180,226 Z M250,186 L242,184 L232,224 L240,226 Z" />
        </>
      )}
    </>
  );
}

const topHem = (kind: SizeKind, shirt: boolean, cut: DrawingCut | null) =>
  kind === "sleeveless" || shirt ? 226 : cut === "blazer" ? 248 : cut === "jacket" ? 212 : 300;

const marksOf = (kind: SizeKind, shirt: boolean, cut: DrawingCut | null): readonly Mark[] =>
  kind === "dress" ? dressMarks(cut === "long-sleeve" ? "long" : "short")
  : kind === "sleeveless-dress" ? dressMarks("none")
  : kind === "shorts" ? SHORTS_MARKS
  : kind === "trousers" ? TROUSER_MARKS
    : kind === "skirt" ? skirtMarks(skirtHem(cut))
      : topMarks(topHem(kind, shirt, cut), shirt && cut === "short-sleeve").filter((mark) => !(kind === "sleeveless" && mark.key === "sleeve"));

// The drawing's top and height for a kind: every garment ends at its arrows and labels, so the frame fits
// them and the drawing centres as it looks (owner, 2026-12-11). The scale stays one for every kind.
const FRAME_ROOM = 3;
function frameOf(marks: readonly Mark[]): { readonly top: number; readonly height: number } {
  const ys = marks.flatMap(({ from, to, label }) => [from[1], to[1], label[1] - 11, label[1] + 11]);
  const top = Math.min(...ys) - FRAME_ROOM;
  return { top, height: Math.max(...ys) + FRAME_ROOM - top };
}

export function MeasureDiagram({ kind, shirt = false, cut = null, active, values, fieldId }: {
  readonly kind: SizeKind;
  // A top drawn as a shirt (the Tops category) rather than a coat (Outerwear).
  readonly shirt?: boolean;
  // Outerwear drawn as a blazer or a jacket (its kind) rather than a coat.
  readonly cut?: DrawingCut | null;
  readonly active: MeasurementKey | null;
  readonly values: Readonly<Record<string, string>>;
  // The id of a size's field, to move to it when its label is pressed.
  readonly fieldId: (key: MeasurementKey) => string;
}) {
  const t = useMessages().closet.sizes;
  const marks = marksOf(kind, shirt, cut);
  const frame = frameOf(marks);
  // A size folded away (the record's "More sizes") is unfolded first.
  const focus = (key: MeasurementKey) => {
    const field = document.getElementById(fieldId(key));
    const folded = field?.closest("details");
    if (folded && !folded.open) folded.open = true;
    field?.focus();
  };
  return (
    <svg
      className={styles.diagram}
      viewBox={`0 ${frame.top} 420 ${frame.height}`}
      role="img"
      aria-label={t.whereToMeasure(marks.map((mark) => t.names[mark.key].label))}
      data-active={active ?? undefined}
    >
      {/* The garment, a plain line drawing. */}
      <g className={styles.garment}>
        <Outline kind={kind} shirt={shirt} cut={cut} />
      </g>
      {marks.map((mark) => {
        const value = values[mark.key]?.trim();
        // Short names on the drawing ("Total" for the total length), so a label stays clear of the garment.
        const name = mark.key === "total" ? t.total : t.names[mark.key].label;
        const text = `${name}${value ? ` ${value} cm` : ""}`;
        // A Chinese character is about twice as wide as a letter.
        const width = Array.from(text).reduce((sum, letter) => sum + (letter > "\u2e7f" ? 13 : 7), 22);
        const [cx, cy] = mark.label;
        // The dashed line leaves the label's side nearest its arrow.
        const leader = mark.leader
          ? `M${mark.leader[0] > cx ? cx + width / 2 : cx - width / 2},${cy} L${mark.leader[0]},${mark.leader[1]}`
          : null;
        return (
          <g
            key={mark.key}
            className={styles.mark}
            data-key={mark.key}
            data-on={active === mark.key ? "" : undefined}
            onPointerDown={(event) => {
              event.preventDefault();
              focus(mark.key);
            }}
          >
            {leader ? <path className={styles.leader} d={leader} /> : null}
            <Arrow from={mark.from} to={mark.to} />
            <rect x={cx - width / 2} y={cy - 11} width={width} height={22} rx={11} />
            <text x={cx} y={cy + 4.5}>{text}</text>
          </g>
        );
      })}
    </svg>
  );
}
