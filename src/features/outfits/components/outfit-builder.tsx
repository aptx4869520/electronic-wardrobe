"use client";

import { GarmentImage } from "@/features/garments/components/garment-image";
import Link from "next/link";
import { AnimatePresence, motion } from "motion/react";
import { useMemo, useRef, useState } from "react";
import {
  GARMENT_FILTERS,
  matchesGarmentSearch,
  type GarmentFilter,
} from "@/features/garments/filter";
import type { Garment, GarmentCategory } from "@/features/garments/types";
import { SaveLookDialog } from "@/features/outfits/components/save-look-dialog";
import { LookModelView } from "@/features/model-studio/components/look-model-view";
import { stagePiecesOf } from "@/features/model-studio/model-garments";
import { LookTurntableLoader } from "@/features/presentation-3d/components/look-turntable-loader";
import { deleteLook, saveLook } from "@/features/outfits/actions/save-look";
import { sendLookSuggestion } from "@/features/friends/actions/friends";
import { validateLookDraft } from "@/features/outfits/services/save-outfit";
import type { OutfitWorkspace } from "@/features/outfits/services/outfit-workspace";
import type { Outfit } from "@/features/outfits/types";
import { GARMENT_IMAGE_PLACEHOLDER } from "@/features/wardrobe/member-wardrobe";
import { MOTION } from "@/lib/config/motion";
import { useMessages } from "@/i18n/client";
import { BookmarkIcon, ResetIcon, SendIcon } from "@/components/icons/action-icons";
import { MorphSelect } from "@/components/morph-select/morph-select";
import reveal from "@/components/reveal-label/reveal-label.module.css";
import styles from "@/features/outfits/components/outfit-builder.module.css";
import { WeatherChip } from "@/features/weather/components/weather-chip";
import { WeatherPick } from "@/features/weather/components/weather-pick";
import { garmentWords } from "@/features/garments/garment-words";

interface OutfitBuilderProps {
  readonly workspace: OutfitWorkspace;
  // Visitors browse the demo wardrobe and must sign in to save; members save to their workspace;
  // "friend" composes from a friend's shared wardrobe and sends the look to them (ADR 0030).
  readonly mode: "demo" | "member" | "friend";
  readonly friend?: { readonly userId: string; readonly name: string };
  // A saved look to start from; unknown ids are ignored.
  readonly initialLookId?: string;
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
  bags: 50,
  accessories: 60,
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

const VIEW_IDS = [
  { id: "flat", text: "2D" },
  { id: "360", text: "360°" },
] as const;

function newestFirst(a: Outfit, b: Outfit) {
  return b.createdAt.localeCompare(a.createdAt) || a.id.localeCompare(b.id);
}

function sameSet(a: readonly string[], b: readonly string[]) {
  return a.length === b.length && a.every((id) => b.includes(id));
}

export function OutfitBuilder({ workspace, mode, friend, initialLookId }: OutfitBuilderProps) {
  const messages = useMessages();
  const g = garmentWords(messages.garment);
  const t = messages.compose.builder;
  const weatherWords = messages.weatherPick;
  const VIEWS = VIEW_IDS.map((option) => ({ ...option, label: option.id === "flat" ? t.showFlat : t.show360 }));
  const [activeFilter, setActiveFilter] = useState<GarmentFilter>("all");
  const [searchQuery, setSearchQuery] = useState("");
  // The search sits folded into a magnifier until asked for; it folds back only when empty.
  const [searchOpen, setSearchOpen] = useState(false);
  const searchInputRef = useRef<HTMLInputElement>(null);
  const searchToggleRef = useRef<HTMLButtonElement>(null);
  const [selectedIds, setSelectedIds] = useState<readonly string[]>(() => {
    const look = workspace.savedLooks.find((candidate) => candidate.id === initialLookId);
    if (!look) return [];
    const accessibleIds = new Set(workspace.garments.map((garment) => garment.id));
    return look.garmentIds.filter((id) => accessibleIds.has(id));
  });
  // Flat lay, the 360° view, or (members) the look worn by the mannequin.
  // The look is dressed on the mannequin on Model, once saved (ADR 0038), not here.
  const [view, setView] = useState<"flat" | "360">("flat");
  const [savedLooks, setSavedLooks] = useState<readonly Outfit[]>(workspace.savedLooks);
  // The saved look last opened here, named in the Saved looks menu while it is on screen.
  const [loadedLookId, setLoadedLookId] = useState<string | null>(initialLookId ?? null);
  const [deletingLook, setDeletingLook] = useState(false);
  const [deleteBusy, setDeleteBusy] = useState(false);
  const [deleteFailed, setDeleteFailed] = useState(false);
  const [announcement, setAnnouncement] = useState("");
  // After a save, the look's ID too, for the way to see it on the mannequin.
  const [saveMessage, setSaveMessage] = useState<{ readonly text: string; readonly lookId?: string } | null>(null);
  const [isSaveDialogOpen, setIsSaveDialogOpen] = useState(false);
  // Reused until a save succeeds, so a retried save cannot create a duplicate look.
  const pendingLookIdRef = useRef<string | null>(null);
  const garmentButtonRefs = useRef(new Map<string, HTMLButtonElement>());
  const filterButtonRefs = useRef(new Map<GarmentFilter, HTMLButtonElement>());
  const clearButtonRef = useRef<HTMLButtonElement>(null);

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
    setAnnouncement(change.removed
      ? t.announceRemoved(garment.name)
      : t.announceAdded(garment.name, change.displaced.map((item) => item.name)));
    setSaveMessage(null);
  }

  function loadLook(lookId: string) {
    const look = savedLooks.find((candidate) => candidate.id === lookId);
    if (!look) return;
    const accessibleIds = new Set(workspace.garments.map((garment) => garment.id));
    setSelectedIds(look.garmentIds.filter((id) => accessibleIds.has(id)));
    setLoadedLookId(look.id);
    setSaveMessage(null);
    setAnnouncement(t.announceLoaded(look.name));
  }

  // "Wear this" from the weather outfit (owner, 2026-11-23): the look's pieces replace the stage.
  function wearPicked(garmentIds: readonly string[]) {
    const accessibleIds = new Set(workspace.garments.map((garment) => garment.id));
    const ids = garmentIds.filter((id) => accessibleIds.has(id));
    setSelectedIds(ids);
    setLoadedLookId(null);
    setSaveMessage(null);
    setAnnouncement(weatherWords.worn(workspace.garments.filter((garment) => ids.includes(garment.id)).map((garment) => garment.name).join(", ")));
  }

  const loadedLook = savedLooks.find((look) => look.id === loadedLookId) ?? null;
  // Still exactly the pieces of the opened look (pieces no longer in the wardrobe aside).
  const loadedUnchanged = loadedLook !== null && sameSet(
    loadedLook.garmentIds.filter((id) => workspace.garments.some((garment) => garment.id === id)),
    selectedIds,
  );

  // Deletes the saved look on screen; the pieces picked stay, ready to be saved again.
  async function removeLoadedLook(look: Outfit) {
    setDeleteBusy(true);
    const result = await deleteLook({ lookId: look.id });
    setDeleteBusy(false);
    if (!result.ok) {
      setDeleteFailed(true);
      return;
    }
    setSavedLooks((current) => current.filter((candidate) => candidate.id !== look.id));
    setLoadedLookId(null);
    setDeletingLook(false);
    setAnnouncement(t.announceDeleted(look.name));
  }

  function clearLook() {
    setSelectedIds([]);
    setLoadedLookId(null);
    setSaveMessage(null);
    setAnnouncement(t.announceCleared);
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

  async function handleSave(name: string, note: string) {
    const draft = { name, garmentIds: selectedGarments.map((garment) => garment.id) };
    validateLookDraft(draft, workspace.garments);

    if (mode === "friend" && friend) {
      const sent = await sendLookSuggestion({ toUserId: friend.userId, note: note || null, ...draft });
      if (!sent.ok) throw new Error(sent.message);
      setSaveMessage({ text: t.sent(draft.name.trim(), friend.name) });
      setAnnouncement(t.sent(draft.name.trim(), friend.name));
      setIsSaveDialogOpen(false);
      return;
    }

    pendingLookIdRef.current ??= `outfit_${crypto.randomUUID()}`;
    const result = await saveLook({ id: pendingLookIdRef.current, ...draft });
    if (!result.ok) throw new Error(result.message);

    pendingLookIdRef.current = null;
    const saved = result.look;
    setSavedLooks((current) => [
      saved,
      ...current.filter((look) => look.id !== saved.id),
    ].sort(newestFirst));
    setSaveMessage({ text: t.saved(saved.name), lookId: saved.id });
    setAnnouncement(t.saved(saved.name));
    setIsSaveDialogOpen(false);
  }

  // Every picked garment is shown in 3D on its own and stacked into the outfit (ADR 0025): demo
  // garments as their prepared models, members' garments as reliefs built from their cutouts.
  const stagePieces = useMemo(() => stagePiecesOf(selectedGarments, GARMENT_IMAGE_PLACEHOLDER), [selectedGarments]);

  // The 2D flat-lay look; also the fallback while the 3D view loads or when WebGL is unavailable.
  const flatLook = (
    <AnimatePresence initial={false}>
      {selectedGarments.map((garment) => (
        <motion.figure
          className={styles.lookPiece}
          data-category={garment.category}
          key={garment.id}
          initial={{ opacity: 0 }}
          animate={{ opacity: 1 }}
          exit={{ opacity: 0 }}
          transition={{
            duration: MOTION.duration.state,
            ease: MOTION.easing.enter,
          }}
        >
          <GarmentImage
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
      <h1 className={styles.srOnly}>{t.title}</h1>

      <div className={styles.workspace}>
        <section className={styles.canvas} id="look-preview" aria-labelledby="look-preview-title">
          <h2 className={styles.srOnly} id="look-preview-title">{t.currentLook}</h2>
          <p className={styles.srOnly} aria-live="polite">
            {t.piecesSelected(selectedGarments.length)}
          </p>

          <div className={styles.lookStage} data-empty={selectedGarments.length === 0}>
            {/* The day's weather for the member (ADR 0100), level with the view switch on the right. */}
            {mode === "member" ? (
              <div className={styles.weather}>
                <WeatherChip />
                <WeatherPick garments={workspace.garments} onWear={wearPicked} />
              </div>
            ) : null}
            {selectedGarments.length > 0 ? (
              <div className={styles.viewSwitch} role="group" aria-label={t.viewGroup}>
                {VIEWS.map((option) => (
                  <button
                    key={option.id}
                    className={styles.viewToggle}
                    type="button"
                    aria-pressed={view === option.id}
                    aria-label={option.label}
                    onClick={() => setView(option.id)}
                  >
                    {view === option.id ? (
                      <motion.span className={styles.viewActive} layoutId="compose-view" transition={{ type: "spring", stiffness: 420, damping: 36 }} />
                    ) : null}
                    <span className={styles.viewLabel}>{option.text}</span>
                  </button>
                ))}
              </div>
            ) : null}
            {/* Switching views crossfades instead of cutting. */}
            <AnimatePresence initial={false} mode="wait">
              <motion.div
                key={selectedGarments.length > 0 ? view : "flat"}
                className={styles.viewLayer}
                initial={{ opacity: 0 }}
                animate={{ opacity: 1 }}
                exit={{ opacity: 0 }}
                transition={{ duration: MOTION.duration.state, ease: MOTION.easing.enter }}
              >
                {view === "360" && selectedGarments.length > 0 ? (
                  stagePieces.length > 0 ? (
                    <LookModelView pieces={stagePieces} fallback={flatLook} />
                  ) : (
                    <LookTurntableLoader
                      garments={selectedGarments}
                      fallback={flatLook}
                    />
                  )
                ) : flatLook}
              </motion.div>
            </AnimatePresence>
            {selectedGarments.length === 0 ? (
              <p className={styles.emptyCanvas}>{t.chooseToBegin}</p>
            ) : null}
          </div>

          <section className={styles.selection} aria-labelledby="selected-pieces-title">
            <h3 className={styles.srOnly} id="selected-pieces-title">{t.selected}</h3>
            {/* Picked pieces as thumbnails with a remove button; their names are on the cards. */}
            <div className={styles.selectionBar}>
              {selectedGarments.length > 0 ? (
                <ul className={styles.selectedList}>
                  {selectedGarments.map((garment) => (
                    <li key={garment.id}>
                      <span className={styles.selectedImage}>
                        <GarmentImage src={garment.imageUrl} alt={garment.name} fill sizes="56px" />
                      </span>
                      <button
                        type="button"
                        className={styles.removePiece}
                        aria-label={t.removePiece(garment.name)}
                        onClick={() => removeSelectedGarment(garment)}
                      >
                        <svg viewBox="0 0 12 12" width="10" height="10" aria-hidden="true">
                          <path d="M2 2l8 8M10 2l-8 8" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round" />
                        </svg>
                      </button>
                    </li>
                  ))}
                </ul>
              ) : <span />}
              <div className={styles.selectionActions}>
                {mode === "member" || mode === "friend" ? (
                  <button
                    className={`${styles.saveAction} ${reveal.reveal}`}
                    type="button"
                    disabled={selectedGarments.length === 0}
                    onClick={() => {
                      pendingLookIdRef.current = null;
                      setIsSaveDialogOpen(true);
                    }}
                  >
                    <span className={reveal.label}>{mode === "friend" && friend ? t.sendTo(friend.name) : t.saveLook}</span>
                    {mode === "friend" ? <SendIcon /> : <BookmarkIcon />}
                  </button>
                ) : (
                  <Link className={styles.saveAction} href="/login?next=/outfits">
                    {t.signInToSave}
                  </Link>
                )}
                <button
                  ref={clearButtonRef}
                  className={`${styles.clearAction} ${reveal.reveal}`}
                  type="button"
                  disabled={selectedGarments.length === 0}
                  onClick={clearLook}
                >
                  <span className={reveal.label}>{t.clear}</span>
                  <ResetIcon />
                </button>
              </div>
            </div>

            {saveMessage ? (
              <div className={styles.persistenceStatus} aria-live="polite">
                <p>
                  {saveMessage.text}
                  {saveMessage.lookId ? (
                    <>
                      {" "}
                      <Link href={`/model?look=${encodeURIComponent(saveMessage.lookId)}`}>{t.seeOnModel}</Link>
                    </>
                  ) : null}
                </p>
              </div>
            ) : null}
          </section>
          <a className={styles.mobileJump} href="#garment-archive">{t.addPiecesJump}</a>
        </section>

        <section
          className={styles.archive}
          id="garment-archive"
          aria-labelledby="garment-archive-title"
        >
          <h2 className={styles.srOnly} id="garment-archive-title">{t.addPiecesHeading}</h2>

          {/* One row: a magnifier, then the categories. Opening the search widens it over the row. */}
          <div className={styles.archiveTop} data-search={searchOpen ? "open" : undefined}>
          <div className={styles.searchField}>
            <button
              type="button"
              ref={searchToggleRef}
              className={`${styles.searchToggle} ${reveal.named}`}
              aria-label={t.searchPieces}
              data-name={t.searchPieces}
              aria-expanded={searchOpen}
              aria-controls="compose-garment-search"
              onClick={(event) => {
                if (!searchOpen) {
                  setSearchOpen(true);
                  requestAnimationFrame(() => searchInputRef.current?.focus());
                } else if (searchQuery.trim()) {
                  searchInputRef.current?.focus();
                } else {
                  setSearchOpen(false);
                  if (event.detail > 0) event.currentTarget.blur();
                }
              }}
            >
              <svg viewBox="0 0 16 16" width="16" height="16" aria-hidden="true">
                <circle cx="7" cy="7" r="5" fill="none" stroke="currentColor" strokeWidth="1.4" />
                <path d="M11 11l3.5 3.5" stroke="currentColor" strokeWidth="1.4" strokeLinecap="round" />
              </svg>
            </button>
            <input
              id="compose-garment-search"
              ref={searchInputRef}
              type="search"
              autoComplete="off"
              aria-label={t.searchPieces}
              aria-controls="compose-garment-list"
              placeholder={t.searchPieces}
              value={searchQuery}
              inert={!searchOpen}
              onChange={(event) => setSearchQuery(event.target.value)}
              onKeyDown={(event) => {
                if (event.key !== "Escape") return;
                event.preventDefault();
                setSearchQuery("");
                setSearchOpen(false);
                searchToggleRef.current?.focus();
              }}
              onBlur={(event) => {
                // Folds back when left empty; typing keeps it open. The magnifier handles its own click.
                if (!event.currentTarget.value.trim() && event.relatedTarget !== searchToggleRef.current) {
                  setSearchOpen(false);
                }
              }}
            />
          </div>

          <div className={styles.filters} role="group" aria-label={t.filterGroup} inert={searchOpen}>
            {GARMENT_FILTERS.map((filter) => (
              <button
                type="button"
                aria-pressed={activeFilter === filter}
                onClick={(event) => {
                  setActiveFilter(filter);
                  // A pointer press should not leave the button focused (the keyboard keeps focus).
                  if (event.detail > 0) event.currentTarget.blur();
                }}
                ref={(node) => {
                  if (node) filterButtonRefs.current.set(filter, node);
                  else filterButtonRefs.current.delete(filter);
                }}
                key={filter}
              >
                {activeFilter === filter ? (
                  <motion.span
                    className={styles.filterActive}
                    layoutId="compose-filter"
                    transition={{ type: "spring", stiffness: 420, damping: 36 }}
                  />
                ) : null}
                <span className={styles.filterLabel}>{g.category(filter)}</span>
              </button>
            ))}
          </div>
          </div>

          <p className={styles.srOnly} role="status" aria-live="polite" aria-atomic="true">
            {t.piecesShown(visibleGarments.length, searchQuery.trim())}
          </p>

          <div
            className={styles.garmentList}
            id="compose-garment-list"
            role="region"
            aria-label={t.resultsRegion}
            tabIndex={0}
          >
            {visibleGarments.length > 0 ? visibleGarments.map((garment) => {
              const isSelected = selectedIds.includes(garment.id);
              return (
                <button
                  className={styles.garmentOption}
                  type="button"
                  aria-pressed={isSelected}
                  aria-label={(isSelected ? t.removeOption : t.addOption)(garment.name, g.category(garment.category))}
                  onClick={() => toggleGarment(garment)}
                  ref={(node) => {
                    if (node) garmentButtonRefs.current.set(garment.id, node);
                    else garmentButtonRefs.current.delete(garment.id);
                  }}
                  key={garment.id}
                >
                  <span className={styles.optionImage}>
                    <GarmentImage src={garment.imageUrl} alt="" fill sizes="(max-width: 760px) 42vw, 180px" />
                    {/* + to add, ✓ once picked; the whole card is the button. */}
                    <span className={styles.optionToggle} aria-hidden="true">
                      <AnimatePresence initial={false} mode="wait">
                        <motion.svg
                          key={isSelected ? "on" : "off"}
                          viewBox="0 0 12 12"
                          width="12"
                          height="12"
                          initial={{ scale: 0.4, rotate: -90, opacity: 0 }}
                          animate={{ scale: 1, rotate: 0, opacity: 1 }}
                          exit={{ scale: 0.4, rotate: 90, opacity: 0 }}
                          transition={{ duration: MOTION.duration.micro, ease: MOTION.easing.enter }}
                        >
                          <path
                            d={isSelected ? "M2.2 6.3l2.4 2.4 5.2-5.4" : "M6 1.5v9M1.5 6h9"}
                            fill="none"
                            stroke="currentColor"
                            strokeWidth="1.6"
                            strokeLinecap="round"
                            strokeLinejoin="round"
                          />
                        </motion.svg>
                      </AnimatePresence>
                    </span>
                  </span>
                  <span className={styles.optionCopy}>{garment.name}</span>
                </button>
              );
            }) : (
              <p className={styles.emptyResults}>{t.noMatch}</p>
            )}
          </div>

          {/* The saved look on screen can be deleted from here: a bin inside the menu, asked in place. */}
          {deletingLook && loadedLook ? (
            <div className={styles.savedLooksConfirm} role="group" aria-label={t.deleteGroup(loadedLook.name)}>
              <span>{deleteFailed ? t.deleteFailed : t.deleteConfirm(loadedLook.name)}</span>
              <button type="button" className={styles.savedLooksDelete} disabled={deleteBusy} onClick={() => removeLoadedLook(loadedLook)}>
                {deleteBusy ? t.deleting : t.delete}
              </button>
              <button type="button" disabled={deleteBusy} onClick={() => setDeletingLook(false)}>{t.cancel}</button>
            </div>
          ) : (
            <div className={styles.savedLooks}>
              <MorphSelect
                className={styles.savedLooksSelect}
                ariaLabel={t.savedLooks}
                value={loadedUnchanged ? loadedLook.id : ""}
                placeholder={loadedLook && !loadedUnchanged ? t.edited(loadedLook.name) : t.savedLooks}
                options={savedLooks.map((look) => ({ value: look.id, label: look.name }))}
                onChange={loadLook}
              />
              {loadedLook && mode === "member" ? (
                <button
                  type="button"
                  className={styles.savedLooksBin}
                  aria-label={t.deleteLook(loadedLook.name)}
                  onClick={() => {
                    setDeleteFailed(false);
                    setDeletingLook(true);
                  }}
                >
                  <svg viewBox="0 0 16 16" width="14" height="14" aria-hidden="true">
                    <path
                      d="M3 4.5h10M6.5 4.5V3h3v1.5M4.5 4.5l.6 8.5h5.8l.6-8.5M7 7v4M9 7v4"
                      fill="none"
                      stroke="currentColor"
                      strokeWidth="1.2"
                      strokeLinecap="round"
                      strokeLinejoin="round"
                    />
                  </svg>
                </button>
              ) : null}
            </div>
          )}
          <a className={styles.mobileJump} href="#look-preview">{t.viewLookJump}</a>
        </section>
      </div>

      <SaveLookDialog
        open={isSaveDialogOpen}
        onDismiss={() => setIsSaveDialogOpen(false)}
        onSave={handleSave}
        sendTo={mode === "friend" ? friend?.name : undefined}
      />
      <p className={styles.srOnly} aria-live="polite">{announcement}</p>
    </div>
  );
}
