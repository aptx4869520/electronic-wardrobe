"use client";

import Image from "next/image";
import { useSearchParams } from "next/navigation";
import { AnimatePresence, LayoutGroup, motion, useReducedMotion } from "motion/react";
import type { Garment } from "@/features/garments/types";
import {
  countGarmentsByFilter,
  GARMENT_FILTER_LABELS,
  GARMENT_FILTERS,
  parseGarmentFilter,
  type GarmentFilter,
} from "@/features/garments/filter";
import { MOTION } from "@/lib/config/motion";
import styles from "@/features/garments/components/closet.module.css";

interface ClosetGridProps {
  readonly garments: readonly Garment[];
}

const FEATURED_IDS = new Set([
  "garment_black_wool_coat",
  "garment_acid_knit",
  "garment_column_dress",
]);

function formatIndex(index: number) {
  return String(index + 1).padStart(2, "0");
}

export function ClosetGrid({ garments }: ClosetGridProps) {
  const searchParams = useSearchParams();
  const prefersReducedMotion = useReducedMotion();
  const activeFilter = parseGarmentFilter(searchParams.get("category"));
  const visibleGarments = activeFilter === "all"
    ? garments
    : garments.filter((garment) => garment.category === activeFilter);

  function selectFilter(filter: GarmentFilter) {
    const url = new URL(window.location.href);

    if (filter === "all") url.searchParams.delete("category");
    else url.searchParams.set("category", filter);

    window.history.pushState(null, "", `${url.pathname}${url.search}${url.hash}`);
  }

  const transition = prefersReducedMotion
    ? { duration: 0 }
    : { type: "spring" as const, ...MOTION.spring };

  return (
    <section className={styles.collection} aria-labelledby="collection-title">
      <h2 className={styles.srOnly} id="collection-title">Garment archive</h2>

      <div className={styles.filterRail}>
        <div className={styles.filterScroller} role="group" aria-label="Filter garments by category">
          <LayoutGroup id="closet-filters">
            {GARMENT_FILTERS.map((filter) => {
              const isActive = filter === activeFilter;
              const count = countGarmentsByFilter(garments, filter);

              return (
                <button
                  className={styles.filterButton}
                  type="button"
                  aria-pressed={isActive}
                  key={filter}
                  onClick={() => selectFilter(filter)}
                >
                  <span>{GARMENT_FILTER_LABELS[filter]}</span>
                  <small>{String(count).padStart(2, "0")}</small>
                  {isActive ? (
                    <motion.span
                      className={styles.activeMarker}
                      layoutId="active-filter"
                      transition={{ duration: prefersReducedMotion ? 0 : MOTION.duration.state }}
                      aria-hidden="true"
                    />
                  ) : null}
                </button>
              );
            })}
          </LayoutGroup>
        </div>
        <p className={styles.resultCount} aria-live="polite">
          {String(visibleGarments.length).padStart(2, "0")} pieces in view
        </p>
      </div>

      <motion.ul className={styles.grid} layout={!prefersReducedMotion} role="list">
        <AnimatePresence initial={false} mode="popLayout">
          {visibleGarments.map((garment) => {
            const archiveIndex = garments.findIndex((item) => item.id === garment.id);
            const size = FEATURED_IDS.has(garment.id) ? "featured" : "standard";

            return (
              <motion.li
                className={styles.card}
                data-size={size}
                key={garment.id}
                layout={!prefersReducedMotion}
                transition={transition}
                initial={prefersReducedMotion ? false : { opacity: 0, y: MOTION.distance.sm }}
                animate={{ opacity: 1, y: 0 }}
                exit={prefersReducedMotion ? { opacity: 0 } : { opacity: 0, y: MOTION.distance.xs }}
              >
                <article>
                  <div className={styles.media}>
                    <Image
                      src={garment.imageUrl}
                      alt={`${garment.color ?? ""} ${garment.name}`.trim()}
                      fill
                      sizes="(max-width: 560px) 100vw, (max-width: 900px) 50vw, 34vw"
                    />
                  </div>
                  <div className={styles.cardPrimary}>
                    <h3><span>{formatIndex(archiveIndex)}</span>{garment.name}</h3>
                    <p>{GARMENT_FILTER_LABELS[garment.category]}</p>
                  </div>
                  <p className={styles.cardSecondary}>
                    {garment.brand ?? "Independent"} / {garment.material ?? "Material unrecorded"}
                  </p>
                </article>
              </motion.li>
            );
          })}
        </AnimatePresence>
      </motion.ul>

      {visibleGarments.length === 0 ? (
        <div className={styles.empty}>
          <p>No pieces in this view.</p>
          <button type="button" onClick={() => selectFilter("all")}>Show all</button>
        </div>
      ) : null}

      <p className={styles.endNote}>End of archive — {visibleGarments.length} recorded pieces</p>
    </section>
  );
}
