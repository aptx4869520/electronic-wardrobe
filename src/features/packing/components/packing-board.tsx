"use client";

import { DatePicker } from "@/components/date-picker/date-picker";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useMemo, useState, useTransition } from "react";
import { GarmentImage } from "@/features/garments/components/garment-image";
import { GARMENT_FILTER_LABELS } from "@/features/garments/filter";
import type { GarmentCategory } from "@/features/garments/types";
import { createPackingList, deletePackingList, setPackingPacked, setPackingPiece } from "@/features/packing/actions/packing";
import type { PackingList } from "@/features/packing/repositories/postgres-packing-repository";
import { garmentHasPhoto } from "@/features/wardrobe/member-wardrobe";
import styles from "@/features/packing/components/packing-board.module.css";

export interface PackingPiece {
  readonly id: string;
  readonly name: string;
  readonly category: GarmentCategory;
  readonly imageUrl: string;
}

const DAY = new Intl.DateTimeFormat("en-GB", { day: "numeric", month: "short", timeZone: "UTC" });
const day = (value: string) => DAY.format(new Date(`${value}T00:00:00Z`));
function dates(list: Pick<PackingList, "startsOn" | "endsOn">): string | null {
  if (list.startsOn && list.endsOn) return `${day(list.startsOn)} – ${day(list.endsOn)}`;
  return list.startsOn ? `From ${day(list.startsOn)}` : list.endsOn ? `Until ${day(list.endsOn)}` : null;
}

// Packing lists (ADR 0099): lists on the left, the chosen one on the right with its pieces to tick off
// and the wardrobe to add from. Changes show at once and are saved behind them.
export function PackingBoard({ lists: initial, pieces }: { readonly lists: readonly PackingList[]; readonly pieces: readonly PackingPiece[] }) {
  const router = useRouter();
  const [lists, setLists] = useState(initial);
  const [chosenId, setChosenId] = useState<string | null>(initial[0]?.id ?? null);
  const [pending, startTransition] = useTransition();
  const [message, setMessage] = useState("");
  const [draft, setDraft] = useState({ name: "", startsOn: "", endsOn: "" });
  const [search, setSearch] = useState("");
  const [confirmDelete, setConfirmDelete] = useState(false);
  const byId = useMemo(() => new Map(pieces.map((piece) => [piece.id, piece])), [pieces]);
  const chosen = lists.find((list) => list.id === chosenId) ?? null;

  // Shows the change, saves it, and puts the page back if saving failed.
  function change(next: (current: readonly PackingList[]) => readonly PackingList[], save: () => Promise<{ ok: boolean; message?: string }>) {
    const before = lists;
    setLists(next);
    setMessage("");
    startTransition(async () => {
      const result = await save();
      if (!result.ok) {
        setLists(before);
        setMessage(result.message ?? "That did not save. Try again.");
      }
    });
  }

  const onList = (listId: string, update: (items: PackingList["items"]) => PackingList["items"]) =>
    (current: readonly PackingList[]) => current.map((list) => (list.id === listId ? { ...list, items: update(list.items) } : list));

  function create() {
    if (!draft.name.trim()) return;
    setMessage("");
    startTransition(async () => {
      const result = await createPackingList(draft);
      if (!result.ok || !result.id) { setMessage(result.ok ? "The list could not be made." : result.message); return; }
      const made: PackingList = { id: result.id, name: draft.name.trim(), startsOn: draft.startsOn || null, endsOn: draft.endsOn || null, items: [] };
      setLists((current) => [made, ...current]);
      setChosenId(made.id);
      setDraft({ name: "", startsOn: "", endsOn: "" });
      router.refresh();
    });
  }

  function remove(listId: string) {
    setConfirmDelete(false);
    const rest = lists.filter((list) => list.id !== listId);
    change(() => rest, () => deletePackingList({ listId }));
    setChosenId(rest[0]?.id ?? null);
  }

  const packed = chosen ? chosen.items.filter((item) => item.packed).length : 0;
  const onChosen = new Set(chosen?.items.map((item) => item.garmentId) ?? []);
  const query = search.trim().toLowerCase();
  const addable = pieces.filter((piece) => !onChosen.has(piece.id)
    && (!query || `${piece.name} ${GARMENT_FILTER_LABELS[piece.category]}`.toLowerCase().includes(query)));

  return (
    <div className={styles.board} aria-busy={pending}>
      <aside className={styles.rail}>
        <h1 className={styles.title}>Packing</h1>
        <ul className={styles.lists}>
          {lists.map((list) => (
            <li key={list.id}>
              <button type="button" className={styles.listButton} aria-pressed={list.id === chosenId}
                onClick={() => { setChosenId(list.id); setConfirmDelete(false); }}>
                <span className={styles.listName}>{list.name}</span>
                <span className={styles.listMeta}>
                  {[dates(list), `${list.items.filter((item) => item.packed).length}/${list.items.length} packed`].filter(Boolean).join(" · ")}
                </span>
              </button>
            </li>
          ))}
        </ul>
        <form className={styles.newList} onSubmit={(event) => { event.preventDefault(); create(); }}>
          <p className={styles.label}>New list</p>
          <input value={draft.name} onChange={(event) => setDraft({ ...draft, name: event.target.value })} placeholder="Weekend in Tainan" maxLength={80} aria-label="List name" />
          <div className={styles.dates}>
            <div><span>From</span><DatePicker label="From" value={draft.startsOn} max={draft.endsOn || undefined} onChange={(startsOn) => setDraft({ ...draft, startsOn })} /></div>
            <div><span>To</span><DatePicker label="To" value={draft.endsOn} min={draft.startsOn || undefined} onChange={(endsOn) => setDraft({ ...draft, endsOn })} /></div>
          </div>
          <button type="submit" className={styles.primary} disabled={!draft.name.trim() || pending}>Make the list</button>
        </form>
      </aside>

      <section className={styles.main} aria-label={chosen ? chosen.name : "Packing list"}>
        {message ? <p className={styles.message} role="status">{message}</p> : null}
        {chosen ? (
          <>
            <header className={styles.head}>
              <div>
                <h2>{chosen.name}</h2>
                {dates(chosen) ? <p className={styles.listMeta}>{dates(chosen)}</p> : null}
              </div>
              {confirmDelete ? (
                <div className={styles.confirm}>
                  <button type="button" className={styles.danger} onClick={() => remove(chosen.id)}>Delete list</button>
                  <button type="button" className={styles.quiet} onClick={() => setConfirmDelete(false)}>Keep</button>
                </div>
              ) : (
                <button type="button" className={styles.quiet} onClick={() => setConfirmDelete(true)}>Delete</button>
              )}
            </header>

            <div className={styles.progress}>
              <p><strong>{packed}</strong> of {chosen.items.length} packed</p>
              <span className={styles.bar} aria-hidden="true">
                <span style={{ width: `${chosen.items.length ? (packed / chosen.items.length) * 100 : 0}%` }} />
              </span>
            </div>

            {chosen.items.length ? (
              <ul className={styles.items}>
                {chosen.items.map((item) => {
                  const piece = byId.get(item.garmentId);
                  if (!piece) return null;
                  return (
                    <li key={item.garmentId} className={styles.item} data-packed={item.packed || undefined}>
                      <label className={styles.tick}>
                        <input type="checkbox" checked={item.packed}
                          onChange={(event) => {
                            const value = event.target.checked;
                            change(onList(chosen.id, (items) => items.map((entry) => (entry.garmentId === item.garmentId ? { ...entry, packed: value } : entry))),
                              () => setPackingPacked({ listId: chosen.id, garmentId: item.garmentId, packed: value }));
                          }} />
                        <span className={styles.thumb}>{garmentHasPhoto(piece) ? <GarmentImage src={piece.imageUrl} alt="" fill sizes="40px" /> : piece.name.slice(0, 1).toUpperCase()}</span>
                        <span className={styles.itemName}>{piece.name}</span>
                      </label>
                      <button type="button" className={styles.removeItem} aria-label={`Take ${piece.name} off the list`}
                        onClick={() => change(onList(chosen.id, (items) => items.filter((entry) => entry.garmentId !== item.garmentId)),
                          () => setPackingPiece({ listId: chosen.id, garmentId: item.garmentId, onList: false }))}>
                        ×
                      </button>
                    </li>
                  );
                })}
              </ul>
            ) : <p className={styles.empty}>Nothing on this list yet. Add pieces from your wardrobe below.</p>}

            <div className={styles.add}>
              <p className={styles.label}>Add from your wardrobe</p>
              <input type="search" value={search} onChange={(event) => setSearch(event.target.value)} placeholder="Find a piece" aria-label="Find a piece to add" />
              {pieces.length === 0 ? (
                <p className={styles.empty}>Your wardrobe is empty. <Link href="/closet/new">Add a piece</Link> first.</p>
              ) : (
                <ul className={styles.addGrid}>
                  {addable.slice(0, 60).map((piece) => (
                    <li key={piece.id}>
                      <button type="button" className={styles.addPiece}
                        onClick={() => change(onList(chosen.id, (items) => [...items, { garmentId: piece.id, packed: false }]),
                          () => setPackingPiece({ listId: chosen.id, garmentId: piece.id, onList: true }))}>
                        <span className={styles.thumb}>{garmentHasPhoto(piece) ? <GarmentImage src={piece.imageUrl} alt="" fill sizes="40px" /> : piece.name.slice(0, 1).toUpperCase()}</span>
                        <span className={styles.itemName}>{piece.name}</span>
                        <span aria-hidden="true" className={styles.plus}>+</span>
                      </button>
                    </li>
                  ))}
                </ul>
              )}
            </div>
          </>
        ) : (
          <p className={styles.empty}>Make a list for your next trip, then add the pieces to take and tick them off as you pack.</p>
        )}
      </section>
    </div>
  );
}
