"use client";

import { useSearchParams } from "next/navigation";
import { AnimatePresence, LayoutGroup, motion, useReducedMotion } from "motion/react";
import { useState } from "react";
import type { Garment } from "@/features/garments/types";
import {
  countGarmentsByFilter,
  GARMENT_FILTER_LABELS,
  GARMENT_FILTERS,
  parseGarmentFilter,
  type GarmentFilter,
} from "@/features/garments/filter";
import { ClosetViewToggle, type ClosetViewMode } from "@/features/garments/components/closet-view-toggle";
import { GarmentCircleView } from "@/features/garments/components/garment-circle-view";
import { GarmentGridView } from "@/features/garments/components/garment-grid-view";
import { MOTION } from "@/lib/config/motion";
import styles from "@/features/garments/components/closet.module.css";

interface ClosetGridProps {
  readonly garments: readonly Garment[];
}

export function ClosetGrid({ garments }: ClosetGridProps) {
  const searchParams = useSearchParams();
  const prefersReducedMotion = useReducedMotion();
  const [viewMode, setViewMode] = useState<ClosetViewMode>("circle");
  const [selectedGarmentId, setSelectedGarmentId] = useState(garments[0]?.id);
  const activeFilter = parseGarmentFilter(searchParams.get("category"));
  const visibleGarments = activeFilter === "all"
    ? garments
    : garments.filter((garment) => garment.category === activeFilter);
  const visibleSelectedId = visibleGarments.some((garment) => garment.id === selectedGarmentId)
    ? selectedGarmentId
    : visibleGarments[0]?.id;

  function selectFilter(filter: GarmentFilter) {
    const url = new URL(window.location.href);

    if (filter === "all") url.searchParams.delete("category");
    else url.searchParams.set("category", filter);

    window.history.pushState(null, "", `${url.pathname}${url.search}${url.hash}`);
  }

  return (
    <section className={styles.collection} aria-labelledby="collection-title">
      <h2 className={styles.srOnly} id="collection-title">Garment archive</h2>

      <aside className={styles.filterRail}>
        <div className={styles.railHeading}>
          <p>Personal index / 2026</p>
          <h1>Closet</h1>
        </div>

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
                      transition={{ duration: prefersReducedMotion ? 0 : MOTION.duration.state, ease: MOTION.easing.emphasis }}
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
        <dl className={styles.railMeta}>
          <div><dt>Pieces</dt><dd>{String(garments.length).padStart(2, "0")}</dd></div>
          <div><dt>Categories</dt><dd>{String(GARMENT_FILTERS.length - 1).padStart(2, "0")}</dd></div>
        </dl>
      </aside>

      <div className={styles.stage}>
        <ClosetViewToggle value={viewMode} onChange={setViewMode} />

        {visibleGarments.length ? (
          <AnimatePresence initial={false} mode="wait">
            {viewMode === "circle" ? (
              <GarmentCircleView
                key="circle"
                garments={visibleGarments}
                archive={garments}
                selectedId={visibleSelectedId}
                onSelect={setSelectedGarmentId}
                reducedMotion={Boolean(prefersReducedMotion)}
              />
            ) : (
              <GarmentGridView
                key="grid"
                garments={visibleGarments}
                archive={garments}
                reducedMotion={Boolean(prefersReducedMotion)}
              />
            )}
          </AnimatePresence>
        ) : (
          <div className={styles.empty}>
            <p>No pieces in this view.</p>
            <button type="button" onClick={() => selectFilter("all")}>Show all</button>
          </div>
        )}
      </div>
    </section>
  );
}
