"use client";

import { MEASUREMENT_FIELDS, type LayeringKind, type MeasurementKey } from "@/features/garments/measurements";
import styles from "@/features/garments/components/measure-diagram.module.css";

// Where each flat size is measured, drawn on a coat (tops and outerwear; a sleeveless piece without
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
  // The label's centre, and where it is anchored.
  readonly label: Point;
}

// Each label sits on its own arrow (a width's just above it), never on another arrow.
const TOP_MARKS: readonly Mark[] = [
  { key: "shoulder", from: [128, 24], to: [212, 24], label: [170, 10] },
  { key: "chest", from: [121, 112], to: [219, 112], label: [198, 112] },
  { key: "length", from: [170, 33], to: [170, 288], label: [170, 236] },
  { key: "sleeve", from: [222, 37], to: [282, 189], label: [260, 112] },
];

// Trousers: the waistband across, rise from the crotch to the band's top, the thigh just under the
// crotch, the inseam down the inside leg, the hem across a cuff, the total down the outside.
const TROUSER_MARKS: readonly Mark[] = [
  { key: "waist", from: [120, 37], to: [240, 37], label: [180, 14] },
  { key: "rise", from: [208, 30], to: [208, 128], label: [208, 84] },
  { key: "thigh", from: [119, 142], to: [178, 142], label: [148, 142] },
  { key: "inseam", from: [191, 138], to: [197, 286], label: [194, 214] },
  { key: "hem", from: [126, 276], to: [170, 276], label: [148, 276] },
  { key: "total", from: [272, 30], to: [272, 290], label: [272, 176] },
];

const SKIRT_MARKS: readonly Mark[] = [
  { key: "waist", from: [130, 37], to: [230, 37], label: [180, 14] },
  { key: "total", from: [302, 30], to: [302, 272], label: [302, 150] },
  { key: "hem", from: [96, 292], to: [264, 292], label: [180, 292] },
];

function Outline({ kind }: { readonly kind: LayeringKind }) {
  if (kind === "trousers") {
    return (
      <>
        <path d="M120,30 L240,30 L244,100 L236,290 L188,290 L180,128 L172,290 L124,290 L116,100 Z" />
        {/* Waistband, fly and pockets. */}
        <path d="M120,44 L240,44 M180,44 L180,112 Q179,120 170,118 M121,56 Q140,62 146,44 M239,56 Q220,62 214,44" />
      </>
    );
  }
  if (kind === "skirt") {
    return (
      <>
        <path d="M130,30 L230,30 L232,44 L264,270 Q180,280 96,270 L128,44 Z" />
        {/* Waistband and two folds. */}
        <path d="M128,44 L232,44 M160,44 L146,273 M200,44 L214,273" />
      </>
    );
  }
  return (
    <>
      {kind === "sleeveless" ? (
        <path d="M150,36 L128,42 Q124,78 121,106 L118,286 Q170,292 222,286 L219,106 Q216,78 212,42 L190,36" />
      ) : (
        <>
          <path d="M150,36 L128,42 L68,194 L88,204 L121,108 L118,286 Q170,292 222,286 L219,108 L252,204 L272,194 L212,42 L190,36" />
          {/* Cuffs. */}
          <path d="M73,182 L93,192 M267,182 L247,192" />
        </>
      )}
      {/* Collar; no centre-front line, where the length arrow runs. */}
      <path d="M150,36 Q170,30 190,36 L182,58 L170,48 L158,58 Z" />
      {/* Pockets. */}
      <path d="M136,170 L146,168 L148,206 L138,208 Z M204,170 L194,168 L192,206 L202,208 Z" />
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
      viewBox="0 0 360 310"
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
        const width = text.length * 6.4 + 18;
        const [cx, cy] = mark.label;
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
            <Arrow from={mark.from} to={mark.to} />
            <rect x={cx - width / 2} y={cy - 10} width={width} height={20} rx={10} />
            <text x={cx} y={cy + 4}>{text}</text>
          </g>
        );
      })}
    </svg>
  );
}
