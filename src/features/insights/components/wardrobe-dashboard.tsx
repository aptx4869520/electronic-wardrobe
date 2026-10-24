"use client";

import Link from "next/link";
import { useMemo, useSyncExternalStore } from "react";
import { localDay } from "@/features/calendar/calendar-day";
import { formatPrice, GARMENT_CATEGORIES, styleLabel } from "@/features/garments/constants";
import { GARMENT_FILTER_LABELS } from "@/features/garments/filter";
import { GarmentImage } from "@/features/garments/components/garment-image";
import type { GarmentCategory } from "@/features/garments/types";
import { wardrobeStats, type ColorFamily, type PieceWear, type Share, type StatsGarment, type WornDay } from "@/features/insights/wardrobe-stats";
import styles from "@/features/insights/components/wardrobe-dashboard.module.css";

// Profile → Overview (ADR 0048): the wardrobe in numbers. Every card has the same frame (a small
// title, then a number, a ranked list or a chart); proportions are horizontal bars, and only the
// categories, a few parts of one whole, are a ring. Today is the member's own date, as on the calendar.
const subscribeNever = () => () => undefined;
const useToday = () => useSyncExternalStore(subscribeNever, () => localDay(), () => "");

const COLOR_LABELS: Record<ColorFamily, string> = {
  black: "Black", white: "White", grey: "Grey", blue: "Blue", brown: "Brown", green: "Green",
  red: "Red", pink: "Pink", yellow: "Yellow", purple: "Purple", other: "Other",
};
// A swatch beside each colour's name; the bars themselves stay in ink.
const COLOR_SWATCHES: Record<ColorFamily, string> = {
  black: "#111111", white: "#ffffff", grey: "#8c8c8c", blue: "#2f5d9e", brown: "#8a6440", green: "#4f7d3a",
  red: "#b3261e", pink: "#e08aa8", yellow: "#d9a500", purple: "#6b4fa0", other: "transparent",
};
// Categorical slots in the fixed order of the categories, so a category keeps its colour whatever is
// shown (validated: CVD and normal-vision separation pass; three slots sit under 3:1 on the surface,
// so every segment is named in the legend beside the ring).
const CATEGORY_COLORS: Record<GarmentCategory, string> = Object.fromEntries(
  GARMENT_CATEGORIES.map((category, index) => [category, ["#2a78d6", "#eb6834", "#1baf7a", "#eda100", "#e87ba4", "#008300", "#6250d6"][index]]),
) as Record<GarmentCategory, string>;

const percent = (share: number) => `${Math.round(share * 100)}%`;
const plural = (count: number, word: string) => `${count} ${word}${count === 1 ? "" : "s"}`;

export function WardrobeDashboard({ garments, days }: { readonly garments: readonly StatsGarment[]; readonly days: readonly WornDay[] }) {
  const today = useToday();
  const stats = useMemo(() => (today ? wardrobeStats(garments, days, today) : null), [garments, days, today]);
  if (!stats) return <div className={styles.dashboard} aria-busy="true" />;

  const wearsLogged = stats.loggedDays > 0;
  return (
    <div className={styles.dashboard}>
      {stats.summary.length > 0 ? (
        <p className={styles.summary}>
          Your wardrobe is mostly{" "}
          <strong>{stats.summary.map((word) => styleLabel(word)).join(" / ")}</strong>
        </p>
      ) : null}

      <dl className={styles.tiles}>
        <Tile label="Total items" value={String(stats.totalItems)} />
        <Tile
          label="Total value"
          value={stats.pricedItems > 0 ? formatPrice(stats.totalValue) : "—"}
          note={stats.pricedItems < stats.totalItems ? `${stats.pricedItems} of ${stats.totalItems} priced` : undefined}
        />
        {/* Before any wear is logged, the wear tiles say where wears come from instead of a banner
            across the page (owner, 2026-10-24). */}
        <Tile
          label="Worn this month"
          value={wearsLogged ? String(stats.wornThisMonth) : "—"}
          note={wearsLogged ? "pieces" : <Link href="/calendar" className={styles.tileLink}>Log wears on the calendar →</Link>}
        />
        <Tile label="Unused > 6 months" value={wearsLogged ? String(stats.unusedSixMonths) : "—"} note={wearsLogged ? "pieces" : "Once wears are logged"} />
      </dl>

      <div className={styles.cards}>
        {wearsLogged ? (
          <>
            <Card title="Most worn">
              <PieceList pieces={stats.mostWorn} detail={(piece) => plural(piece.wears, "wear")} />
            </Card>
            <Card title="Least worn">
              <PieceList pieces={stats.leastWorn} detail={(piece) => (piece.wears === 0 ? "Not worn yet" : plural(piece.wears, "wear"))} />
            </Card>
            <Card title="Cost per wear" note="Price ÷ wears, lowest first">
              {stats.costPerWear.length > 0 ? (
                <PieceList
                  pieces={stats.costPerWear.slice(0, 3)}
                  detail={(piece) => `${formatPrice((piece as typeof stats.costPerWear[number]).perWear)} · ${plural(piece.wears, "wear")}`}
                />
              ) : (
                <p className={styles.empty}>Add a price to a worn piece (in its record) to see what each wear cost.</p>
              )}
            </Card>
          </>
        ) : null}

        <Card title="Categories">
          <CategoryRing shares={stats.categories} />
        </Card>
        <Card title="Colors">
          <Bars
            shares={stats.colors}
            label={(key) => COLOR_LABELS[key]}
            swatch={(key) => COLOR_SWATCHES[key]}
            unit="piece"
          />
        </Card>
        <Card title="Brands" note={stats.brands.length === 0 ? undefined : "Of pieces with a brand"}>
          {stats.brands.length > 0 ? <Bars shares={stats.brands} label={(key) => key} unit="piece" /> : <p className={styles.empty}>No brands recorded yet.</p>}
        </Card>
        <Card title="Style" note={stats.styledItems > 0 ? `Of ${plural(stats.styledItems, "styled piece")}` : undefined}>
          {stats.styles.length > 0 ? (
            <Bars shares={stats.styles} label={(key) => styleLabel(key)} unit="piece" />
          ) : (
            <p className={styles.empty}>Give pieces a style in their record to see your style here.</p>
          )}
        </Card>
      </div>
    </div>
  );
}

function Tile({ label, value, note }: { readonly label: string; readonly value: string; readonly note?: React.ReactNode }) {
  return (
    <div className={styles.tile}>
      <dt>{label}</dt>
      <dd>
        {value}
        {note ? <small>{note}</small> : null}
      </dd>
    </div>
  );
}

function Card({ title, note, children }: { readonly title: string; readonly note?: string; readonly children: React.ReactNode }) {
  return (
    <section className={styles.card} aria-label={title}>
      <header>
        <h3>{title}</h3>
        {note ? <p>{note}</p> : null}
      </header>
      {children}
    </section>
  );
}

function PieceList({ pieces, detail }: { readonly pieces: readonly PieceWear[]; readonly detail: (piece: PieceWear) => string }) {
  return (
    <ol className={styles.pieces}>
      {pieces.map((piece) => (
        <li key={piece.garment.id}>
          <Link href={`/closet?item=${encodeURIComponent(piece.garment.id)}`}>
            <span className={styles.thumb}><GarmentImage src={piece.garment.imageUrl} alt="" fill sizes="44px" /></span>
            <span className={styles.pieceName}>{piece.garment.name}</span>
            <span className={styles.pieceDetail}>{detail(piece)}</span>
          </Link>
        </li>
      ))}
    </ol>
  );
}

// Proportions as thin ink bars, longest first, each named and labelled with its share; its count on hover.
function Bars<Key extends string>({ shares, label, swatch, unit }: {
  readonly shares: readonly Share<Key>[];
  readonly label: (key: Key) => string;
  readonly swatch?: (key: Key) => string;
  readonly unit: string;
}) {
  const largest = Math.max(...shares.map((share) => share.share), 0.0001);
  return (
    <ul className={styles.bars}>
      {shares.map((share) => (
        <li key={share.key} tabIndex={0} aria-label={`${label(share.key)}: ${plural(share.count, unit)}, ${percent(share.share)}`}>
          <span className={styles.barName}>
            {swatch ? <span className={styles.swatch} style={{ background: swatch(share.key) }} aria-hidden="true" /> : null}
            {label(share.key)}
          </span>
          <span className={styles.barTrack} aria-hidden="true">
            <span className={styles.barFill} style={{ width: `${(share.share / largest) * 100}%` }} />
          </span>
          <span className={styles.barValue} aria-hidden="true">{percent(share.share)}</span>
          <span className={styles.tip} role="tooltip">{plural(share.count, unit)}</span>
        </li>
      ))}
    </ul>
  );
}

// The categories as a ring: one segment each, a surface gap between them, every one named beside it.
function CategoryRing({ shares }: { readonly shares: readonly Share<GarmentCategory>[] }) {
  if (shares.length === 0) return <p className={styles.empty}>No pieces yet.</p>;
  const radius = 42;
  const circumference = 2 * Math.PI * radius;
  const gap = shares.length > 1 ? 2.5 : 0;
  // Where each segment starts: the shares before it, around the ring.
  const starts = shares.map((_, index) => shares.slice(0, index).reduce((sum, share) => sum + share.share, 0) * circumference);
  return (
    <div className={styles.ring}>
      <div className={styles.ringBody}>
        <svg viewBox="0 0 100 100" role="img" aria-label={shares.map((share) => `${GARMENT_FILTER_LABELS[share.key]} ${percent(share.share)}`).join(", ")}>
          {shares.map((share, index) => {
            const length = Math.max(share.share * circumference - gap, 0.5);
            return (
              <circle
                key={share.key}
                cx="50"
                cy="50"
                r={radius}
                fill="none"
                stroke={CATEGORY_COLORS[share.key]}
                strokeWidth="12"
                strokeDasharray={`${length} ${circumference - length}`}
                strokeDashoffset={-starts[index]}
                transform="rotate(-90 50 50)"
              >
                <title>{`${GARMENT_FILTER_LABELS[share.key]}: ${plural(share.count, "piece")} (${percent(share.share)})`}</title>
              </circle>
            );
          })}
        </svg>
        <ul className={styles.legend}>
          {shares.map((share) => (
            <li key={share.key}>
              <span className={styles.swatch} style={{ background: CATEGORY_COLORS[share.key] }} aria-hidden="true" />
              <span>{GARMENT_FILTER_LABELS[share.key]}</span>
              <span className={styles.barValue}>{percent(share.share)}</span>
            </li>
          ))}
        </ul>
      </div>
    </div>
  );
}
