"use client";

import Image from "next/image";
import { AnimatePresence, motion, useReducedMotion } from "motion/react";
import { useEffect, useMemo, useRef, useState } from "react";
import {
  GARMENT_FILTER_LABELS,
  GARMENT_FILTERS,
  matchesGarmentSearch,
  type GarmentFilter,
} from "@/features/garments/filter";
import type { Garment, GarmentCategory } from "@/features/garments/types";
import { SaveLookDialog } from "@/features/outfits/components/save-look-dialog";
import { LookTurntableLoader } from "@/features/presentation-3d/components/look-turntable-loader";
import type { OutfitRepository } from "@/features/outfits/repositories/outfit-repository";
import { saveOutfit } from "@/features/outfits/services/save-outfit";
import type { OutfitWorkspace } from "@/features/outfits/services/outfit-workspace";
import type { Outfit } from "@/features/outfits/types";
import { MOTION } from "@/lib/config/motion";
import { createClientOutfitRepository } from "@/lib/data/client-repositories";
import styles from "@/features/outfits/components/outfit-builder.module.css";

interface OutfitBuilderProps {
  readonly workspace: OutfitWorkspace;
}

const CATEGORY_CONFLICTS: Partial<Record<GarmentCategory, readonly GarmentCategory[]>> = {
  dresses: ["tops", "bottoms"],
  tops: ["dresses"],
  bottoms: ["dresses"],
};

const GARMENT_DISPLAY_ORDER: Record<GarmentCategory, number> = {
  tops: 10,
  dresses: 15,
  outerwear: 20,
  bottoms: 30,
  footwear: 40,
  accessories: 50,
};

function selectGarment(
  selectedIds: readonly string[],
  garment: Garment,
  archive: readonly Garment[],
) {
  if (selectedIds.includes(garment.id)) {
    return {
      nextIds: selectedIds.filter((id) => id !== garment.id),
      displaced: [] as Garment[],
      removed: true,
    };
  }

  const conflicts = new Set<GarmentCategory>([
    garment.category,
    ...(CATEGORY_CONFLICTS[garment.category] ?? []),
  ]);
  const displaced: Garment[] = [];
  const keptIds = selectedIds.filter((id) => {
    const selected = archive.find((candidate) => candidate.id === id);
    if (!selected) return false;
    if (conflicts.has(selected.category)) {
      displaced.push(selected);
      return false;
    }
    return true;
  });

  return { nextIds: [...keptIds, garment.id], displaced, removed: false };
}

function newestFirst(a: Outfit, b: Outfit) {
  return b.createdAt.localeCompare(a.createdAt) || a.id.localeCompare(b.id);
}

function persistenceErrorMessage() {
  return "Looks could not be saved on this device. Check browser storage and try again.";
}

export function OutfitBuilder({ workspace }: OutfitBuilderProps) {
  const prefersReducedMotion = useReducedMotion();
  const [activeFilter, setActiveFilter] = useState<GarmentFilter>("all");
  const [searchQuery, setSearchQuery] = useState("");
  const [selectedIds, setSelectedIds] = useState<readonly string[]>([]);
  const [show3d, setShow3d] = useState(false);
  const [savedLooks, setSavedLooks] = useState<readonly Outfit[]>(workspace.savedLooks);
  const [announcement, setAnnouncement] = useState("");
  const [saveMessage, setSaveMessage] = useState("");
  const [storageMessage, setStorageMessage] = useState("");
  const [isSaveDialogOpen, setIsSaveDialogOpen] = useState(false);
  const outfitRepositoryRef = useRef<OutfitRepository | null>(null);
  const garmentButtonRefs = useRef(new Map<string, HTMLButtonElement>());
  const filterButtonRefs = useRef(new Map<GarmentFilter, HTMLButtonElement>());
  const clearButtonRef = useRef<HTMLButtonElement>(null);

  useEffect(() => {
    let cancelled = false;

    async function loadSavedLooks() {
      try {
        const repository = createClientOutfitRepository(
          workspace.savedLooks,
        );
        outfitRepositoryRef.current = repository;
        const looks = await repository.getByOwnerId(workspace.ownerId);
        if (!cancelled) {
          setSavedLooks(looks);
          setStorageMessage("");
        }
      } catch {
        if (!cancelled) setStorageMessage(persistenceErrorMessage());
      }
    }

    void loadSavedLooks();
    return () => { cancelled = true; };
  }, [workspace.ownerId, workspace.savedLooks]);

  const selectedGarments = useMemo(
    () => selectedIds
      .map((id) => workspace.garments.find((garment) => garment.id === id))
      .filter((garment): garment is Garment => Boolean(garment))
      .sort((a, b) => GARMENT_DISPLAY_ORDER[a.category] - GARMENT_DISPLAY_ORDER[b.category]),
    [selectedIds, workspace.garments],
  );
  const visibleGarments = useMemo(
    () => workspace.garments.filter((garment) => (
      (activeFilter === "all" || garment.category === activeFilter)
      && matchesGarmentSearch(garment, searchQuery)
    )),
    [activeFilter, searchQuery, workspace.garments],
  );

  function toggleGarment(garment: Garment) {
    const change = selectGarment(selectedIds, garment, workspace.garments);
    setSelectedIds(change.nextIds);
    const replacement = change.displaced.length
      ? ` Replaced ${change.displaced.map((item) => item.name).join(" and ")}.`
      : "";
    setAnnouncement(change.removed
      ? `Removed ${garment.name}.`
      : `Added ${garment.name}.${replacement}`);
    setSaveMessage("");
  }

  function loadLook(lookId: string) {
    const look = savedLooks.find((candidate) => candidate.id === lookId);
    if (!look) return;
    const accessibleIds = new Set(workspace.garments.map((garment) => garment.id));
    setSelectedIds(look.garmentIds.filter((id) => accessibleIds.has(id)));
    setSaveMessage("");
    setAnnouncement(`Loaded ${look.name}.`);
  }

  function clearLook() {
    setSelectedIds([]);
    setSaveMessage("");
    setAnnouncement("Cleared the current look.");
  }

  function removeSelectedGarment(garment: Garment) {
    toggleGarment(garment);
    requestAnimationFrame(() => {
      const garmentButton = garmentButtonRefs.current.get(garment.id);
      const focusTarget = garmentButton && garmentButton.offsetParent !== null
        ? garmentButton
        : filterButtonRefs.current.get(activeFilter) ?? clearButtonRef.current;
      focusTarget?.focus();
    });
  }

  async function handleSave(name: string) {
    let repository = outfitRepositoryRef.current;
    if (!repository) {
      try {
        repository = createClientOutfitRepository(
          workspace.savedLooks,
        );
        outfitRepositoryRef.current = repository;
      } catch {
        throw new Error(persistenceErrorMessage());
      }
    }

    try {
      const created = await saveOutfit(
        {
          ownerId: workspace.ownerId,
          name,
          garmentIds: selectedGarments.map((garment) => garment.id),
          accessibleGarments: workspace.garments,
        },
        { outfits: repository },
      );
      const persisted = await repository.getById(created.id);
      if (!persisted) throw new Error("The saved look could not be read back.");

      setSavedLooks((current) => [
        persisted,
        ...current.filter((look) => look.id !== persisted.id),
      ].sort(newestFirst));
      setStorageMessage("");
      setSaveMessage(`Saved “${persisted.name}” on this device.`);
      setAnnouncement(`Saved ${persisted.name}.`);
      setIsSaveDialogOpen(false);
    } catch (error) {
      if (error instanceof Error && error.message) throw error;
      throw new Error(persistenceErrorMessage());
    }
  }

  // The 2D flat-lay look; also the fallback while the 3D view loads or when WebGL is unavailable.
  const flatLook = (
    <AnimatePresence initial={false}>
      {selectedGarments.map((garment) => (
        <motion.figure
          className={styles.lookPiece}
          data-category={garment.category}
          key={garment.id}
          initial={prefersReducedMotion ? false : { opacity: 0 }}
          animate={{ opacity: 1 }}
          exit={{ opacity: 0 }}
          transition={{
            duration: prefersReducedMotion ? 0 : MOTION.duration.state,
            ease: MOTION.easing.enter,
          }}
        >
          <Image
            src={garment.imageUrl}
            alt={garment.name}
            fill
            sizes="(max-width: 760px) 84vw, 62vw"
          />
        </motion.figure>
      ))}
    </AnimatePresence>
  );

  return (
    <div className={styles.page}>
      <h1 className={styles.srOnly}>Compose</h1>

      <div className={styles.workspace}>
        <section className={styles.canvas} id="look-preview" aria-labelledby="look-preview-title">
          <h2 className={styles.srOnly} id="look-preview-title">Current look</h2>
          <p className={styles.srOnly} aria-live="polite">
            {selectedGarments.length} {selectedGarments.length === 1 ? "piece" : "pieces"} selected
          </p>

          <div className={styles.lookStage} data-empty={selectedGarments.length === 0}>
            {selectedGarments.length > 0 ? (
              <button
                className={styles.viewToggle}
                type="button"
                aria-pressed={show3d}
                aria-label={show3d ? "Show flat look" : "Show 3D look"}
                onClick={() => setShow3d((value) => !value)}
              >
                {show3d ? "2D" : "3D"}
              </button>
            ) : null}
            {show3d && selectedGarments.length > 0 ? (
              <LookTurntableLoader
                garments={selectedGarments}
                reducedMotion={Boolean(prefersReducedMotion)}
                fallback={flatLook}
              />
            ) : flatLook}
            {selectedGarments.length === 0 ? (
              <p className={styles.emptyCanvas}>Choose a piece to begin.</p>
            ) : null}
          </div>

          <section className={styles.selection} aria-labelledby="selected-pieces-title">
            <div className={styles.selectionHeader}>
              <h3 className={styles.srOnly} id="selected-pieces-title">Selected</h3>
              <div className={styles.selectionActions}>
                <button
                  className={styles.saveAction}
                  type="button"
                  disabled={selectedGarments.length === 0}
                  onClick={() => setIsSaveDialogOpen(true)}
                >
                  Save look
                </button>
                <button
                  ref={clearButtonRef}
                  className={styles.clearAction}
                  type="button"
                  disabled={selectedGarments.length === 0}
                  onClick={clearLook}
                >
                  Clear
                </button>
              </div>
            </div>

            {selectedGarments.length > 0 ? (
              <ul className={styles.selectedList}>
                {selectedGarments.map((garment) => (
                  <li key={garment.id}>
                    <span className={styles.selectedImage}>
                      <Image src={garment.imageUrl} alt="" fill sizes="56px" />
                    </span>
                    <strong>{garment.name}</strong>
                    <button type="button" onClick={() => removeSelectedGarment(garment)}>
                      Remove
                    </button>
                  </li>
                ))}
              </ul>
            ) : null}

            {storageMessage || saveMessage ? (
              <div className={styles.persistenceStatus} aria-live="polite">
                {storageMessage ? <p className={styles.errorText}>{storageMessage}</p> : null}
                {saveMessage ? <p>{saveMessage}</p> : null}
              </div>
            ) : null}
          </section>
          <a className={styles.mobileJump} href="#garment-archive">Add pieces ↓</a>
        </section>

        <section
          className={styles.archive}
          id="garment-archive"
          aria-labelledby="garment-archive-title"
        >
          <h2 className={styles.srOnly} id="garment-archive-title">Add pieces</h2>

          <label className={styles.searchField} htmlFor="compose-garment-search">
            <span className={styles.srOnly}>Search pieces</span>
            <input
              id="compose-garment-search"
              type="search"
              autoComplete="off"
              aria-controls="compose-garment-list"
              placeholder="Search pieces"
              value={searchQuery}
              onChange={(event) => setSearchQuery(event.target.value)}
            />
          </label>

          <div className={styles.filters} role="group" aria-label="Filter garments by category">
            {GARMENT_FILTERS.map((filter) => (
              <button
                type="button"
                aria-pressed={activeFilter === filter}
                onClick={() => setActiveFilter(filter)}
                ref={(node) => {
                  if (node) filterButtonRefs.current.set(filter, node);
                  else filterButtonRefs.current.delete(filter);
                }}
                key={filter}
              >
                {GARMENT_FILTER_LABELS[filter]}
              </button>
            ))}
          </div>

          <p className={styles.srOnly} role="status" aria-live="polite" aria-atomic="true">
            {visibleGarments.length} {visibleGarments.length === 1 ? "piece" : "pieces"} shown
            {searchQuery.trim() ? ` for “${searchQuery.trim()}”` : ""}.
          </p>

          <div
            className={styles.garmentList}
            id="compose-garment-list"
            role="region"
            aria-label="Garment search results"
            tabIndex={0}
          >
            {visibleGarments.length > 0 ? visibleGarments.map((garment) => {
              const isSelected = selectedIds.includes(garment.id);
              return (
                <button
                  className={styles.garmentOption}
                  type="button"
                  aria-pressed={isSelected}
                  aria-label={`${isSelected ? "Remove" : "Add"} ${garment.name}, ${GARMENT_FILTER_LABELS[garment.category]}`}
                  onClick={() => toggleGarment(garment)}
                  ref={(node) => {
                    if (node) garmentButtonRefs.current.set(garment.id, node);
                    else garmentButtonRefs.current.delete(garment.id);
                  }}
                  key={garment.id}
                >
                  <span className={styles.optionImage}>
                    <Image src={garment.imageUrl} alt="" fill sizes="(max-width: 760px) 42vw, 180px" />
                  </span>
                  <span className={styles.optionCopy}>{garment.name}</span>
                  <span className={styles.optionState} aria-hidden="true">
                    {isSelected ? "Selected" : "Add"}
                  </span>
                </button>
              );
            }) : (
              <p className={styles.emptyResults}>No pieces match this search.</p>
            )}
          </div>

          <label className={styles.savedLooks}>
            <span className={styles.srOnly}>Saved looks</span>
            <select
              value=""
              onChange={(event) => {
                loadLook(event.target.value);
                event.currentTarget.value = "";
              }}
            >
              <option value="">Saved looks</option>
              {savedLooks.map((look) => (
                <option value={look.id} key={look.id}>{look.name}</option>
              ))}
            </select>
          </label>
          <a className={styles.mobileJump} href="#look-preview">View look ↑</a>
        </section>
      </div>

      <SaveLookDialog
        open={isSaveDialogOpen}
        onDismiss={() => setIsSaveDialogOpen(false)}
        onSave={handleSave}
      />
      <p className={styles.srOnly} aria-live="polite">{announcement}</p>
    </div>
  );
}
