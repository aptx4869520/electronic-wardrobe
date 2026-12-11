"use client";

import { useRouter } from "next/navigation";
import { useEffect, useRef, useState, useSyncExternalStore, useTransition, type ComponentProps, type ReactNode } from "react";
import { MorphSelect } from "@/components/morph-select/morph-select";
import { requireFilled } from "@/components/required-field/required-field";
import { FeedbackIcon, feedbackHost, useActionFeedback } from "@/components/action-feedback/action-feedback";
import { BodyIcon, CheckIcon, CloseIcon, LinkIcon, NoteIcon, OpenIcon, PictureIcon, PlusIcon, ScissorsIcon, TagIcon, TrashIcon, BookmarkIcon, HangerIcon } from "@/components/icons/action-icons";
import type { BodySpec } from "@/features/try-on/body/body-model";
import { canTryOnWish, WishTryOn, type WishPairPiece } from "@/features/wishlist/components/wish-try-on";
import { localDay } from "@/features/calendar/calendar-day";
import { GARMENT_CATEGORIES } from "@/features/garments/constants";
import { useCurrencySymbol, usePrice } from "@/features/preferences/components/price-format";
import type { GarmentCategory } from "@/features/garments/types";
import { shrinkPhoto } from "@/features/profile/components/shrink-photo";
import { addWish, boughtWish, removeWish, setWishImage } from "@/features/wishlist/actions/wishes";
import type { Wish } from "@/features/wishlist/repositories/postgres-wish-repository";
import { wishPictureKind, type WishPictureKind } from "@/features/wishlist/wish-picture";
import { useMessages } from "@/i18n/client";
import styles from "@/features/wishlist/components/wishlist.module.css";
import { garmentWords } from "@/features/garments/garment-words";

const EMPTY = { name: "", category: "", brand: "", price: "", url: "", note: "" };

// "uniqlo.com" from a shop link, for the link's label.
function shopName(url: string): string {
  try {
    return new URL(url).hostname.replace(/^www\./, "");
  } catch {
    return "Shop";
  }
}

const PICTURE_TYPES = "image/jpeg,image/png,image/webp,image/heic,image/heif";

// Sends a picture for a wish, shrunk in the browser first. The new address, or a sentence to show.
async function sendWishImage(id: string, file: File, tooLarge: string): Promise<{ ok: true; imageUrl: string | null } | { ok: false; message: string }> {
  const blob = await shrinkPhoto(file);
  if (!blob) return { ok: false, message: tooLarge };
  const form = new FormData();
  form.set("id", id);
  form.set("image", blob, "wish");
  const result = await setWishImage(form);
  return result.ok ? { ok: true, imageUrl: result.imageUrl ?? null } : { ok: false, message: result.message };
}

// Asks for the picture cut out, or as the photo it was (ADR 0114). `changed`: it was replaced meanwhile.
async function showWishPicture(id: string, show: WishPictureKind): Promise<{ ok: true; imageUrl: string } | { ok: false; changed: boolean }> {
  try {
    const response = await fetch(`/api/wish-image/${encodeURIComponent(id)}`, {
      method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ show }),
    });
    if (!response.ok) return { ok: false, changed: response.status === 409 || response.status === 404 };
    return { ok: true, imageUrl: ((await response.json()) as { imageUrl: string }).imageUrl };
  } catch {
    return { ok: false, changed: false };
  }
}

// The wish's picture, or a place to add one: from the shop's page or a photo (owner, 2026-11-23).
function WishPicture({ wish, cutting, onImage, onShow, onFailure }: {
  readonly wish: Wish;
  readonly cutting: boolean;
  readonly onImage: (imageUrl: string | null) => void;
  readonly onShow: (kind: WishPictureKind) => void;
  readonly onFailure: (message: string) => void;
}) {
  const input = useRef<HTMLInputElement>(null);
  const t = useMessages().wishes;
  const [pending, startTransition] = useTransition();
  const { imageUrl } = wish;
  const cutout = imageUrl !== null && wishPictureKind(imageUrl) === "cutout";
  const switchWords = cutout ? t.showPhoto : t.cutOut;

  function choose(file: File | undefined) {
    if (!file) return;
    startTransition(async () => {
      const result = await sendWishImage(wish.id, file, t.tooLarge);
      if (result.ok) onImage(result.imageUrl);
      else onFailure(result.message);
    });
  }

  return (
    <div className={styles.wishPicture} data-empty={!imageUrl || undefined} data-cutting={cutting || undefined} aria-busy={pending || cutting}>
      {imageUrl ? (
        // A private, versioned address served by the app; next/image would only re-encode it.
        // eslint-disable-next-line @next/next/no-img-element
        <img key={imageUrl} src={imageUrl} alt={wish.name} loading="lazy" />
      ) : null}
      {imageUrl ? (
        <span className={styles.wishPictureTools}>
          <button type="button" className={styles.wishIcon} data-says={switchWords} aria-label={`${switchWords}：${wish.name}`} disabled={pending || cutting}
            onClick={() => onShow(cutout ? "photo" : "cutout")}>
            {cutting ? <span className={styles.wishPictureBusy} aria-hidden="true" /> : cutout ? <PictureIcon /> : <ScissorsIcon />}
          </button>
          <button type="button" className={styles.wishIcon} data-says={t.picture} aria-label={t.pictureChange(wish.name)} disabled={pending} onClick={() => input.current?.click()}>
            {pending ? <span className={styles.wishPictureBusy} aria-hidden="true" /> : <PlusIcon />}
          </button>
        </span>
      ) : (
        <button type="button" className={styles.wishPictureAdd} disabled={pending} onClick={() => input.current?.click()} aria-label={`${t.addPicture}: ${wish.name}`}>
          {pending ? <span className={styles.wishPictureBusy} aria-hidden="true" /> : <PlusIcon />}
          <span>{pending ? t.adding : t.addPicture}</span>
        </button>
      )}
      <input ref={input} type="file" hidden accept={PICTURE_TYPES} onChange={(event) => { choose(event.target.files?.[0]); event.target.value = ""; }} />
    </div>
  );
}

// A ticket's number: four digits from the wish's own ID, so it stays when other wishes go.
const ticketNumber = (id: string) => String(Number.parseInt(id.slice(5, 13), 16) % 10_000).padStart(4, "0");

// The day it was written down, where the member is; the server does not know where, so it comes after.
const never = () => () => undefined;
function WrittenOn({ at }: { readonly at: string }) {
  const here = useSyncExternalStore(never, () => true, () => false);
  return <time dateTime={at}>{here ? localDay(new Date(at)).slice(5).replace("-", "/") : ""}</time>;
}

// How long the stub takes to come off before the new piece opens (`.ticketStub`, wish-tear).
const TEAR_MS = 950;

// One wish as a kitchen's order ticket on its rail (ADR 0114): where to buy it, "Bought it" (the stub
// comes off and it becomes a piece, bought today), and remove.
function WishTicket({ wish, onGone, onImage, onShow, pieces, body, fresh, cutting }: {
  readonly wish: Wish;
  readonly onGone: (message?: string) => void;
  readonly onImage: (imageUrl: string | null) => void;
  readonly onShow: (kind: WishPictureKind) => void;
  readonly pieces: readonly WishPairPiece[];
  readonly body: BodySpec | null;
  // Just written down: it prints.
  readonly fresh: boolean;
  readonly cutting: boolean;
}) {
  const [trying, setTrying] = useState(false);
  const [torn, setTorn] = useState(false);
  const formatPrice = usePrice();
  const t = useMessages().wishes;
  const g = garmentWords(useMessages().garment);
  const about = [wish.category ? g.category(wish.category) : null, wish.brand].filter(Boolean).join("｜");
  const router = useRouter();
  const bought = useActionFeedback();
  const row = useRef<HTMLLIElement>(null);
  const [category, setCategory] = useState<GarmentCategory | "">(wish.category ?? "");
  const [askCategory, setAskCategory] = useState(false);
  const [confirmRemove, setConfirmRemove] = useState(false);

  async function buy() {
    if (torn) return;
    if (!wish.category && !category) {
      if (askCategory) requireFilled(row.current);
      setAskCategory(true);
      return;
    }
    let garmentId: string | undefined;
    const ok = await bought.run(async () => {
      const result = await boughtWish({ id: wish.id, day: localDay(), category: category || null });
      if (!result.ok) { onGone(result.message); return false; }
      garmentId = result.garmentId;
      return true;
    });
    if (!ok || !garmentId) return;
    // Once the stub is off, the new piece opens in the closet, where its photo can be added.
    setTorn(true);
    window.setTimeout(() => router.push(`/closet?item=${encodeURIComponent(garmentId as string)}`), TEAR_MS);
  }

  return (
    <li ref={row} className={styles.wish}>
      <div className={styles.ticket} data-fresh={fresh || undefined} data-torn={torn || undefined} data-asking={askCategory || undefined}>
        <div className={styles.ticketMain}>
          <span className={styles.ticketPaper} aria-hidden="true" />
          <div className={styles.ticketHead}><span aria-hidden="true">No.{ticketNumber(wish.id)}</span><WrittenOn at={wish.createdAt} /></div>
          <WishPicture wish={wish} cutting={cutting} onImage={onImage} onShow={onShow} onFailure={(message) => onGone(message)} />
          {confirmRemove ? (
            <span className={styles.wishConfirm}>
              <button type="button" className={styles.wishRemove} onClick={async () => {
                const result = await removeWish({ id: wish.id });
                onGone(result.ok ? undefined : result.message);
              }}>{t.remove}</button>
              <button type="button" className={styles.wishIcon} aria-label={t.keepIt} onClick={() => setConfirmRemove(false)}><CloseIcon /></button>
            </span>
          ) : (
            <button type="button" className={`${styles.wishIcon} ${styles.wishTrash}`} aria-label={`${t.remove}：${wish.name}`} onClick={() => setConfirmRemove(true)}>
              <TrashIcon />
            </button>
          )}
          <div className={styles.wishMain}>
            <span className={styles.wishName}>{wish.name}</span>
            {about ? <span className={styles.wishAbout}>{about}</span> : null}
            {wish.note ? <span className={styles.wishNote}>{wish.note}</span> : null}
            {askCategory ? (
              <div className={styles.wishAsk}>
                <span data-required-mark>{t.whatKind}</span>
                <MorphSelect className={styles.wishSelect} ariaLabel={t.whatKind} required value={category} placeholder={t.choose}
                  options={GARMENT_CATEGORIES.map((value) => ({ value, label: g.category(value) }))} onChange={(value) => setCategory(value as GarmentCategory)} />
              </div>
            ) : null}
          </div>
        </div>
        <div className={styles.ticketStub}>
          <span className={styles.stubPaper} aria-hidden="true" />
          {/* The price, and what can be done as icons that say their names when pointed at. */}
          <span className={styles.wishPrice} data-none={wish.price == null || undefined}>{wish.price != null ? formatPrice(wish.price) : "—"}</span>
          <div className={styles.wishActions}>
            {canTryOnWish(wish) ? (
              <button type="button" className={styles.wishIcon} data-says={t.tryOn} aria-label={`${t.tryOn}：${wish.name}`} onClick={() => setTrying(true)}><BodyIcon /></button>
            ) : null}
            {wish.url ? (
              <a className={styles.wishIcon} data-says={shopName(wish.url)} href={wish.url} target="_blank" rel="noopener noreferrer nofollow" aria-label={`${t.whereToBuy}：${wish.name}（${shopName(wish.url)}）`}><OpenIcon /></a>
            ) : null}
            <button type="button" className={`${styles.wishIcon} ${styles.wishBought} ${feedbackHost}`} data-says={t.bought} aria-label={`${t.boughtTitle}：${wish.name}`} onClick={() => void buy()} disabled={bought.busy}>
              <FeedbackIcon state={bought.state} round={bought.round}><CheckIcon /></FeedbackIcon>
            </button>
          </div>
        </div>
      </div>
      {trying ? <WishTryOn wish={wish} pieces={pieces} body={body} onClose={() => setTrying(false)} /> : null}
    </li>
  );
}

// Closet → Wishlist, the member's own wishes (ADR 0099): things to buy, written down like a piece.
export function WishesPanel({ wishes: initial, pieces = [], body = null }: {
  readonly wishes: readonly Wish[];
  // The member's pieces with a photo, to wear a wish with (owner, 2026-11-23), and their body.
  readonly pieces?: readonly WishPairPiece[];
  readonly body?: BodySpec | null;
}) {
  const [wishes, setWishes] = useState(initial);
  const currencySymbol = useCurrencySymbol();
  const t = useMessages().wishes;
  const g = garmentWords(useMessages().garment);
  const [draft, setDraft] = useState(EMPTY);
  const [picture, setPicture] = useState<File | null>(null);
  const [pictureUrl, setPictureUrl] = useState<string | null>(null);
  const pictureInput = useRef<HTMLInputElement>(null);

  // The chosen picture's preview; the old one is let go when replaced or when this closes.
  useEffect(() => () => { if (pictureUrl) URL.revokeObjectURL(pictureUrl); }, [pictureUrl]);
  function choosePicture(file: File | null) {
    setPicture(file);
    setPictureUrl(file ? URL.createObjectURL(file) : null);
  }
  const [message, setMessage] = useState("");
  const [pending, startTransition] = useTransition();
  const added = useActionFeedback();
  // Wishes whose picture is being cut out, and the ones just written down, which print.
  const [cutting, setCutting] = useState<ReadonlySet<string>>(new Set());
  const [fresh, setFresh] = useState<ReadonlySet<string>>(new Set());

  const setImage = (id: string, imageUrl: string | null) =>
    setWishes((current) => current.map((wish) => (wish.id === id ? { ...wish, imageUrl } : wish)));

  // The photo shows at once; its cutout takes its place when it is ready.
  async function show(id: string, kind: WishPictureKind) {
    setMessage("");
    setCutting((current) => new Set(current).add(id));
    const result = await showWishPicture(id, kind);
    setCutting((current) => new Set([...current].filter((entry) => entry !== id)));
    if (result.ok) setImage(id, result.imageUrl);
    else if (!result.changed) setMessage(t.cutFailed);
  }

  function add() {
    setMessage("");
    startTransition(async () => {
      await added.run(async () => {
        const result = await addWish({ ...draft, category: draft.category || null, price: draft.price.trim() === "" ? null : Number(draft.price) });
        if (!result.ok || !result.wish) { setMessage(result.ok ? t.notKept : result.message); return false; }
        let made: Wish = result.wish;
        // The picture follows the wish; the wish is kept even if its picture could not be.
        if (picture) {
          const sent = await sendWishImage(made.id, picture, t.tooLarge);
          if (sent.ok) made = { ...made, imageUrl: sent.imageUrl };
          else setMessage(t.pictureNotKept(sent.message));
        }
        setFresh((current) => new Set(current).add(made.id));
        setWishes((current) => [made, ...current]);
        if (made.imageUrl) void show(made.id, "cutout");
        setDraft(EMPTY);
        choosePicture(null);
        return true;
      });
    });
  }

  // Everything but the name waits as an icon; one that is pressed, or holds something, is open.
  const extra = (key: "price" | "brand" | "url" | "note", icon: ReactNode, label: string, says: string, more: ComponentProps<"input"> = {}) => (
    <label className={styles.quickExtra} data-key={key} data-filled={draft[key] !== "" || undefined} data-says={says}>
      {icon}
      {/* On a phone nothing is pointed at, so the open field says what it is. */}
      <input {...field(key)} aria-label={label} placeholder={says} {...more} />
    </label>
  );

  const field = (key: keyof typeof EMPTY) => ({
    value: draft[key],
    onChange: (event: { target: { value: string } }) => setDraft({ ...draft, [key]: event.target.value }),
  });

  return (
    <section className={styles.wishes} aria-labelledby="wishes-title">
      <h2 id="wishes-title" className={styles.sectionHead}>{t.title}</h2>
      {/* One short line (owner, 2026-12-11): a name is enough; the rest are icons that open where they are. */}
      <form className={styles.quick} onSubmit={(event) => { event.preventDefault(); add(); }}>
        <div className={styles.quickLine}>
          <button type="button" className={styles.quickPicture} data-filled={pictureUrl ? true : undefined} data-says={t.picture}
            onClick={() => pictureInput.current?.click()} aria-label={picture ? t.pictureChange(picture.name) : t.pictureAdd}>
            {pictureUrl ? (
              // A local preview; next/image cannot read blob: addresses.
              // eslint-disable-next-line @next/next/no-img-element
              <img src={pictureUrl} alt="" />
            ) : <PictureIcon />}
          </button>
          <input ref={pictureInput} type="file" hidden accept={PICTURE_TYPES} onChange={(event) => choosePicture(event.target.files?.[0] ?? null)} />
          <input {...field("name")} className={styles.quickName} placeholder={t.name} maxLength={120} aria-label={t.name} autoComplete="off" required />
          <button type="submit" className={`${styles.quickAdd} ${feedbackHost}`} data-says={t.keep} aria-label={t.keep} disabled={pending}>
            <FeedbackIcon state={added.state} round={added.round}><PlusIcon /></FeedbackIcon>
          </button>
        </div>
        <div className={styles.quickExtras}>
          <span className={styles.quickExtra} data-key="category" data-filled={draft.category !== "" || undefined} data-says={t.category}>
            <HangerIcon />
            {draft.category ? <span>{g.category(draft.category)}</span> : null}
            <MorphSelect className={styles.quickCategory} singleLine={false} ariaLabel={t.category} value={draft.category} placeholder={t.category}
              options={[{ value: "", label: "—" }, ...GARMENT_CATEGORIES.map((value) => ({ value, label: g.category(value) }))]} onChange={(category) => setDraft({ ...draft, category })} />
          </span>
          {extra("price", <TagIcon />, t.priceLabel(currencySymbol), t.price(currencySymbol), { inputMode: "numeric", pattern: "[0-9]*" })}
          {extra("brand", <BookmarkIcon />, t.brand, t.brand, { maxLength: 80 })}
          {extra("url", <LinkIcon />, t.linkLabel, t.linkLabel, { type: "url", maxLength: 500, placeholder: "https://" })}
          {extra("note", <NoteIcon />, t.note, t.note, { maxLength: 280 })}
        </div>
      </form>
      {message ? <p className={styles.message} role="alert">{message}</p> : null}
      {wishes.length ? (
        <ul className={styles.wishList}>
          {wishes.map((wish) => (
            <WishTicket key={wish.id} wish={wish} pieces={pieces} body={body} fresh={fresh.has(wish.id)} cutting={cutting.has(wish.id)}
              onImage={(imageUrl) => { setImage(wish.id, imageUrl); if (imageUrl) void show(wish.id, "cutout"); }}
              onShow={(kind) => void show(wish.id, kind)} onGone={(failure) => {
              if (failure) { setMessage(failure); return; }
              setWishes((current) => current.filter((entry) => entry.id !== wish.id));
            }} />
          ))}
        </ul>
      ) : <p className={styles.owner}>{t.empty}</p>}
    </section>
  );
}
