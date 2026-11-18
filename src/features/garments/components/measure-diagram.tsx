"use client";

import { MEASUREMENT_FIELDS, type MeasurementKey } from "@/features/garments/measurements";
import styles from "@/features/garments/components/measure-diagram.module.css";

// Where each flat size is measured, drawn on a coat (tops and outerwear; a sleeveless piece without
// its sleeves). The size being typed is drawn dark and the rest fade, so the line to measure is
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

const MARKS: readonly Mark[] = [
  { key: "shoulder", from: [128, 34], to: [212, 34], label: [170, 16] },
  { key: "chest", from: [121, 112], to: [219, 112], label: [170, 128] },
  { key: "length", from: [170, 44], to: [170, 286], label: [170, 236] },
  { key: "sleeve", from: [219, 44], to: [279, 196], label: [296, 112] },
];

export function MeasureDiagram({ sleeveless = false, active, values, fieldId }: {
  readonly sleeveless?: boolean;
  readonly active: MeasurementKey | null;
  readonly values: Readonly<Record<string, string>>;
  // The id of a size's field, to move to it when its label is pressed.
  readonly fieldId: (key: MeasurementKey) => string;
}) {
  const marks = MARKS.filter((mark) => !(sleeveless && mark.key === "sleeve"));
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
        {sleeveless ? (
          <path d="M150,36 L128,42 Q124,78 121,106 L118,286 Q170,292 222,286 L219,106 Q216,78 212,42 L190,36" />
        ) : (
          <>
            <path d="M150,36 L128,42 L68,194 L88,204 L121,108 L118,286 Q170,292 222,286 L219,108 L252,204 L272,194 L212,42 L190,36" />
            {/* Cuffs. */}
            <path d="M73,182 L93,192 M267,182 L247,192" />
          </>
        )}
        {/* Collar and front. */}
        <path d="M150,36 Q170,30 190,36 L182,58 L170,48 L158,58 Z M170,48 L170,286" />
        {/* Pockets. */}
        <path d="M136,170 L146,168 L148,206 L138,208 Z M204,170 L194,168 L192,206 L202,208 Z" />
      </g>
      {marks.map((mark) => {
        const value = values[mark.key]?.trim();
        const text = `${MEASUREMENT_FIELDS[mark.key].label.replace(", flat", "")}${value ? ` ${value} cm` : ""}`;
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
