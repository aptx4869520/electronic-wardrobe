"use client";

import Link from "next/link";
import { useMemo, useSyncExternalStore } from "react";
import { localDay } from "@/features/calendar/calendar-day";
import { GARMENT_CATEGORIES, styleLabel } from "@/features/garments/constants";
import { useCurrencySymbol, usePrice } from "@/features/preferences/components/price-format";
import { GARMENT_FILTER_LABELS } from "@/features/garments/filter";
import { GarmentImage } from "@/features/garments/components/garment-image";
import type { GarmentCategory } from "@/features/garments/types";
import {
  AreaChart,
  ColumnChart,
  compact,
  Donut,
  GroupedColumns,
  PaletteStrip,
  RankedBars,
  Scatter,
  Sparkline,
  Treemap,
} from "@/features/insights/components/charts";
import { wardrobeInsights, type IdlePiece } from "@/features/insights/wardrobe-insights";
import { wardrobeStats, type ColorFamily, type PieceWear, type StatsGarment, type WornDay } from "@/features/insights/wardrobe-stats";
import styles from "@/features/insights/components/wardrobe-dashboard.module.css";

// Profile → Overview (ADR 0048, redesigned 2026-11-22 at the owner's request): the wardrobe read three
// ways. Money: what it cost, where the value sits, which pieces earn their price. Wardrobe: how it grew
// and what it is made of. Wearing: whether what is owned is what is worn. Each chart has a tooltip and
// plays a short entrance once; charts that need logged wears say where wears come from until then.
const subscribeNever = () => () => undefined;
const useToday = () => useSyncExternalStore(subscribeNever, () => localDay(), () => "");

const COLOR_LABELS: Record<ColorFamily, string> = {
  black: "Black", white: "White", grey: "Grey", blue: "Blue", brown: "Brown", green: "Green",
  red: "Red", pink: "Pink", yellow: "Yellow", purple: "Purple", other: "Other",
};
// The colours themselves, for the strip.
const COLOR_SWATCHES: Record<ColorFamily, string> = {
  black: "#111111", white: "#ffffff", grey: "#8c8c8c", blue: "#2f5d9e", brown: "#8a6440", green: "#4f7d3a",
  red: "#b3261e", pink: "#e08aa8", yellow: "#d9a500", purple: "#6b4fa0", other: "#c9c4ba",
};
// Categorical slots in the fixed order of the categories, so a category keeps its colour on every chart
// (validated: CVD and normal-vision separation pass; names always sit beside them in a legend).
const CATEGORY_COLORS: Record<GarmentCategory, string> = Object.fromEntries(
  GARMENT_CATEGORIES.map((category, index) => [category, ["#2a78d6", "#eb6834", "#1baf7a", "#eda100", "#e87ba4", "#008300", "#6250d6"][index]]),
) as Record<GarmentCategory, string>;

const MONTH_NAMES = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"];
const monthShort = (month: string) => MONTH_NAMES[Number(month.slice(5, 7)) - 1];
const monthLong = (month: string) => `${monthShort(month)} ${month.slice(0, 4)}`;
const percent = (share: number) => `${Math.round(share * 100)}%`;
const plural = (count: number, word: string) => `${count} ${word}${count === 1 ? "" : "s"}`;
export function WardrobeDashboard({ garments, days }: { readonly garments: readonly StatsGarment[]; readonly days: readonly WornDay[] }) {
  const today = useToday();
  // Prices in the wardrobe's currency; the charts' short amounts too ("US$1.2k").
  const formatPrice = usePrice();
  const symbol = useCurrencySymbol();
  const ntd = (value: number) => `${symbol}${compact(value)}`;
  const stats = useMemo(() => (today ? wardrobeStats(garments, days, today) : null), [garments, days, today]);
  const insights = useMemo(() => (today ? wardrobeInsights(garments, days, today) : null), [garments, days, today]);
  if (!stats || !insights) return <div className={styles.dashboard} aria-busy="true" />;

  const wearsLogged = stats.loggedDays > 0;
  const priced = stats.pricedItems > 0;
  const logWears = <Link href="/calendar" className={styles.tileLink}>Log wears on the calendar →</Link>;
  const categoryName = (category: GarmentCategory) => GARMENT_FILTER_LABELS[category];

  return (
    <div className={styles.dashboard}>
      {stats.summary.length > 0 ? (
        <p className={styles.summary}>
          Your wardrobe is mostly <strong>{stats.summary.map((word) => styleLabel(word)).join(" / ")}</strong>
        </p>
      ) : null}

      <dl className={styles.tiles}>
        <StatTile label="Pieces" value={String(stats.totalItems)} note={`${plural(insights.months.at(-1)?.added ?? 0, "piece")} added this month`}>
          <Sparkline values={insights.months.map((month) => month.total)} />
        </StatTile>
        <StatTile label="Wardrobe value" value={priced ? formatPrice(stats.totalValue) : "—"}
          note={priced ? `${stats.pricedItems} of ${stats.totalItems} priced` : "Add prices in each piece's record"}>
          <Sparkline values={insights.months.map((month) => month.spent)} />
        </StatTile>
        <StatTile label="Worn this month" value={wearsLogged ? String(stats.wornThisMonth) : "—"} note={wearsLogged ? "pieces" : logWears} />
        <StatTile label="Used in 90 days" value={insights.usedRecently === null ? "—" : percent(insights.usedRecently)}
          note={insights.usedRecently === null ? "Once wears are logged" : "of your pieces were worn"} />
      </dl>

      {/* ---------- Money ---------- */}
      <section className={styles.section} aria-labelledby="money-title">
        <h2 id="money-title" className={styles.sectionTitle}>Money</h2>
        <div className={styles.grid}>
          <Card title="Spending by month" note="What the pieces added each month cost" wide>
            {priced ? (
              <ColumnChart
                label="Spending by month"
                format={ntd}
                emphasis={insights.months.length - 1}
                columns={insights.months.map((month) => ({
                  label: monthShort(month.month),
                  value: month.spent,
                  title: monthLong(month.month),
                  lines: [formatPrice(month.spent), plural(month.added, "piece") + " added"],
                }))}
              />
            ) : <Empty>Add a price to pieces (in their record) to see what you spend each month.</Empty>}
          </Card>
          <Card title="Where the value sits" note="Area is the total price of each category" wide>
            {priced ? (
              <Treemap
                label="Wardrobe value by category"
                tiles={insights.categoryValues.filter((entry) => entry.value > 0).map((entry) => ({
                  key: entry.category,
                  label: categoryName(entry.category),
                  value: entry.value,
                  color: CATEGORY_COLORS[entry.category],
                  lines: [formatPrice(entry.value), `${percent(entry.value / Math.max(stats.totalValue, 1))} of the value · ${plural(entry.count, "piece")}`],
                }))}
              />
            ) : <Empty>Prices show here as areas, the most valuable categories largest.</Empty>}
          </Card>
          <Card title="Price against wears" note="Each dot is a piece with a price" wide>
            {priced && wearsLogged ? (
              <Scatter
                label="Price against wears for each priced piece"
                xName="Wears"
                yName="Price"
                formatY={ntd}
                legend={[...new Set(insights.pricedWears.map((entry) => entry.category))].map((category) => ({ label: categoryName(category), color: CATEGORY_COLORS[category] }))}
                dots={insights.pricedWears.map((entry) => ({
                  key: entry.id,
                  x: entry.wears,
                  y: entry.price,
                  color: CATEGORY_COLORS[entry.category],
                  title: entry.name,
                  lines: [formatPrice(entry.price), entry.wears > 0 ? `${plural(entry.wears, "wear")} · ${formatPrice(Math.round(entry.price / entry.wears))} a wear` : "Not worn yet"],
                }))}
              />
            ) : <Empty>{priced ? <>Once wears are logged, each priced piece shows here by price and wears. {logWears}</> : "Pieces with a price and some wears show here, so you can see which earn their price."}</Empty>}
          </Card>
          <Card title="Money at a glance">
            <dl className={styles.facts}>
              <Fact label="Average price" value={insights.averagePrice === null ? "—" : formatPrice(insights.averagePrice)} />
              <Fact label="Never worn" value={wearsLogged && insights.idlePriced > 0 ? formatPrice(insights.idleValue) : "—"}
                note={wearsLogged && insights.idlePriced > 0 ? `in ${plural(insights.idlePriced, "priced piece")}` : undefined} />
              <Fact label="Cheapest per wear" value={stats.costPerWear[0] ? formatPrice(stats.costPerWear[0].perWear) : "—"}
                note={stats.costPerWear[0]?.garment.name} />
            </dl>
          </Card>
          <Card title="Cost per wear" note="Price ÷ wears, lowest first">
            {stats.costPerWear.length > 0 ? (
              <PieceList pieces={stats.costPerWear.slice(0, 4)}
                detail={(piece) => `${formatPrice((piece as typeof stats.costPerWear[number]).perWear)} · ${plural(piece.wears, "wear")}`} />
            ) : <Empty>Add a price to a worn piece to see what each wear cost.</Empty>}
          </Card>
        </div>
      </section>

      {/* ---------- Wardrobe ---------- */}
      <section className={styles.section} aria-labelledby="wardrobe-title">
        <h2 id="wardrobe-title" className={styles.sectionTitle}>Wardrobe</h2>
        <div className={styles.grid}>
          <Card title="How it grew" note="Pieces owned at the end of each month" wide>
            <AreaChart
              label="Pieces owned over the last twelve months"
              format={(value) => String(Math.round(value))}
              points={insights.months.map((month) => ({
                label: monthShort(month.month),
                value: month.total,
                title: monthLong(month.month),
                lines: [plural(month.total, "piece"), month.added > 0 ? `+${month.added} added` : "None added"],
              }))}
            />
          </Card>
          <Card title="Categories">
            {stats.categories.length > 0 ? (
              <Donut
                label="Pieces by category"
                parts={stats.categories.map((share) => ({
                  key: share.key,
                  label: categoryName(share.key),
                  value: share.count,
                  color: CATEGORY_COLORS[share.key],
                  lines: [`${plural(share.count, "piece")} · ${percent(share.share)}`],
                }))}
              />
            ) : <Empty>No pieces yet.</Empty>}
          </Card>
          <Card title="Colours">
            {stats.colors.length > 0 ? (
              <PaletteStrip
                label={stats.colors.map((share) => `${COLOR_LABELS[share.key]} ${percent(share.share)}`).join(", ")}
                parts={stats.colors.map((share) => ({
                  key: share.key,
                  label: COLOR_LABELS[share.key],
                  value: share.count,
                  color: COLOR_SWATCHES[share.key],
                  lines: [plural(share.count, "piece"), percent(share.share)],
                }))}
              />
            ) : <Empty>No pieces yet.</Empty>}
          </Card>
          <Card title="Brands" note={stats.brands.length > 0 ? "Of pieces with a brand" : undefined} wide>
            {stats.brands.length > 0 ? (
              <RankedBars label="Brands" items={stats.brands.map((share) => ({ key: share.key, label: share.key, value: share.share, detail: plural(share.count, "piece") }))} />
            ) : <Empty>No brands recorded yet.</Empty>}
          </Card>
          <Card title="Style" note={stats.styledItems > 0 ? `Of ${plural(stats.styledItems, "styled piece")}` : undefined} wide>
            {stats.styles.length > 0 ? (
              <RankedBars label="Styles" items={stats.styles.map((share) => ({ key: share.key, label: styleLabel(share.key), value: share.share, detail: plural(share.count, "piece") }))} />
            ) : <Empty>Give pieces a style in their record to see your style here.</Empty>}
          </Card>
        </div>
      </section>

      {/* ---------- Wearing ---------- */}
      <section className={styles.section} aria-labelledby="wearing-title">
        <h2 id="wearing-title" className={styles.sectionTitle}>Wearing</h2>
        <div className={styles.grid}>
          <Card title="Owned against worn" note="Share of your pieces, and share of your wears, by category" wide>
            {wearsLogged ? (
              <GroupedColumns
                label="Share owned and share worn by category"
                names={["Owned", "Worn"]}
                pairs={insights.ownedWorn.map((entry) => ({ label: categoryName(entry.category), a: entry.owned, b: entry.worn }))}
              />
            ) : <Empty>Once wears are logged, this shows whether you wear what you own. {logWears}</Empty>}
          </Card>
          <Card title="How often pieces are worn" note="Number of pieces by times worn" wide>
            {wearsLogged ? (
              <ColumnChart
                label="Pieces by times worn"
                format={(value) => String(Math.round(value))}
                columns={insights.wearBuckets.map((bucket) => ({
                  label: bucket.label,
                  value: bucket.count,
                  title: bucket.label === "Not worn" ? "Not worn yet" : `Worn ${bucket.label} times`,
                  lines: [plural(bucket.count, "piece")],
                }))}
              />
            ) : <Empty>Once wears are logged, this shows how many pieces sit unworn. {logWears}</Empty>}
          </Card>
          {wearsLogged ? (
            <>
              <Card title="Most worn" wide>
                <PieceList pieces={stats.mostWorn} detail={(piece) => plural(piece.wears, "wear")} />
              </Card>
              <Card title="Least worn" wide>
                <PieceList pieces={stats.leastWorn} detail={(piece) => (piece.wears === 0 ? "Not worn yet" : plural(piece.wears, "wear"))} />
              </Card>
              {insights.idlePieces.length > 0 ? (
                <Card title="Not worn lately" note="Owned 90 days or more, not worn in the last 90" wide>
                  <IdleList pieces={insights.idlePieces.slice(0, 8)} more={Math.max(0, insights.idlePieces.length - 8)} />
                </Card>
              ) : null}
            </>
          ) : null}
        </div>
      </section>
    </div>
  );
}

function StatTile({ label, value, note, children }: {
  readonly label: string;
  readonly value: string;
  readonly note?: React.ReactNode;
  readonly children?: React.ReactNode;
}) {
  return (
    <div className={styles.tile}>
      <dt>{label}</dt>
      <dd>
        {value}
        {note ? <small>{note}</small> : null}
      </dd>
      {children}
    </div>
  );
}

function Fact({ label, value, note }: { readonly label: string; readonly value: string; readonly note?: string }) {
  return (
    <div className={styles.fact}>
      <dt>{label}</dt>
      <dd>{value}{note ? <small>{note}</small> : null}</dd>
    </div>
  );
}

function Card({ title, note, wide = false, children }: {
  readonly title: string;
  readonly note?: string;
  readonly wide?: boolean;
  readonly children: React.ReactNode;
}) {
  return (
    <section className={styles.card} aria-label={title} data-wide={wide || undefined}>
      <header>
        <h3>{title}</h3>
        {note ? <p>{note}</p> : null}
      </header>
      {children}
    </section>
  );
}

function Empty({ children }: { readonly children: React.ReactNode }) {
  return <p className={styles.empty}>{children}</p>;
}

// Pieces not worn lately (ADR 0099): a nudge to wear them, pass them on, or leave them be.
function IdleList({ pieces, more }: { readonly pieces: readonly IdlePiece[]; readonly more: number }) {
  return (
    <>
      <ol className={styles.pieces}>
        {pieces.map((idle) => (
          <li key={idle.garment.id}>
            <Link href={`/closet?item=${encodeURIComponent(idle.garment.id)}`}>
              <span className={styles.thumb}><GarmentImage src={idle.garment.imageUrl} alt="" fill sizes="44px" /></span>
              <span className={styles.pieceName}>{idle.garment.name}</span>
              <span className={styles.pieceDetail}>{idle.lastWorn ? `Last worn ${plural(idle.daysIdle, "day")} ago` : "Never worn"}</span>
            </Link>
          </li>
        ))}
      </ol>
      {more > 0 ? <p className={styles.pieceMore}>And {plural(more, "more piece")}</p> : null}
    </>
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
