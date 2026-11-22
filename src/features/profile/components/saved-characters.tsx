"use client";

import Image from "next/image";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useState, useTransition } from "react";
import { POINT_COST } from "@/features/credits/pricing";
import { buyCharacterSlot, chooseCharacter, deleteSavedCharacter } from "@/features/profile/actions/character";
import type { SavedCharacters } from "@/features/profile/services/member-character";
import styles from "@/features/profile/components/character-card.module.css";

// The saved characters beside the one in use (ADR 0098): press one to use it; delete asks once more.
// When every place is taken, one more can be bought for a point, for good.
interface SavedCharactersPanelProps extends SavedCharacters {
  // Opens the card's own "make a character" steps; the "+" place calls it.
  readonly onMake: () => void;
  readonly busy?: boolean;
}

export function SavedCharactersPanel({ saved, activeId, capacity, onMake, busy = false }: SavedCharactersPanelProps) {
  const router = useRouter();
  const [pending, startTransition] = useTransition();
  const [confirming, setConfirming] = useState<string | null>(null);
  const [note, setNote] = useState<React.ReactNode>("");
  // With every place taken, "+" first offers one more place; nothing is charged until "Add a place".
  const [offering, setOffering] = useState(false);
  if (saved.length === 0) return null;

  const full = capacity !== null && saved.length >= capacity;
  // Empty places still free, drawn faintly so the limit is visible.
  const open = capacity === null ? 0 : Math.max(capacity - saved.length, 0);
  // "+" sits in the first empty place (always last with no limit); with every place taken it is
  // one more place, and pressing it offers that place for a point.
  const press = full ? () => { setNote(""); setOffering(true); } : onMake;

  const run = (work: () => Promise<boolean>, failure: string) =>
    startTransition(async () => {
      setNote("");
      if (await work()) router.refresh();
      else setNote(failure);
    });

  function addPlace() {
    startTransition(async () => {
      setNote("");
      setOffering(false);
      const result = await buyCharacterSlot();
      if (result.status === "added" || result.status === "unlimited") router.refresh();
      else if (result.status === "points-short") setNote(<>A place costs {result.cost} point; you have {result.balance}. <Link href="/plans">Get points</Link></>);
      else setNote("Adding a place is unavailable right now. Try again soon.");
    });
  }

  return (
    <div className={styles.saved} aria-busy={pending}>
      <p className={styles.savedHead}>
        <span>Saved</span>
        <span className={styles.savedCount}>{capacity === null ? saved.length : `${saved.length} of ${capacity}`}</span>
      </p>
      <ul className={styles.savedGrid}>
        {saved.map((entry) => (
          <li key={entry.id} className={styles.savedItem} data-active={entry.id === activeId || undefined}>
            <button
              type="button"
              className={styles.savedPick}
              aria-pressed={entry.id === activeId}
              aria-label={entry.id === activeId ? "In use" : "Use this character"}
              disabled={pending}
              onClick={() => run(async () => (await chooseCharacter(entry.id)).ok, "Switching is unavailable right now.")}
            >
              <Image src={entry.url} alt="" width={28} height={56} unoptimized />
            </button>
            {confirming === entry.id ? (
              <button type="button" className={styles.savedConfirm} disabled={pending}
                onClick={() => { setConfirming(null); run(async () => (await deleteSavedCharacter(entry.id)).ok, "Deleting is unavailable right now."); }}>
                Delete
              </button>
            ) : (
              <button type="button" className={styles.savedDelete} aria-label="Delete this character" disabled={pending}
                onClick={() => setConfirming(entry.id)}>
                <svg viewBox="0 0 16 16" width="10" height="10" aria-hidden="true" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round">
                  <path d="M4 4l8 8M12 4l-8 8" />
                </svg>
              </button>
            )}
          </li>
        ))}
        <li className={styles.savedItem}>
            <button type="button" className={styles.savedMake} aria-label={full ? "Add a place" : "Make a new character"}
              aria-expanded={full ? offering : undefined} disabled={pending || busy} onClick={press}>
              <svg viewBox="0 0 16 16" width="14" height="14" aria-hidden="true" fill="none" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round">
                <path d="M8 3v10M3 8h10" />
              </svg>
            </button>
          </li>
        {Array.from({ length: Math.min(Math.max(open - 1, 0), 8) }, (_, index) => <li key={`open-${index}`} className={styles.savedOpen} aria-hidden="true" />)}
      </ul>
      {full && offering ? (
        <div className={styles.savedOffer} role="group" aria-label="Add a place">
          <p>All {capacity} places are taken. One more place costs {POINT_COST.characterSlot} point and stays yours.</p>
          <div className={styles.savedOfferActions}>
            <button type="button" className={styles.savedAdd} disabled={pending} onClick={addPlace}>Add a place · {POINT_COST.characterSlot} point</button>
            <button type="button" className={styles.savedCancel} onClick={() => setOffering(false)}>Cancel</button>
          </div>
        </div>
      ) : null}
      {note ? <p className={styles.savedNote} role="status">{note}</p> : null}
    </div>
  );
}
