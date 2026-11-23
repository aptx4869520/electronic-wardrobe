"use client";

import { useEffect, useRef, useState, type PointerEvent as ReactPointerEvent, type ReactNode, type RefObject } from "react";
import { useMessages } from "@/i18n/client";
import styles from "@/features/insights/components/charts.module.css";

// The dashboard's charts (owner, 2026-11-22), drawn as SVG at the card's measured width so text keeps
// its size and nothing is squeezed. Each has a hover (or focus) tooltip and plays a short entrance once
// it scrolls into view. Marks follow the dataviz specs: 2px lines, columns at most 24px with a 4px
// rounded end, a 2px surface gap between touching fills, hairline grid, text in text colours only.

// ---------- shared ----------

function useMeasure<T extends HTMLElement>(): [RefObject<T | null>, number, boolean] {
  const ref = useRef<T>(null);
  const [width, setWidth] = useState(0);
  const [seen, setSeen] = useState(false);
  useEffect(() => {
    const element = ref.current;
    if (!element) return;
    const size = new ResizeObserver(([entry]) => setWidth(Math.floor(entry.contentRect.width)));
    size.observe(element);
    const view = new IntersectionObserver(([entry]) => {
      if (entry.isIntersecting) {
        setSeen(true);
        view.disconnect();
      }
    }, { threshold: 0.25 });
    view.observe(element);
    return () => {
      size.disconnect();
      view.disconnect();
    };
  }, []);
  return [ref, width, seen];
}

export interface Tip {
  readonly x: number;
  readonly y: number;
  readonly title: string;
  readonly lines: readonly string[];
  // Open below the point instead of above it; by default only near the top of the card.
  readonly below?: boolean;
}

function Tooltip({ tip, width }: { readonly tip: Tip | null; readonly width: number }) {
  if (!tip) return null;
  // Kept inside the card: it flips below the point near the top and slides in from the edges.
  const left = Math.min(Math.max(tip.x, 70), Math.max(width - 70, 70));
  return (
    <div className={styles.tooltip} style={{ left, top: tip.y }} data-below={(tip.below ?? tip.y < 56) || undefined} role="status">
      <strong>{tip.title}</strong>
      {tip.lines.map((line) => <span key={line}>{line}</span>)}
    </div>
  );
}

function niceMax(value: number): number {
  if (value <= 0) return 1;
  const power = 10 ** Math.floor(Math.log10(value));
  const step = [1, 2, 2.5, 5, 10].find((candidate) => candidate * power >= value) ?? 10;
  return step * power;
}

export const compact = (value: number) =>
  value >= 1_000_000 ? `${+(value / 1_000_000).toFixed(1)}M` : value >= 10_000 ? `${+(value / 1000).toFixed(1)}K` : value.toLocaleString("en-US");

// A column or bar path: square at the baseline, a 4px rounded data end.
function columnPath(x: number, y: number, width: number, height: number): string {
  const r = Math.min(4, width / 2, height);
  if (height <= 0) return "";
  return `M${x},${y + height}V${y + r}Q${x},${y} ${x + r},${y}H${x + width - r}Q${x + width},${y} ${x + width},${y + r}V${y + height}Z`;
}

function Frame({ children, height, measureRef, tip, width, label }: {
  readonly children: ReactNode;
  readonly height: number;
  readonly measureRef: RefObject<HTMLDivElement | null>;
  readonly tip: Tip | null;
  readonly width: number;
  readonly label: string;
}) {
  return (
    <div ref={measureRef} className={styles.frame} style={{ height }}>
      {width > 0 ? children : null}
      <Tooltip tip={tip} width={width} />
      <span className={styles.srOnly}>{label}</span>
    </div>
  );
}

// ---------- line with an area wash: growth over time ----------

export interface SeriesPoint {
  readonly label: string; // shown on the x axis
  readonly value: number;
  readonly title: string; // tooltip heading
  readonly lines: readonly string[];
}

export function AreaChart({ points, format = compact, label, height = 190 }: {
  readonly points: readonly SeriesPoint[];
  readonly format?: (value: number) => string;
  readonly label: string;
  readonly height?: number;
}) {
  const [ref, width, seen] = useMeasure<HTMLDivElement>();
  const [active, setActive] = useState<number | null>(null);
  const pad = { left: 36, right: 10, top: 12, bottom: 24 };
  const plotW = Math.max(width - pad.left - pad.right, 10);
  const plotH = height - pad.top - pad.bottom;
  const max = niceMax(Math.max(...points.map((point) => point.value), 0));
  const x = (index: number) => pad.left + (points.length > 1 ? (index / (points.length - 1)) * plotW : plotW / 2);
  const y = (value: number) => pad.top + plotH - (value / max) * plotH;
  const line = points.map((point, index) => `${index === 0 ? "M" : "L"}${x(index)},${y(point.value)}`).join("");
  const area = `${line}L${x(points.length - 1)},${pad.top + plotH}L${x(0)},${pad.top + plotH}Z`;
  const ticks = [0, max / 2, max];
  const every = Math.max(1, Math.ceil(points.length / Math.max(Math.floor(plotW / 56), 1)));

  function move(event: ReactPointerEvent<SVGRectElement>) {
    const box = event.currentTarget.getBoundingClientRect();
    const ratio = (event.clientX - box.left) / box.width;
    setActive(Math.round(ratio * (points.length - 1)));
  }

  const point = active === null ? null : points[active];
  return (
    <Frame measureRef={ref} height={height} width={width} label={label}
      tip={point && active !== null ? { x: x(active), y: y(point.value) - 10, title: point.title, lines: point.lines } : null}>
      <svg width={width} height={height} className={styles.svg} data-seen={seen || undefined} aria-hidden="true">
        {ticks.map((tick) => (
          <g key={tick}>
            <line x1={pad.left} x2={width - pad.right} y1={y(tick)} y2={y(tick)} className={styles.grid} />
            <text x={pad.left - 8} y={y(tick)} className={styles.axisText} textAnchor="end" dominantBaseline="middle">{format(tick)}</text>
          </g>
        ))}
        {points.map((entry, index) => (index % every === 0 || index === points.length - 1 ? (
          <text key={entry.label + index} x={x(index)} y={height - 6} className={styles.axisText} textAnchor="middle">{entry.label}</text>
        ) : null))}
        <path d={area} className={styles.area} />
        <path d={line} className={styles.line} pathLength={1} />
        {point && active !== null ? (
          <g>
            <line x1={x(active)} x2={x(active)} y1={pad.top} y2={pad.top + plotH} className={styles.crosshair} />
            <circle cx={x(active)} cy={y(point.value)} r={5} className={styles.dot} />
            <circle cx={x(active)} cy={y(point.value)} r={5} className={styles.pulse} />
          </g>
        ) : (
          <circle cx={x(points.length - 1)} cy={y(points.at(-1)?.value ?? 0)} r={4.5} className={styles.dot} />
        )}
        <rect x={pad.left} y={pad.top} width={plotW} height={plotH} fill="transparent" onPointerMove={move} onPointerLeave={() => setActive(null)} />
      </svg>
    </Frame>
  );
}

// A tiny line for a stat tile: the shape only, no axes.
export function Sparkline({ values }: { readonly values: readonly number[] }) {
  const [ref, width, seen] = useMeasure<HTMLDivElement>();
  const height = 28;
  const max = Math.max(...values, 1);
  const min = Math.min(...values, 0);
  const x = (index: number) => (values.length > 1 ? (index / (values.length - 1)) * (width - 6) + 3 : width / 2);
  const y = (value: number) => 3 + (height - 6) * (1 - (value - min) / Math.max(max - min, 1));
  const line = values.map((value, index) => `${index === 0 ? "M" : "L"}${x(index)},${y(value)}`).join("");
  return (
    <div ref={ref} className={styles.spark} aria-hidden="true">
      {width > 0 ? (
        <svg width={width} height={height} className={styles.svg} data-seen={seen || undefined}>
          <path d={line} className={styles.sparkLine} pathLength={1} />
          <circle cx={x(values.length - 1)} cy={y(values.at(-1) ?? 0)} r={3} className={styles.dot} />
        </svg>
      ) : null}
    </div>
  );
}

// ---------- columns: amounts per month, counts per bucket ----------

export interface Column {
  readonly label: string;
  readonly value: number;
  readonly title: string;
  readonly lines: readonly string[];
}

export function ColumnChart({ columns, format = compact, label, height = 190, emphasis }: {
  readonly columns: readonly Column[];
  readonly format?: (value: number) => string;
  readonly label: string;
  readonly height?: number;
  // An index drawn in the accent (this month); the rest stay in ink.
  readonly emphasis?: number;
}) {
  const [ref, width, seen] = useMeasure<HTMLDivElement>();
  const [active, setActive] = useState<number | null>(null);
  const pad = { left: 36, right: 6, top: 14, bottom: 24 };
  const plotW = Math.max(width - pad.left - pad.right, 10);
  const plotH = height - pad.top - pad.bottom;
  const max = niceMax(Math.max(...columns.map((column) => column.value), 0));
  const band = plotW / Math.max(columns.length, 1);
  const barW = Math.min(24, band * 0.62);
  const y = (value: number) => pad.top + plotH - (value / max) * plotH;
  const every = Math.max(1, Math.ceil(columns.length / Math.max(Math.floor(plotW / 40), 1)));
  const column = active === null ? null : columns[active];
  return (
    <Frame measureRef={ref} height={height} width={width} label={label}
      tip={column && active !== null ? { x: pad.left + band * active + band / 2, y: y(column.value) - 8, title: column.title, lines: column.lines } : null}>
      <svg width={width} height={height} className={styles.svg} data-seen={seen || undefined} aria-hidden="true">
        {[0, max / 2, max].map((tick) => (
          <g key={tick}>
            <line x1={pad.left} x2={width - pad.right} y1={y(tick)} y2={y(tick)} className={styles.grid} />
            <text x={pad.left - 8} y={y(tick)} className={styles.axisText} textAnchor="end" dominantBaseline="middle">{format(tick)}</text>
          </g>
        ))}
        {columns.map((entry, index) => {
          const cx = pad.left + band * index + band / 2;
          const top = y(entry.value);
          return (
            <g key={entry.label + index} onPointerEnter={() => setActive(index)} onPointerLeave={() => setActive(null)}>
              <rect x={pad.left + band * index} y={pad.top} width={band} height={plotH} fill="transparent" />
              <path
                d={columnPath(cx - barW / 2, top, barW, pad.top + plotH - top)}
                className={styles.column}
                data-emphasis={index === emphasis || undefined}
                data-dim={active !== null && active !== index ? true : undefined}
                style={{ animationDelay: `${index * 35}ms` }}
              />
              {index % every === 0 || index === columns.length - 1 ? (
                <text x={cx} y={height - 6} className={styles.axisText} textAnchor="middle">{entry.label}</text>
              ) : null}
            </g>
          );
        })}
      </svg>
    </Frame>
  );
}

// ---------- two series side by side: share owned vs share worn ----------

export interface Pair {
  readonly label: string;
  readonly a: number;
  readonly b: number;
}

export const PAIR_COLORS = ["#2a78d6", "#eb6834"] as const;

export function GroupedColumns({ pairs, names, label, height = 210 }: {
  readonly pairs: readonly Pair[];
  readonly names: readonly [string, string];
  readonly label: string;
  readonly height?: number;
}) {
  const [ref, width, seen] = useMeasure<HTMLDivElement>();
  const [active, setActive] = useState<number | null>(null);
  const pad = { left: 36, right: 6, top: 14, bottom: 40 };
  const plotW = Math.max(width - pad.left - pad.right, 10);
  const plotH = height - pad.top - pad.bottom;
  const max = niceMax(Math.max(...pairs.flatMap((pair) => [pair.a, pair.b]), 0));
  const band = plotW / Math.max(pairs.length, 1);
  const barW = Math.min(20, (band - 10) / 2);
  const y = (value: number) => pad.top + plotH - (value / max) * plotH;
  const pct = (value: number) => `${Math.round(value * 100)}%`;
  const pair = active === null ? null : pairs[active];
  return (
    <div className={styles.withLegend}>
      <ul className={styles.legend}>
        {names.map((name, index) => (
          <li key={name}><span className={styles.key} style={{ background: PAIR_COLORS[index] }} />{name}</li>
        ))}
      </ul>
      <Frame measureRef={ref} height={height} width={width} label={label}
        tip={pair && active !== null ? { x: pad.left + band * active + band / 2, y: y(Math.max(pair.a, pair.b)) - 8, title: pair.label, lines: [`${names[0]}: ${pct(pair.a)}`, `${names[1]}: ${pct(pair.b)}`] } : null}>
        <svg width={width} height={height} className={styles.svg} data-seen={seen || undefined} aria-hidden="true">
          {[0, max / 2, max].map((tick) => (
            <g key={tick}>
              <line x1={pad.left} x2={width - pad.right} y1={y(tick)} y2={y(tick)} className={styles.grid} />
              <text x={pad.left - 8} y={y(tick)} className={styles.axisText} textAnchor="end" dominantBaseline="middle">{pct(tick)}</text>
            </g>
          ))}
          {pairs.map((entry, index) => {
            const cx = pad.left + band * index + band / 2;
            const dim = active !== null && active !== index ? true : undefined;
            return (
              <g key={entry.label} onPointerEnter={() => setActive(index)} onPointerLeave={() => setActive(null)}>
                <rect x={pad.left + band * index} y={pad.top} width={band} height={plotH} fill="transparent" />
                {[entry.a, entry.b].map((value, side) => {
                  const left = side === 0 ? cx - barW - 1 : cx + 1;
                  return (
                    <path key={side} d={columnPath(left, y(value), barW, pad.top + plotH - y(value))}
                      className={styles.column} data-dim={dim} style={{ fill: PAIR_COLORS[side], animationDelay: `${index * 45 + side * 25}ms` }} />
                  );
                })}
                {/* Category names may be long: up to two short lines under the pair, never squeezed. */}
                <text x={cx} y={pad.top + plotH + 16} className={styles.axisText} textAnchor="middle">
                  {entry.label.length > 9 && band < 80 ? `${entry.label.slice(0, 8)}…` : entry.label}
                </text>
              </g>
            );
          })}
        </svg>
      </Frame>
    </div>
  );
}

// ---------- treemap: parts of a whole by area ----------

export interface Tile {
  readonly key: string;
  readonly label: string;
  readonly value: number;
  readonly color: string;
  readonly lines: readonly string[];
}

interface Rect { readonly x: number; readonly y: number; readonly w: number; readonly h: number }

// Squarified treemap (Bruls et al.): rows that keep tiles as close to square as the values allow.
function squarify(values: readonly number[], box: Rect): Rect[] {
  const total = values.reduce((sum, value) => sum + value, 0);
  if (total <= 0 || values.length === 0) return [];
  const scale = (box.w * box.h) / total;
  const areas = values.map((value) => value * scale);
  const rects: Rect[] = [];
  let rest = { ...box };
  let start = 0;
  const worst = (row: readonly number[], side: number) => {
    const sum = row.reduce((a, b) => a + b, 0);
    return Math.max(...row.map((area) => Math.max((side * side * area) / (sum * sum), (sum * sum) / (side * side * area))));
  };
  while (start < areas.length) {
    const side = Math.min(rest.w, rest.h);
    let end = start + 1;
    while (end < areas.length && worst(areas.slice(start, end + 1), side) <= worst(areas.slice(start, end), side)) end += 1;
    const row = areas.slice(start, end);
    const sum = row.reduce((a, b) => a + b, 0);
    if (rest.w >= rest.h) {
      const w = sum / rest.h;
      let y = rest.y;
      for (const area of row) { rects.push({ x: rest.x, y, w, h: area / w }); y += area / w; }
      rest = { x: rest.x + w, y: rest.y, w: rest.w - w, h: rest.h };
    } else {
      const h = sum / rest.w;
      let x = rest.x;
      for (const area of row) { rects.push({ x, y: rest.y, w: area / h, h }); x += area / h; }
      rest = { x: rest.x, y: rest.y + h, w: rest.w, h: rest.h - h };
    }
    start = end;
  }
  return rects;
}

// White or near-black text on a fill, by the fill's luminance.
function inkOn(hex: string): string {
  const [r, g, b] = [1, 3, 5].map((at) => parseInt(hex.slice(at, at + 2), 16) / 255).map((c) => (c <= 0.03928 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4));
  return 0.2126 * r + 0.7152 * g + 0.0722 * b > 0.32 ? "#141414" : "#ffffff";
}

export function Treemap({ tiles, label, height = 220 }: { readonly tiles: readonly Tile[]; readonly label: string; readonly height?: number }) {
  const [ref, width, seen] = useMeasure<HTMLDivElement>();
  const [active, setActive] = useState<number | null>(null);
  const shown = tiles.filter((tile) => tile.value > 0);
  const rects = squarify(shown.map((tile) => tile.value), { x: 0, y: 0, w: width, h: height });
  const tile = active === null ? null : shown[active];
  const rect = active === null ? null : rects[active];
  return (
    <div className={styles.withLegend}>
      <Frame measureRef={ref} height={height} width={width} label={label}
        tip={tile && rect ? { x: rect.x + rect.w / 2, y: rect.y + 10, title: tile.label, lines: tile.lines } : null}>
        <svg width={width} height={height} className={styles.svg} data-seen={seen || undefined} aria-hidden="true">
          {rects.map((box, index) => {
            const entry = shown[index];
            // The 2px surface gap between tiles: each tile gives up 1px on every side.
            const inner = { x: box.x + 1, y: box.y + 1, w: Math.max(box.w - 2, 0), h: Math.max(box.h - 2, 0) };
            // A name goes inside only when it fits with room to spare; otherwise the legend and tooltip carry it.
            const fits = inner.w >= Math.max(entry.label.length * 7 + 20, 64) && inner.h >= 40;
            return (
              <g key={entry.key} onPointerEnter={() => setActive(index)} onPointerLeave={() => setActive(null)}
                className={styles.tile} data-dim={active !== null && active !== index ? true : undefined} style={{ animationDelay: `${index * 50}ms` }}>
                <rect x={inner.x} y={inner.y} width={inner.w} height={inner.h} rx={6} fill={entry.color} />
                {fits ? (
                  <>
                    <text x={inner.x + 10} y={inner.y + 18} fill={inkOn(entry.color)} className={styles.tileName}>{entry.label}</text>
                    <text x={inner.x + 10} y={inner.y + 34} fill={inkOn(entry.color)} className={styles.tileValue}>{entry.lines[0]}</text>
                  </>
                ) : null}
              </g>
            );
          })}
        </svg>
      </Frame>
      <ul className={styles.legend}>
        {shown.map((entry) => (
          <li key={entry.key}><span className={styles.key} style={{ background: entry.color }} />{entry.label}</li>
        ))}
      </ul>
    </div>
  );
}

// ---------- scatter: price against wears ----------

export interface Dot {
  readonly key: string;
  readonly x: number;
  readonly y: number;
  readonly color: string;
  readonly title: string;
  readonly lines: readonly string[];
}

export function Scatter({ dots, xName, yName, formatY = compact, label, height = 240, legend }: {
  readonly dots: readonly Dot[];
  readonly xName: string;
  readonly yName: string;
  readonly formatY?: (value: number) => string;
  readonly label: string;
  readonly height?: number;
  readonly legend: readonly { readonly label: string; readonly color: string }[];
}) {
  const t = useMessages().people.insights;
  const [ref, width, seen] = useMeasure<HTMLDivElement>();
  const [active, setActive] = useState<number | null>(null);
  const pad = { left: 44, right: 14, top: 22, bottom: 34 };
  const plotW = Math.max(width - pad.left - pad.right, 10);
  const plotH = height - pad.top - pad.bottom;
  // Wears are whole numbers: an even top, so the middle tick is whole too.
  const maxX = Math.max(Math.ceil(Math.max(...dots.map((dot) => dot.x), 0) / 2) * 2, 4);
  const maxY = niceMax(Math.max(...dots.map((dot) => dot.y), 0));
  const x = (value: number) => pad.left + (value / maxX) * plotW;
  const y = (value: number) => pad.top + plotH - (value / maxY) * plotH;
  const dot = active === null ? null : dots[active];
  const xTicks = [0, maxX / 2, maxX];
  return (
    <div className={styles.withLegend}>
      <ul className={styles.legend}>
        {legend.map((entry) => (
          <li key={entry.label}><span className={styles.keyDot} style={{ background: entry.color }} />{entry.label}</li>
        ))}
      </ul>
      <Frame measureRef={ref} height={height} width={width} label={label}
        tip={dot ? { x: x(dot.x), y: y(dot.y) - 12, title: dot.title, lines: dot.lines } : null}>
        <svg width={width} height={height} className={styles.svg} data-seen={seen || undefined} aria-hidden="true">
          {[0, maxY / 2, maxY].map((tick) => (
            <g key={`y${tick}`}>
              <line x1={pad.left} x2={width - pad.right} y1={y(tick)} y2={y(tick)} className={styles.grid} />
              <text x={pad.left - 8} y={y(tick)} className={styles.axisText} textAnchor="end" dominantBaseline="middle">{formatY(tick)}</text>
            </g>
          ))}
          {xTicks.map((tick) => (
            <text key={`x${tick}`} x={x(tick)} y={pad.top + plotH + 16} className={styles.axisText} textAnchor="middle">{Math.round(tick)}</text>
          ))}
          <text x={pad.left + plotW / 2} y={height - 2} className={styles.axisTitle} textAnchor="middle">{xName}</text>
          <text x={pad.left} y={10} className={styles.axisTitle}>{yName}</text>
          {/* The two corners worth a look, named quietly. */}
          <text x={pad.left + 8} y={pad.top + 12} className={styles.corner}>{t.corners.pricey}</text>
          <text x={width - pad.right - 8} y={pad.top + plotH - 8} className={styles.corner} textAnchor="end">{t.corners.value}</text>
          {dots.map((entry, index) => (
            <g key={entry.key} onPointerEnter={() => setActive(index)} onPointerLeave={() => setActive(null)}>
              <circle cx={x(entry.x)} cy={y(entry.y)} r={12} fill="transparent" />
              <circle cx={x(entry.x)} cy={y(entry.y)} r={5.5} fill={entry.color} className={styles.scatterDot}
                data-dim={active !== null && active !== index ? true : undefined} style={{ animationDelay: `${index * 30}ms` }} />
              {active === index ? <circle cx={x(entry.x)} cy={y(entry.y)} r={5.5} className={styles.pulse} style={{ stroke: entry.color }} /> : null}
            </g>
          ))}
        </svg>
      </Frame>
    </div>
  );
}

// ---------- donut: a few parts of one whole ----------

export function Donut({ parts, label }: { readonly parts: readonly Tile[]; readonly label: string }) {
  const t = useMessages().people.insights;
  const [ref, width, seen] = useMeasure<HTMLDivElement>();
  const [active, setActive] = useState<number | null>(null);
  const size = 132;
  const radius = 52;
  const circumference = 2 * Math.PI * radius;
  const total = parts.reduce((sum, part) => sum + part.value, 0);
  const gap = parts.length > 1 ? 3 : 0;
  // Where each segment starts around the ring: the shares before it.
  const starts = parts.map((_, index) => parts.slice(0, index).reduce((sum, entry) => sum + entry.value, 0) / Math.max(total, 1) * circumference);
  const part = active === null ? null : parts[active];
  return (
    <div className={styles.donutWrap}><div className={styles.donutBody}>
      <Frame measureRef={ref} height={size} width={width} label={label} tip={null}>
        <svg width={size} height={size} viewBox={`0 0 ${size} ${size}`} className={styles.svg} data-seen={seen || undefined} aria-hidden="true">
          {parts.map((entry, index) => {
            const length = Math.max((entry.value / Math.max(total, 1)) * circumference - gap, 0.5);
            const offset = starts[index];
            return (
              <circle key={entry.key} cx={size / 2} cy={size / 2} r={radius} fill="none" stroke={entry.color}
                strokeWidth={active === index ? 16 : 13} strokeDasharray={`${length} ${circumference - length}`} strokeDashoffset={-offset}
                transform={`rotate(-90 ${size / 2} ${size / 2})`} className={styles.ring}
                data-dim={active !== null && active !== index ? true : undefined}
                onPointerEnter={() => setActive(index)} onPointerLeave={() => setActive(null)} />
            );
          })}
          {/* The part pointed at is read in the centre, in place of the total (owner, 2026-11-22: a
              floating tip on a ring this small always covered it). */}
          <text x={size / 2} y={size / 2 - (part ? 10 : 4)} textAnchor="middle" className={styles.donutTotal}>{part ? part.value : total}</text>
          <text x={size / 2} y={size / 2 + (part ? 8 : 14)} textAnchor="middle" className={styles.axisText}>{part ? part.label : t.wardrobe.categories.centre}</text>
          {part ? (
            <text x={size / 2} y={size / 2 + 22} textAnchor="middle" className={styles.axisText}>
              {Math.round((part.value / Math.max(total, 1)) * 100)}%
            </text>
          ) : null}
        </svg>
      </Frame>
      <ul className={styles.donutLegend}>
        {parts.map((entry, index) => (
          <li key={entry.key} onPointerEnter={() => setActive(index)} onPointerLeave={() => setActive(null)} data-active={active === index || undefined}>
            <span className={styles.key} style={{ background: entry.color }} />
            <span className={styles.legendName}>{entry.label}</span>
            <span className={styles.legendValue}>{Math.round((entry.value / Math.max(total, 1)) * 100)}%</span>
          </li>
        ))}
      </ul>
    </div></div>
  );
}

// ---------- palette strip: the colours themselves, by share ----------

export function PaletteStrip({ parts, label }: { readonly parts: readonly Tile[]; readonly label: string }) {
  const t = useMessages().people.insights;
  const [active, setActive] = useState<number | null>(null);
  const total = parts.reduce((sum, part) => sum + part.value, 0);
  const part = active === null ? null : parts[active];
  return (
    <div className={styles.palette}>
      <div className={styles.strip} role="img" aria-label={label}>
        {parts.map((entry, index) => (
          <span key={entry.key} className={styles.stripPart}
            style={{ flexGrow: entry.value, background: entry.color, animationDelay: `${index * 60}ms` }}
            data-light={inkOn(entry.color === "transparent" ? "#ffffff" : entry.color) === "#141414" || undefined}
            data-dim={active !== null && active !== index ? true : undefined}
            onPointerEnter={() => setActive(index)} onPointerLeave={() => setActive(null)} />
        ))}
      </div>
      <p className={styles.stripNote} aria-hidden="true">
        {part ? <><strong>{part.label}</strong> · {part.lines.join(" · ")}</> : t.wardrobe.colours.hint}
      </p>
      <ul className={styles.paletteList}>
        {parts.map((entry, index) => (
          <li key={entry.key} onPointerEnter={() => setActive(index)} onPointerLeave={() => setActive(null)} data-active={active === index || undefined}>
            <span className={styles.swatch} style={{ background: entry.color }} />
            <span className={styles.legendName}>{entry.label}</span>
            <span className={styles.legendValue}>{Math.round((entry.value / Math.max(total, 1)) * 100)}%</span>
          </li>
        ))}
      </ul>
    </div>
  );
}

// ---------- ranked bars: the name on its own line, so a long brand is never cut ----------

export interface Ranked {
  readonly key: string;
  readonly label: string;
  readonly value: number; // 0..1 share
  readonly detail: string;
  readonly swatch?: string;
}

export function RankedBars({ items, label }: { readonly items: readonly Ranked[]; readonly label: string }) {
  const [ref, , seen] = useMeasure<HTMLDivElement>();
  const largest = Math.max(...items.map((item) => item.value), 0.0001);
  return (
    <div ref={ref}>
      <ul className={styles.ranked} aria-label={label} data-seen={seen || undefined}>
        {items.map((item, index) => (
          <li key={item.key} tabIndex={0}>
            <span className={styles.rankedHead}>
              <span className={styles.rankedName}>
                {item.swatch ? <span className={styles.swatch} style={{ background: item.swatch }} /> : null}
                {item.label}
              </span>
              <span className={styles.legendValue}>{Math.round(item.value * 100)}%</span>
            </span>
            <span className={styles.rankedTrack}>
              <span className={styles.rankedFill} style={{ width: `${(item.value / largest) * 100}%`, animationDelay: `${index * 50}ms` }} />
            </span>
            <span className={styles.rankedDetail}>{item.detail}</span>
          </li>
        ))}
      </ul>
    </div>
  );
}
