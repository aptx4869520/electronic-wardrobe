"use client";

import { usePathname, useSearchParams } from "next/navigation";
import { AnimatePresence, LayoutGroup, motion } from "motion/react";
import { useEffect, useMemo, useRef, useState, useSyncExternalStore, type CSSProperties } from "react";
import {
  circlePicks,
  countLooks,
  openCountsSnapshot,
  recordOpen,
  serverOpenCounts,
  subscribeToOpens,
} from "@/features/garments/circle-picks";
import { collectionCode, countCollections } from "@/features/garments/collection";
import type { Garment } from "@/features/garments/types";
import type { Outfit } from "@/features/outfits/types";
import {
  buildClosetUrl,
  CLOSET_COLLECTION_PARAM,
  CLOSET_ITEM_PARAM,
} from "@/features/garments/closet-url";
import {
  countGarmentsByFilter,
  GARMENT_FILTERS,
  parseGarmentFilter,
  type GarmentFilter,
} from "@/features/garments/filter";
import { ClosetViewToggle, type ClosetViewMode } from "@/features/garments/components/closet-view-toggle";
import { GarmentCloudView } from "@/features/garments/components/garment-cloud-view";
import { CLOUD_LIMIT } from "@/features/garments/cloud-layout";
import { ownBrands } from "@/features/garments/constants";
import { GarmentDetailModal } from "@/features/garments/components/garment-detail-modal";
import { GarmentGridView } from "@/features/garments/components/garment-grid-view";
import { GarmentListView } from "@/features/garments/components/garment-list-view";
import { CategoryIcon } from "@/features/garments/components/category-icons";
import { garmentHasPhoto } from "@/features/wardrobe/member-wardrobe";
import { resolveGarmentSelection } from "@/features/garments/services/garment-access";
import { useMessages } from "@/i18n/client";
import { MOTION } from "@/lib/config/motion";
import styles from "@/features/garments/components/closet.module.css";
import { garmentWords } from "@/features/garments/garment-words";

interface ClosetGridProps {
  readonly garments: readonly Garment[];
  readonly looks: readonly Outfit[];
  readonly canEdit: boolean;
  // A friend's closet opens as a grid, where every piece shows at once (owner, 2026-10-24).
  readonly initialView?: ClosetViewMode;
}

// The outline shown while the closet is read (the page cannot read the language there).
export function ClosetLoading() {
  return <p className={styles.loading}>{useMessages().closet.page.loading}</p>;
}

export function ClosetGrid({ garments, looks, canEdit, initialView = "circle" }: ClosetGridProps) {
  const t = useMessages().closet.grid;
  const g = garmentWords(useMessages().garment);
  const searchParams = useSearchParams();
  // A friend's closet lives on /friends; opening a piece there must not move the address to /closet.
  const pathname = usePathname();
  const collectionRef = useRef<HTMLElement>(null);
  const returnFocusRef = useRef<HTMLElement | null>(null);
  const [viewMode, setViewMode] = useState<ClosetViewMode>(initialView);
  const [selectedGarmentId, setSelectedGarmentId] = useState(garments[0]?.id);
  const currentQuery = searchParams.toString();
  const activeFilter = parseGarmentFilter(searchParams.get("category"));
  const collections = useMemo(() => countCollections(garments), [garments]);
  const askedCollection = searchParams.get(CLOSET_COLLECTION_PARAM);
  // One that no piece has (any more) filters nothing.
  const activeCollection = collections.some(({ kept }) => kept === askedCollection) ? askedCollection : null;
  const visibleGarments = garments.filter((garment) => (
    (activeFilter === "all" || garment.category === activeFilter)
    && (!activeCollection || garment.collection === activeCollection)
  ));
  const garmentSelection = resolveGarmentSelection(
    garments,
    searchParams.getAll(CLOSET_ITEM_PARAM),
  );
  const detailGarment = garmentSelection.kind === "resolved"
    ? garmentSelection.garment
    : undefined;
  const visibleDetailId = visibleGarments.some((garment) => garment.id === detailGarment?.id)
    ? detailGarment?.id
    : undefined;
  // Opens live in this browser only; the server renders without them.
  const openCounts = useSyncExternalStore(subscribeToOpens, openCountsSnapshot, serverOpenCounts);
  const lookCounts = useMemo(() => countLooks(looks), [looks]);
  // Brands written in on these pieces, offered in the open piece's Brand list.
  const brands = useMemo(() => ownBrands(garments.map((garment) => garment.brand)), [garments]);
  // The cloud (ADR 0073) shows up to CLOUD_LIMIT pieces; past that, the most worn and opened.
  // Grid and Cloud show the pieces with a photo; the list shows them all (ADR 0099).
  const photoGarments = visibleGarments.filter(garmentHasPhoto);
  const withoutPhoto = visibleGarments.length - photoGarments.length;
  const circleGarments = circlePicks(photoGarments, lookCounts, openCounts, CLOUD_LIMIT);
  const shownCount = viewMode === "list" ? visibleGarments.length : photoGarments.length;
  const visibleSelectedId = visibleDetailId
    ?? (visibleGarments.some((garment) => garment.id === selectedGarmentId)
      ? selectedGarmentId
      : visibleGarments[0]?.id);

  useEffect(() => {
    if (garmentSelection.kind !== "unavailable") return;
    window.history.replaceState(
      null,
      "",
      buildClosetUrl(currentQuery, { itemId: null }, pathname),
    );
  }, [currentQuery, garmentSelection.kind, pathname]);

  // On a touch screen the filters open at a tap on their strip and close once one is chosen or the page
  // is tapped; with a mouse they follow the pointer (closet.module.css).
  const rail = useRef<HTMLElement>(null);
  const [railOpen, setRailOpen] = useState(false);
  const openingTap = useRef(false);
  useEffect(() => {
    if (!railOpen) return;
    const closeOutside = (event: PointerEvent) => {
      if (!rail.current?.contains(event.target as Node)) setRailOpen(false);
    };
    document.addEventListener("pointerdown", closeOutside);
    return () => document.removeEventListener("pointerdown", closeOutside);
  }, [railOpen]);

  function openGarment(garment: Garment, trigger: HTMLButtonElement) {
    returnFocusRef.current = trigger;
    recordOpen(garment.id);
    setSelectedGarmentId(garment.id);
    window.history.pushState(
      null,
      "",
      buildClosetUrl(currentQuery, { itemId: garment.id }, pathname),
    );
  }

  function closeGarment() {
    window.history.replaceState(
      null,
      "",
      buildClosetUrl(currentQuery, { itemId: null }, pathname),
    );
  }

  function selectFilter(filter: GarmentFilter) {
    setRailOpen(false);
    window.history.pushState(
      null,
      "",
      buildClosetUrl(currentQuery, {
        category: filter === "all" ? null : filter,
      }, pathname),
    );
  }

  function changeCollection(collection: string | null, clearCategory = false) {
    setRailOpen(false);
    window.history.pushState(
      null,
      "",
      buildClosetUrl(currentQuery, { collection, ...(clearCategory ? { category: null } : {}) }, pathname),
    );
  }

  return (
    <section
      className={styles.collection}
      aria-labelledby="collection-title"
      ref={collectionRef}
      tabIndex={-1}
    >
      <h1 className={styles.srOnly} id="collection-title">{t.title}</h1>

      <aside
        ref={rail}
        className={styles.filterRail}
        data-open={railOpen || undefined}
        onPointerDown={(event) => {
          openingTap.current = event.pointerType !== "mouse" && !railOpen;
          if (openingTap.current) setRailOpen(true);
        }}
        onClickCapture={(event) => {
          // The tap that opens the rail lands on a filter not yet seen: it only opens.
          if (openingTap.current) event.stopPropagation();
          openingTap.current = false;
        }}
      >
        <div className={styles.filterScroller} role="group" aria-label={t.filterLabel}>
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
                  <span className={styles.filterIcon}><CategoryIcon filter={filter} /></span>
                  <span>{g.category(filter)}</span>
                  <small>{count}</small>
                  {isActive ? (
                    <motion.span
                      className={styles.activeMarker}
                      layoutId="active-filter"
                      transition={{ duration: MOTION.duration.state, ease: MOTION.easing.emphasis }}
                      aria-hidden="true"
                    />
                  ) : null}
                </button>
              );
            })}
          </LayoutGroup>
          {collections.length > 0 ? (
            <ul className={styles.timeline} aria-label={t.collectionFilterLabel}>
              {collections.map(({ kept, year, kind, count, yearsApart }) => (
                <li key={kept} style={{ "--years": Math.min(yearsApart, 5) } as CSSProperties}>
                  {/* Pressed again, it lets every collection back in. */}
                  <button
                    className={styles.filterButton}
                    type="button"
                    aria-pressed={kept === activeCollection}
                    aria-label={`${g.collection({ year, kind })} (${count})`}
                    onClick={() => changeCollection(kept === activeCollection ? null : kept)}
                  >
                    <span className={styles.timelineDot} />
                    <span>{collectionCode({ year, kind })}</span>
                    <small>{count}</small>
                  </button>
                </li>
              ))}
            </ul>
          ) : null}
        </div>
      </aside>

      <LayoutGroup id="closet-gallery">
        <div className={styles.stage}>
          <ClosetViewToggle value={viewMode} onChange={setViewMode} />

          {shownCount ? (
            <AnimatePresence initial={false} mode="popLayout">
              {viewMode === "list" ? (
                <GarmentListView key="list" garments={visibleGarments} onOpen={openGarment} withWear={canEdit} />
              ) : viewMode === "circle" ? (
                <GarmentCloudView
                  key="circle"
                  garments={circleGarments}
                  selectedId={circleGarments.some((garment) => garment.id === visibleSelectedId)
                    ? visibleSelectedId
                    : circleGarments[0]?.id}
                  onSelect={setSelectedGarmentId}
                  onOpen={openGarment}
                  interactionDisabled={Boolean(detailGarment)}
                />
              ) : (
                <GarmentGridView
                  key="grid"
                  garments={photoGarments}
                  archive={garments}
                  onOpen={openGarment}
                  footnote={withoutPhoto > 0 ? (
                    <>
                      {t.noPhotosYet(withoutPhoto)}{" "}
                      <button type="button" onClick={() => setViewMode("list")}>{t.showList}</button>
                    </>
                  ) : null}
                />
              )}
            </AnimatePresence>
          ) : (
            withoutPhoto > 0 ? (
              <div className={styles.empty}>
                <p>{withoutPhoto === 1 ? t.onePieceNoPhoto : t.manyPiecesNoPhoto}</p>
                <button type="button" onClick={() => setViewMode("list")}>{t.showList}</button>
              </div>
            ) : (
              <div className={styles.empty}>
                <p>{t.nothingInView}</p>
                <button type="button" onClick={() => changeCollection(null, true)}>{t.showAll}</button>
              </div>
            )
          )}
        </div>

        <AnimatePresence>
          {detailGarment ? (
            <GarmentDetailModal
              key={detailGarment.id}
              garment={detailGarment}
              canEdit={canEdit}
              ownBrands={brands}
              onClose={closeGarment}
              returnFocusRef={returnFocusRef}
              fallbackFocusRef={collectionRef}
            />
          ) : null}
        </AnimatePresence>
      </LayoutGroup>
    </section>
  );
}
