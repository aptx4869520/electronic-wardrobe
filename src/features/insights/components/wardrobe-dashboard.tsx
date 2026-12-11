"use client";

import Link from "next/link";
import { useMemo, useSyncExternalStore } from "react";
import { InfoTip } from "@/components/info-tip/info-tip";
import { localDay } from "@/features/calendar/calendar-day";
import { GARMENT_CATEGORIES } from "@/features/garments/constants";
import { useCurrencySymbol, usePrice } from "@/features/preferences/components/price-format";
import { useMessages } from "@/i18n/client";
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
import { garmentWords } from "@/features/garments/garment-words";

// Profile → Overview (ADR 0048, redesigned 2026-11-22 at the owner's request): the wardrobe read three
// ways. Money: what it cost, where the value sits, which pieces earn their price. Wardrobe: how it grew
// and what it is made of. Wearing: whether what is owned is what is worn. Each chart has a tooltip and
// plays a short entrance once; charts that need logged wears say where wears come from until then.
const subscribeNever = () => () => undefined;
const useToday = () => useSyncExternalStore(subscribeNever, () => localDay(), () => "");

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

const percent = (share: number) => `${Math.round(share * 100)}%`;
export function WardrobeDashboard({ garments, days }: { readonly garments: readonly StatsGarment[]; readonly days: readonly WornDay[] }) {
  const today = useToday();
  const t = useMessages().people.insights;
  const g = garmentWords(useMessages().garment);
  const monthShort = (month: string) => t.monthNames[Number(month.slice(5, 7)) - 1];
  const monthLong = (month: string) => t.monthLong(monthShort(month), month.slice(0, 4));
  // Prices in the wardrobe's currency; the charts' short amounts too ("US$1.2k").
  const formatPrice = usePrice();
  const symbol = useCurrencySymbol();
  const ntd = (value: number) => `${symbol}${compact(value)}`;
  const stats = useMemo(() => (today ? wardrobeStats(garments, days, today) : null), [garments, days, today]);
  const insights = useMemo(() => (today ? wardrobeInsights(garments, days, today) : null), [garments, days, today]);
  if (!stats || !insights) return <div className={styles.dashboard} aria-busy="true" />;

  const wearsLogged = stats.loggedDays > 0;
  const priced = stats.pricedItems > 0;
  const logWears = <Link href="/calendar" className={styles.tileLink}>{t.tiles.logWears}</Link>;
  const categoryName = (category: GarmentCategory) => g.category(category);

  return (
    <div className={styles.dashboard}>
      {stats.summary.length > 0 ? (
        <p className={styles.summary}>
          {t.summaryBefore}<strong>{stats.summary.map((word) => g.style(word)).join(" / ")}</strong>{t.summaryAfter}
        </p>
      ) : null}

      <dl className={styles.tiles}>
        <StatTile label={t.tiles.pieces} value={String(stats.totalItems)} note={t.tiles.addedThisMonth(insights.months.at(-1)?.added ?? 0)}>
          <Sparkline values={insights.months.map((month) => month.total)} />
        </StatTile>
        <StatTile label={t.tiles.wardrobeValue} value={priced ? formatPrice(stats.totalValue) : "—"}
          note={priced ? t.tiles.pricedOf(stats.pricedItems, stats.totalItems) : t.tiles.addPrices}>
          <Sparkline values={insights.months.map((month) => month.spent)} />
        </StatTile>
        <StatTile label={t.tiles.wornThisMonth} value={wearsLogged ? String(stats.wornThisMonth) : "—"} note={wearsLogged ? t.tiles.piecesUnit : logWears} />
        <StatTile label={t.tiles.used90} value={insights.usedRecently === null ? "—" : percent(insights.usedRecently)}
          note={insights.usedRecently === null ? t.tiles.onceLogged : t.tiles.ofYourPieces} />
      </dl>

      {/* ---------- Money ---------- */}
      <section className={styles.section} aria-labelledby="money-title">
        <h2 id="money-title" className={styles.sectionTitle}>{t.money.title}</h2>
        <div className={styles.grid}>
          <Card title={t.money.spending.title} note={t.money.spending.note} wide>
            {priced ? (
              <ColumnChart
                label={t.money.spending.chart}
                format={ntd}
                emphasis={insights.months.length - 1}
                columns={insights.months.map((month) => ({
                  label: monthShort(month.month),
                  value: month.spent,
                  title: monthLong(month.month),
                  lines: [formatPrice(month.spent), t.money.spending.added(month.added)],
                }))}
              />
            ) : <Empty>{t.money.spending.empty}</Empty>}
          </Card>
          <Card title={t.money.value.title} note={t.money.value.note} wide>
            {priced ? (
              <Treemap
                label={t.money.value.chart}
                tiles={insights.categoryValues.filter((entry) => entry.value > 0).map((entry) => ({
                  key: entry.category,
                  label: categoryName(entry.category),
                  value: entry.value,
                  color: CATEGORY_COLORS[entry.category],
                  lines: [formatPrice(entry.value), t.money.value.share(percent(entry.value / Math.max(stats.totalValue, 1)), entry.count)],
                }))}
              />
            ) : <Empty>{t.money.value.empty}</Empty>}
          </Card>
          <Card title={t.money.scatter.title} note={t.money.scatter.note} wide>
            {priced && wearsLogged ? (
              <Scatter
                label={t.money.scatter.chart}
                xName={t.money.scatter.xName}
                yName={t.money.scatter.yName}
                formatY={ntd}
                legend={[...new Set(insights.pricedWears.map((entry) => entry.category))].map((category) => ({ label: categoryName(category), color: CATEGORY_COLORS[category] }))}
                dots={insights.pricedWears.map((entry) => ({
                  key: entry.id,
                  x: entry.wears,
                  y: entry.price,
                  color: CATEGORY_COLORS[entry.category],
                  title: entry.name,
                  lines: [formatPrice(entry.price), entry.wears > 0 ? t.money.scatter.perWear(entry.wears, formatPrice(Math.round(entry.price / entry.wears))) : t.money.scatter.notWornYet],
                }))}
              />
            ) : <Empty>{priced ? <>{t.money.scatter.emptyNoWears} {logWears}</> : t.money.scatter.emptyNoPrices}</Empty>}
          </Card>
          <Card title={t.money.glance.title}>
            <dl className={styles.facts}>
              <Fact label={t.money.glance.averagePrice} value={insights.averagePrice === null ? "—" : formatPrice(insights.averagePrice)} />
              <Fact label={t.money.glance.neverWorn} value={wearsLogged && insights.idlePriced > 0 ? formatPrice(insights.idleValue) : "—"}
                note={wearsLogged && insights.idlePriced > 0 ? t.money.glance.inPriced(insights.idlePriced) : undefined} />
              <Fact label={t.money.glance.cheapest} value={stats.costPerWear[0] ? formatPrice(stats.costPerWear[0].perWear) : "—"}
                note={stats.costPerWear[0]?.garment.name} />
            </dl>
          </Card>
          <Card title={t.money.costPerWear.title} note={t.money.costPerWear.note}>
            {stats.costPerWear.length > 0 ? (
              <PieceList pieces={stats.costPerWear.slice(0, 4)}
                detail={(piece) => t.money.costPerWear.detail(formatPrice((piece as typeof stats.costPerWear[number]).perWear), piece.wears)} />
            ) : <Empty>{t.money.costPerWear.empty}</Empty>}
          </Card>
        </div>
      </section>

      {/* ---------- Wardrobe ---------- */}
      <section className={styles.section} aria-labelledby="wardrobe-title">
        <h2 id="wardrobe-title" className={styles.sectionTitle}>{t.wardrobe.title}</h2>
        <div className={styles.grid}>
          <Card title={t.wardrobe.grew.title} note={t.wardrobe.grew.note} wide>
            <AreaChart
              label={t.wardrobe.grew.chart}
              format={(value) => String(Math.round(value))}
              points={insights.months.map((month) => ({
                label: monthShort(month.month),
                value: month.total,
                title: monthLong(month.month),
                lines: [t.pieces(month.total), month.added > 0 ? t.wardrobe.grew.plusAdded(month.added) : t.wardrobe.grew.noneAdded],
              }))}
            />
          </Card>
          <Card title={t.wardrobe.categories.title}>
            {stats.categories.length > 0 ? (
              <Donut
                label={t.wardrobe.categories.chart}
                parts={stats.categories.map((share) => ({
                  key: share.key,
                  label: categoryName(share.key),
                  value: share.count,
                  color: CATEGORY_COLORS[share.key],
                  lines: [t.wardrobe.categories.line(share.count, percent(share.share))],
                }))}
              />
            ) : <Empty>{t.wardrobe.categories.empty}</Empty>}
          </Card>
          <Card title={t.wardrobe.colours.title}>
            {stats.colors.length > 0 ? (
              <PaletteStrip
                label={stats.colors.map((share) => `${t.colors[share.key]} ${percent(share.share)}`).join(", ")}
                parts={stats.colors.map((share) => ({
                  key: share.key,
                  label: t.colors[share.key],
                  value: share.count,
                  color: COLOR_SWATCHES[share.key],
                  lines: [t.pieces(share.count), percent(share.share)],
                }))}
              />
            ) : <Empty>{t.wardrobe.categories.empty}</Empty>}
          </Card>
          <Card title={t.wardrobe.brands.title} note={stats.brands.length > 0 ? t.wardrobe.brands.note : undefined} wide>
            {stats.brands.length > 0 ? (
              <RankedBars label={t.wardrobe.brands.chart} items={stats.brands.map((share) => ({ key: share.key, label: share.key, value: share.share, detail: t.pieces(share.count) }))} />
            ) : <Empty>{t.wardrobe.brands.empty}</Empty>}
          </Card>
          <Card title={t.wardrobe.style.title} note={stats.styledItems > 0 ? t.wardrobe.style.note(stats.styledItems) : undefined} wide>
            {stats.styles.length > 0 ? (
              <RankedBars label={t.wardrobe.style.chart} items={stats.styles.map((share) => ({ key: share.key, label: g.style(share.key), value: share.share, detail: t.pieces(share.count) }))} />
            ) : <Empty>{t.wardrobe.style.empty}</Empty>}
          </Card>
        </div>
      </section>

      {/* ---------- Wearing ---------- */}
      <section className={styles.section} aria-labelledby="wearing-title">
        <h2 id="wearing-title" className={styles.sectionTitle}>{t.wearing.title}</h2>
        <div className={styles.grid}>
          <Card title={t.wearing.ownedWorn.title} note={t.wearing.ownedWorn.note} wide>
            {wearsLogged ? (
              <GroupedColumns
                label={t.wearing.ownedWorn.chart}
                names={[t.wearing.ownedWorn.owned, t.wearing.ownedWorn.worn]}
                pairs={insights.ownedWorn.map((entry) => ({ label: categoryName(entry.category), a: entry.owned, b: entry.worn }))}
              />
            ) : <Empty>{t.wearing.ownedWorn.empty} {logWears}</Empty>}
          </Card>
          <Card title={t.wearing.often.title} note={t.wearing.often.note} wide>
            {wearsLogged ? (
              <ColumnChart
                label={t.wearing.often.chart}
                format={(value) => String(Math.round(value))}
                columns={insights.wearBuckets.map((bucket) => ({
                  label: bucket.label === "Not worn" ? t.wearing.often.notWorn : bucket.label,
                  value: bucket.count,
                  title: bucket.label === "Not worn" ? t.wearing.often.notWornYet : t.wearing.often.wornTimes(bucket.label),
                  lines: [t.pieces(bucket.count)],
                }))}
              />
            ) : <Empty>{t.wearing.often.empty} {logWears}</Empty>}
          </Card>
          {wearsLogged ? (
            <>
              <Card title={t.wearing.mostWorn} wide>
                <PieceList pieces={stats.mostWorn} detail={(piece) => t.wears(piece.wears)} />
              </Card>
              <Card title={t.wearing.leastWorn} wide>
                <PieceList pieces={stats.leastWorn} detail={(piece) => (piece.wears === 0 ? t.money.scatter.notWornYet : t.wears(piece.wears))} />
              </Card>
              {insights.idlePieces.length > 0 ? (
                <Card title={t.wearing.idle.title} note={t.wearing.idle.note} wide>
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
        <h3>{note ? <InfoTip title={title}>{note}</InfoTip> : title}</h3>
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
  const t = useMessages().people.insights;
  return (
    <>
      <ol className={styles.pieces}>
        {pieces.map((idle) => (
          <li key={idle.garment.id}>
            <Link href={`/closet?item=${encodeURIComponent(idle.garment.id)}`}>
              <span className={styles.thumb}><GarmentImage src={idle.garment.imageUrl} alt="" fill sizes="44px" /></span>
              <span className={styles.pieceName}>{idle.garment.name}</span>
              <span className={styles.pieceDetail}>{idle.lastWorn ? t.wearing.idle.lastWorn(idle.daysIdle) : t.wearing.idle.never}</span>
            </Link>
          </li>
        ))}
      </ol>
      {more > 0 ? <p className={styles.pieceMore}>{t.wearing.idle.more(more)}</p> : null}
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
