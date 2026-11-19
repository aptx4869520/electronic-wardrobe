"use client";

import { MEASUREMENT_FIELDS, type LayeringKind, type MeasurementKey } from "@/features/garments/measurements";
import styles from "@/features/garments/components/measure-diagram.module.css";

// Where each flat size is measured, drawn in detail on a coat (tops and outerwear; a sleeveless piece without
// its sleeves), trousers or a skirt laid flat. The size being typed is drawn dark and the rest fade, so the line to measure is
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
const TOP_MARKS: readonly Mark[] = [
  { key: "shoulder", from: [172, 26], to: [248, 26], label: [210, 11] },
  { key: "sleeve", from: [259, 46], to: [319, 164], label: [318, 24] },
  { key: "chest", from: [161, 134], to: [259, 134], label: [62, 112], leader: [161, 134] },
  { key: "length", from: [210, 40], to: [210, 300], label: [62, 258], leader: [210, 258] },
];

// Trousers: waistband with loops, fly, front pockets, creases, turned-up hems.
const TROUSER_MARKS: readonly Mark[] = [
  { key: "waist", from: [150, 22], to: [270, 22], label: [210, 8] },
  { key: "rise", from: [228, 30], to: [228, 140], label: [356, 64], leader: [228, 84] },
  { key: "thigh", from: [149, 154], to: [209, 154], label: [70, 154], leader: [149, 154] },
  { key: "inseam", from: [220, 148], to: [225, 302], label: [356, 252], leader: [223, 252] },
  { key: "hem", from: [156, 318], to: [204, 318], label: [70, 318], leader: [156, 318] },
  { key: "total", from: [292, 30], to: [292, 306], label: [356, 186], leader: [292, 186] },
];

// An A-line skirt: waistband with a button, darts, soft folds, a stitched hem.
const SKIRT_MARKS: readonly Mark[] = [
  { key: "waist", from: [168, 22], to: [252, 22], label: [210, 8] },
  { key: "total", from: [312, 30], to: [312, 290], label: [372, 160], leader: [312, 160] },
  { key: "hem", from: [132, 312], to: [288, 312], label: [70, 312], leader: [132, 312] },
];

// The coat's right half drawn from its left one: x mirrored about the centre line.
const mirror = (d: string) => d.replace(/(-?\d+(?:\.\d+)?),(-?\d+(?:\.\d+)?)/g, (_, x: string, y: string) => `${420 - Number(x)},${y}`);

const CUFF = "M118,158 L141,170 M124,166 L131,170";

function Outline({ kind }: { readonly kind: LayeringKind }) {
  if (kind === "trousers") {
    return (
      <>
        {/* Legs, from the waistband round the outside and back up the inside to the crotch. */}
        <path d="M149,44 Q144,90 146,110 L156,306 L204,306 L210,140 L216,306 L264,306 L274,110 Q276,90 271,44" />
        {/* Waistband, its button and belt loops. */}
        <path d="M150,30 L270,30 L271,44 L149,44 Z" />
        <circle cx="210" cy="37" r="2.6" />
        <path d="M163,28 L163,48 M168,28 L168,48 M252,28 L252,48 M257,28 L257,48 M163,28 L168,28 M252,28 L257,28" />
        {/* Fly stitching, front pockets, creases, turn-ups. */}
        <path d="M210,44 L210,124 M198,44 L198,106 Q199,120 210,124" />
        <path d="M151,54 Q170,60 177,44 M269,54 Q250,60 243,44" />
        <path className={styles.fine} d="M179,152 L180,298 M241,152 L240,298" />
        <path d="M156,296 L204,296 M216,296 L264,296" />
      </>
    );
  }
  if (kind === "skirt") {
    return (
      <>
        <path d="M167,44 L132,286 Q210,298 288,286 L253,44" />
        <path d="M168,30 L252,30 L253,44 L167,44 Z" />
        <circle cx="210" cy="37" r="2.6" />
        {/* Darts, folds and the hem's stitching. */}
        <path d="M186,44 L188,78 M234,44 L232,78" />
        <path className={styles.fine} d="M196,96 Q186,190 170,290 M224,96 Q234,190 250,290" />
        <path className={styles.fine} d="M134,276 Q210,288 286,276" />
      </>
    );
  }
  const sleeveless = kind === "sleeveless";
  return (
    <>
      {sleeveless ? (
        <path d="M190,44 L172,52 Q172,104 160,128 L156,296 Q210,306 264,296 L260,128 Q248,104 248,52 L230,44" />
      ) : (
        <>
          {/* Shoulders, sleeves and body in one line; the set-in sleeves' seams. */}
          <path d={`M190,44 L172,52 L112,170 L135,182 L160,128 L156,296 Q210,306 264,296 L260,128 L285,182 L308,170 L248,52 L230,44`} />
          <path d={`M172,52 Q178,96 160,128 ${mirror("M172,52 Q178,96 160,128")}`} />
          {/* Cuffs with a buttoned tab. */}
          <path d={`${CUFF} ${mirror(CUFF)}`} />
          <circle cx="133" cy="167" r="2" />
          <circle cx="287" cy="167" r="2" />
        </>
      )}
      {/* Shirt collar and the back neck. */}
      <path d="M190,44 Q210,38 230,44 L234,58 L214,72 L210,62 L206,72 L186,58 Z" />
      {/* Fly front: a narrow placket to the hem, one button at the top. */}
      <path className={styles.fine} d="M205,70 L205,300 M215,70 L215,300" />
      <circle cx="210" cy="80" r="2.4" />
      {/* Slanted pockets. */}
      <path d="M170,186 L178,184 L188,224 L180,226 Z M250,186 L242,184 L232,224 L240,226 Z" />
    </>
  );
}

const marksOf = (kind: LayeringKind): readonly Mark[] =>
  kind === "trousers" ? TROUSER_MARKS
    : kind === "skirt" ? SKIRT_MARKS
      : TOP_MARKS.filter((mark) => !(kind === "sleeveless" && mark.key === "sleeve"));

export function MeasureDiagram({ kind, active, values, fieldId }: {
  readonly kind: LayeringKind;
  readonly active: MeasurementKey | null;
  readonly values: Readonly<Record<string, string>>;
  // The id of a size's field, to move to it when its label is pressed.
  readonly fieldId: (key: MeasurementKey) => string;
}) {
  const marks = marksOf(kind);
  const focus = (key: MeasurementKey) => document.getElementById(fieldId(key))?.focus();
  return (
    <svg
      className={styles.diagram}
      viewBox="0 0 420 330"
      role="img"
      aria-label={`Where to measure: ${marks.map((mark) => MEASUREMENT_FIELDS[mark.key].label.toLowerCase()).join(", ")}`}
      data-active={active ?? undefined}
    >
      {/* The garment, a plain line drawing. */}
      <g className={styles.garment}>
        <Outline kind={kind} />
      </g>
      {marks.map((mark) => {
        const value = values[mark.key]?.trim();
        // Short names on the drawing ("Total" for the total length), so a label stays clear of the garment.
        const name = mark.key === "total" ? "Total" : MEASUREMENT_FIELDS[mark.key].label.replace(", flat", "");
        const text = `${name}${value ? ` ${value} cm` : ""}`;
        const width = text.length * 7 + 22;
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
