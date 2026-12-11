import { ArchiveIcon, CalendarIcon, HeartIcon, LinkIcon, TrashIcon } from "@/components/icons/action-icons";
import { useArchiveAllowed } from "@/features/garments/components/archive-access";
import { ArchiveDialog } from "@/features/garments/components/archive-dialog";
import { DatePicker, todayIso } from "@/components/date-picker/date-picker";
import { wearPieceOnDay } from "@/features/calendar/actions/calendar";
import { FeedbackIcon, feedbackHost, useActionFeedback } from "@/components/action-feedback/action-feedback";
import { localDay } from "@/features/calendar/calendar-day";
import { useSavedPieces } from "@/features/wishlist/components/saved-pieces-context";
import { GarmentImage } from "@/features/garments/components/garment-image";
import { AnimatePresence, motion } from "motion/react";
import { useRouter } from "next/navigation";
import { useEffect, useRef, useState } from "react";
import { deleteGarment, lookNamesForGarment, setGarmentDetail, setGarmentPurchaseDate, setGarmentHiddenFromFriends, setGarmentPriceAndStyles, setGarmentSubcategory, type GarmentDetailField } from "@/features/garments/actions/garment-actions";
import { useCurrencySymbol, usePrice } from "@/features/preferences/components/price-format";
import { GARMENT_CATEGORIES, GARMENT_SEASONS, MAX_PURCHASE_PRICE, sizeLabel, keepsSize, subcategoriesOf } from "@/features/garments/constants";
import { StyleSelect } from "@/features/garments/components/style-select";
import { GarmentSizesControl } from "@/features/garments/components/garment-sizes-control";
import { sizeKindOf, drawingCutOf } from "@/features/garments/measurements";
import { collectionCode, parseCollection, readCollection } from "@/features/garments/collection";
import { BrandSelect, ColorSelect, MaterialSelect, SizeSelect } from "@/features/garments/components/brand-color-select";
import { PriceInput } from "@/components/price-input/price-input";
import { garmentBackImageUrl } from "@/features/garments/garment-images";
import { GarmentTiltView } from "@/features/presentation-3d/components/garment-tilt-view";
import { PhotoVersionButton, PhotoVersionMessage, usePhotoVersion } from "@/features/garments/components/photo-version-control";
import { TouchUpActions, TouchUpButton, TouchUpMessage, TouchUpStage, useTouchUp } from "@/features/garments/components/touch-up-control";
import { GarmentAddPhoto } from "@/features/garments/components/garment-add-photo";
import { garmentHasPhoto } from "@/features/wardrobe/member-wardrobe";
import type { Garment, GarmentCategory, GarmentStyle } from "@/features/garments/types";
import { MorphSelect } from "@/components/morph-select/morph-select";
import { useMessages } from "@/i18n/client";
import { MOTION } from "@/lib/config/motion";
import styles from "@/features/garments/components/closet.module.css";
import { garmentWords } from "@/features/garments/garment-words";

interface GarmentDetailContentProps {
  readonly garment: Garment;
  // True for a signed-in member's own garment; the demo wardrobe is read-only.
  readonly canEdit?: boolean;
  // Brands the member has written in before (ownBrands), for the Brand list.
  readonly ownBrands?: readonly string[];
}

interface GarmentImage {
  readonly label: string;
  readonly src: string;
}

function getGarmentImages(garment: Garment): readonly GarmentImage[] {
  const backImage = garmentBackImageUrl(garment);
  // A garment photographed only from the front has no separate back image to offer.
  if (backImage === garment.imageUrl) return [{ label: "Front", src: garment.imageUrl }];

  return [
    { label: "Front", src: garment.imageUrl },
    { label: "Back", src: backImage },
  ];
}

// Friends see every piece unless it is hidden here (ADR 0030); looks that include it are hidden too.
function FriendPrivacyControl({ garmentId, hidden }: { readonly garmentId: string; readonly hidden: boolean }) {
  const router = useRouter();
  const t = useMessages().closet.detail;
  const [value, setValue] = useState(hidden);
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState("");
  // The new state is named for a moment after a change, then the switch speaks for itself.
  const [flash, setFlash] = useState(false);
  const flashTimer = useRef<ReturnType<typeof setTimeout> | undefined>(undefined);
  useEffect(() => () => clearTimeout(flashTimer.current), []);

  async function change(next: boolean) {
    setBusy(true);
    setMessage("");
    setValue(next);
    clearTimeout(flashTimer.current);
    setFlash(true);
    flashTimer.current = setTimeout(() => setFlash(false), 1600);
    const result = await setGarmentHiddenFromFriends({ garmentId, hidden: next });
    setBusy(false);
    if (!result.ok) {
      setValue(!next);
      setFlash(false);
      setMessage(result.message);
      return;
    }
    router.refresh();
  }

  // Laid out as one more row of the record: the switch is on while friends can see the piece.
  return (
    <div className={styles.detailPrivacy}>
      <span className={styles.detailPrivacyLabel} id={`friends-${garmentId}`}>{t.fields.friends}</span>
      <button
        type="button"
        role="switch"
        className={styles.detailSwitch}
        aria-checked={!value}
        aria-labelledby={`friends-${garmentId}`}
        aria-describedby={`friends-tip-${garmentId}`}
        disabled={busy}
        onClick={() => change(!value)}
      >
        <span className={styles.detailSwitchTrack} aria-hidden="true" />
        <span className={styles.detailSwitchState} data-visible={flash} aria-hidden="true">
          {value ? t.hidden : t.shown}
        </span>
        <span className={styles.detailSwitchTip} id={`friends-tip-${garmentId}`} role="tooltip">
          {value ? t.tipHidden : t.tipShown}
        </span>
      </button>
      {message ? <p role="alert">{message}</p> : null}
    </div>
  );
}

// Moves the piece to the archive (owner, 2026-11-26), Plus and Pro: in the record's icon row.
function ArchiveControl({ garment }: { readonly garment: Garment }) {
  const t = useMessages().closet.archive;
  const router = useRouter();
  const [open, setOpen] = useState(false);
  return (
    <>
      <button type="button" className={styles.detailIcon} onClick={() => setOpen(true)} aria-label={t.action} title={t.actionHint}>
        <ArchiveIcon />
      </button>
      {open ? (
        <ArchiveDialog garment={garment} onClose={() => setOpen(false)} afterArchive={() => router.replace("/closet?view=archive")} />
      ) : null}
    </>
  );
}

function DeleteGarmentControl({ garmentId }: { readonly garmentId: string }) {
  const router = useRouter();
  const t = useMessages().closet.detail;
  // Null until the member asks to delete; then the saved looks the piece is in, if any.
  const [looks, setLooks] = useState<readonly string[] | null>(null);
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState("");

  async function ask() {
    setBusy(true);
    setMessage("");
    const result = await lookNamesForGarment({ garmentId });
    setBusy(false);
    if (!result.ok) {
      setMessage(result.message);
      return;
    }
    setLooks(result.looks);
  }

  async function remove() {
    setBusy(true);
    setMessage("");
    const result = await deleteGarment({ garmentId, fromLooks: true });
    if (!result.ok) {
      setMessage(result.message);
      setBusy(false);
      setLooks(null);
      return;
    }
    router.replace("/closet");
    router.refresh();
  }

  // In the record's icon row: the bin; once pressed, the confirmation opens on a line of its own.
  return (
    <>
      {looks ? null : (
        <button
          type="button"
          className={styles.detailIcon}
          onClick={ask}
          disabled={busy}
          aria-label={t.deletePiece}
          title={t.deletePiece}
        >
          <TrashIcon />
        </button>
      )}
      {looks ? (
        <div className={styles.detailConfirm}>
          {looks.length > 0 ? (
            <p className={styles.detailWarning}>
              {t.savedInLooks(looks)}
            </p>
          ) : null}
          <div className={styles.detailActionRow}>
            <button type="button" className={styles.detailDanger} onClick={remove} disabled={busy}>
              {busy ? t.deleting : t.delete}
            </button>
            <button type="button" onClick={() => setLooks(null)} disabled={busy}>{t.keep}</button>
          </div>
        </div>
      ) : null}
      {message ? <p role="status" aria-live="polite">{message}</p> : null}
    </>
  );
}

// The kind of a bag or accessory (ADR 0047), changed in place; the try-on wears it accordingly.
function KindControl({ garmentId, category, kinds, initial }: {
  readonly garmentId: string;
  readonly category: string;
  readonly kinds: readonly string[];
  readonly initial: string;
}) {
  const router = useRouter();
  const t = useMessages().closet.detail;
  const g = garmentWords(useMessages().garment);
  const [value, setValue] = useState(initial);
  const [message, setMessage] = useState("");
  async function change(next: string) {
    const previous = value;
    setValue(next);
    setMessage("");
    const result = await setGarmentSubcategory({ garmentId, subcategory: next });
    if (!result.ok) {
      setValue(previous);
      setMessage(result.message);
      return;
    }
    router.refresh();
  }
  return (
    <>
      <MorphSelect
        className={styles.detailKind}
        tone="dark"
        ariaLabel={t.aria.kind}
        value={value}
        options={[{ value: "", label: g.noKind(category) ?? t.notRecorded }, ...kinds.map((kind) => ({ value: kind, label: g.kind(category, kind) }))]}
        onChange={(next) => void change(next)}
      />
      {message ? <small role="alert">{message}</small> : null}
    </>
  );
}

// A field of the record written in the member's own words (owner, 2026-10-27): it reads as the value
// (or a quiet "Add …"); pressing it opens a field in its place, saved on Enter or on leaving it and
// dropped with Escape, like the price below. Notes get a box that can wrap; Shift+Enter adds a line.
function DetailTextControl({ garmentId, field, initial, label, empty, tidy }: {
  readonly garmentId: string;
  readonly field: Exclude<GarmentDetailField, "season" | "category">;
  readonly initial: string;
  readonly label: string;
  readonly empty: string;
  // The words as they will be kept and shown, when those differ from what was typed.
  readonly tidy?: (text: string) => string;
}) {
  const router = useRouter();
  const t = useMessages().closet.detail;
  const [saved, setSaved] = useState(initial);
  const [draft, setDraft] = useState(initial);
  const [editing, setEditing] = useState(false);
  const [message, setMessage] = useState("");
  const input = useRef<HTMLInputElement & HTMLTextAreaElement>(null);
  // Enter closes the field, and the blur that follows must not save a second time.
  const open = useRef(false);
  const multiline = field === "notes";

  useEffect(() => {
    if (editing) input.current?.select();
  }, [editing]);

  function start() {
    open.current = true;
    setDraft(saved);
    setEditing(true);
  }

  async function finish(keep: boolean) {
    if (!open.current) return;
    open.current = false;
    setEditing(false);
    const next = tidy ? tidy(draft.trim()) : draft.trim();
    if (!keep || next === saved) return;
    setMessage("");
    setSaved(next);
    const result = await setGarmentDetail({ garmentId, field, value: next });
    if (!result.ok) {
      setSaved(saved);
      setMessage(result.message);
      return;
    }
    router.refresh();
  }

  const props = {
    ref: input,
    className: styles.detailTextField,
    value: draft,
    "aria-label": label,
    onChange: (event: React.ChangeEvent<HTMLInputElement | HTMLTextAreaElement>) => setDraft(event.target.value),
    onBlur: () => void finish(true),
    onKeyDown: (event: React.KeyboardEvent) => {
      if (event.key === "Enter" && !(multiline && event.shiftKey)) {
        event.preventDefault();
        void finish(true);
      }
      if (event.key === "Escape") {
        event.preventDefault();
        event.stopPropagation();
        void finish(false);
      }
    },
  };

  return (
    <>
      <AnimatePresence initial={false} mode="popLayout">
        {editing ? (
          <motion.span
            key="edit"
            className={styles.detailTextEdit}
            initial={{ opacity: 0, scale: 0.96, y: -3 }}
            animate={{ opacity: 1, scale: 1, y: 0, transition: { type: "spring", stiffness: 520, damping: 22, mass: 0.7 } }}
            exit={{ opacity: 0, scale: 0.98, transition: { duration: 0.1 } }}
          >
            {multiline ? <textarea {...props} rows={3} maxLength={500} /> : <input {...props} maxLength={120} />}
          </motion.span>
        ) : (
          <motion.button
            key="show"
            type="button"
            className={styles.detailPriceShow}
            data-empty={saved === "" || undefined}
            data-wrap={multiline || undefined}
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0, transition: { duration: 0.08 } }}
            onClick={start}
            aria-label={saved === "" ? `${empty}` : t.changeText(label, saved)}
          >
            {saved === "" ? empty : saved}
          </motion.button>
        )}
      </AnimatePresence>
      {message ? <small role="alert">{message}</small> : null}
    </>
  );
}

// Brand, Color and Material, with the same lists as adding a piece (owner, 2026-10-27): a common
// choice or the member's own words, saved on each change.
const CHOICE_SELECTS = { brand: BrandSelect, color: ColorSelect, material: MaterialSelect } as const;

function ChoiceControl({ garmentId, field, initial, label, brands = [], category = "" }: {
  readonly garmentId: string;
  readonly field: keyof typeof CHOICE_SELECTS | "size";
  // For Size: the piece's category, which decides its list (EU sizes for shoes).
  readonly category?: string;
  readonly initial: string | null;
  readonly label: string;
  // For Brand: the member's own brands, after the common ones.
  readonly brands?: readonly string[];
}) {
  const router = useRouter();
  const [value, setValue] = useState<string | null>(initial);
  const [message, setMessage] = useState("");
  const Select = field === "size" ? null : CHOICE_SELECTS[field];
  async function change(next: string | null) {
    const previous = value;
    setValue(next);
    setMessage("");
    const result = await setGarmentDetail({ garmentId, field, value: next ?? "" });
    if (!result.ok) {
      setValue(previous);
      setMessage(result.message);
      return;
    }
    router.refresh();
  }
  return (
    <>
      {!Select
        ? <SizeSelect className={styles.detailKind} tone="dark" ariaLabel={label} category={category} value={value} onChange={(next) => void change(next)} />
        : Select === BrandSelect
        ? <BrandSelect className={styles.detailKind} tone="dark" ariaLabel={label} more={brands} value={value} onChange={(next) => void change(next)} />
        : <Select className={styles.detailKind} tone="dark" ariaLabel={label} value={value} onChange={(next) => void change(next)} />}
      {message ? <small role="alert">{message}</small> : null}
    </>
  );
}

// The season, chosen from the list and saved on each change, as Kind and Style are.
function SeasonControl({ garmentId, initial }: { readonly garmentId: string; readonly initial: string }) {
  const router = useRouter();
  const t = useMessages().closet.detail;
  const g = garmentWords(useMessages().garment);
  const [value, setValue] = useState(initial);
  const [message, setMessage] = useState("");
  async function change(next: string) {
    const previous = value;
    setValue(next);
    setMessage("");
    const result = await setGarmentDetail({ garmentId, field: "season", value: next });
    if (!result.ok) {
      setValue(previous);
      setMessage(result.message);
      return;
    }
    router.refresh();
  }
  return (
    <>
      <MorphSelect
        className={styles.detailKind}
        tone="dark"
        ariaLabel={t.aria.season}
        value={value}
        options={[{ value: "", label: "—" }, ...GARMENT_SEASONS.map((season) => ({ value: season, label: g.season(season) }))]}
        onChange={(next) => void change(next)}
      />
      {message ? <small role="alert">{message}</small> : null}
    </>
  );
}

// The category, changed in place (owner, 2026-10-27). A new one clears the kind on the server, and the
// refresh that follows shows the Kind row only where the new category has kinds.
function CategoryControl({ garmentId, initial }: { readonly garmentId: string; readonly initial: GarmentCategory }) {
  const router = useRouter();
  const t = useMessages().closet.detail;
  const g = garmentWords(useMessages().garment);
  const [value, setValue] = useState<string>(initial);
  const [message, setMessage] = useState("");
  async function change(next: string) {
    const previous = value;
    setValue(next);
    setMessage("");
    const result = await setGarmentDetail({ garmentId, field: "category", value: next });
    if (!result.ok) {
      setValue(previous);
      setMessage(result.message);
      return;
    }
    router.refresh();
  }
  return (
    <>
      <MorphSelect
        className={styles.detailKind}
        tone="dark"
        ariaLabel={t.aria.category}
        value={value}
        options={GARMENT_CATEGORIES.map((category) => ({ value: category, label: g.category(category) }))}
        onChange={(next) => void change(next)}
      />
      {message ? <small role="alert">{message}</small> : null}
    </>
  );
}

// What the piece cost (ADR 0048). It reads as the amount (or "Add price"); pressing it pops a small
// field up in its place (owner, 2026-10-24), saved on Enter or on leaving it, dropped with Escape.
function PriceControl({ garmentId, initial }: { readonly garmentId: string; readonly initial: number | undefined }) {
  const router = useRouter();
  const t = useMessages().closet.detail;
  const formatPrice = usePrice();
  const symbol = useCurrencySymbol();
  const [saved, setSaved] = useState(initial != null ? String(initial) : "");
  const [draft, setDraft] = useState(saved);
  const [editing, setEditing] = useState(false);
  const [message, setMessage] = useState("");
  const field = useRef<HTMLInputElement>(null);
  // Enter closes the field, and the blur that follows must not save a second time.
  const open = useRef(false);

  useEffect(() => {
    if (editing) field.current?.select();
  }, [editing]);

  function start() {
    open.current = true;
    setEditing(true);
  }

  async function finish(keep: boolean) {
    if (!open.current) return;
    open.current = false;
    setEditing(false);
    if (!keep || draft === saved) {
      setDraft(saved);
      return;
    }
    setMessage("");
    const result = await setGarmentPriceAndStyles({ garmentId, purchasePrice: draft });
    if (!result.ok) {
      setDraft(saved);
      setMessage(result.message);
      return;
    }
    setSaved(draft);
    router.refresh();
  }

  return (
    <>
      <AnimatePresence initial={false} mode="popLayout">
        {editing ? (
          <motion.span
            key="edit"
            className={styles.detailPriceEdit}
            initial={{ opacity: 0, scale: 0.9, y: -4 }}
            animate={{ opacity: 1, scale: 1, y: 0, transition: { type: "spring", stiffness: 520, damping: 19, mass: 0.7 } }}
            exit={{ opacity: 0, scale: 0.96, transition: { duration: 0.1 } }}
          >
            {symbol}
            <PriceInput
              ref={field}
              tone="dark"
              className={styles.detailPriceField}
              value={draft}
              onChange={setDraft}
              max={MAX_PURCHASE_PRICE}
              aria-label={t.priceIn(symbol)}
              onBlur={() => void finish(true)}
              onKeyDown={(event) => {
                if (event.key === "Enter") void finish(true);
                // Kept from the dialog, whose Escape would close the whole record.
                if (event.key === "Escape") {
                  event.preventDefault();
                  void finish(false);
                }
              }}
            />
          </motion.span>
        ) : (
          <motion.button
            key="show"
            type="button"
            className={styles.detailPriceShow}
            data-empty={saved === "" || undefined}
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0, transition: { duration: 0.08 } }}
            onClick={start}
            aria-label={saved === "" ? t.addPrice : t.priceChange(formatPrice(Number(saved)))}
          >
            {saved === "" ? t.addPrice : formatPrice(Number(saved))}
          </motion.button>
        )}
      </AnimatePresence>
      {message ? <small role="alert">{message}</small> : null}
    </>
  );
}

// The piece's style (ADR 0048 and its addendum): one from the list or the member's own, saved on
// each change. A piece saved earlier with several shows its first until changed.
// When the piece was bought (ADR 0099): a day picker saved as soon as a day is chosen or cleared.
function PurchaseDateControl({ garmentId, initial }: { readonly garmentId: string; readonly initial: string | undefined }) {
  const router = useRouter();
  const t = useMessages().closet.detail;
  const [value, setValue] = useState(initial ?? "");
  const [error, setError] = useState("");
  async function change(next: string) {
    const previous = value;
    setValue(next);
    setError("");
    const result = await setGarmentPurchaseDate({ garmentId, purchasedOn: next });
    if (result.ok) router.refresh();
    else { setValue(previous); setError(result.message); }
  }
  return (
    <>
      <DatePicker tone="dark" label={t.boughtOn} value={value} max={todayIso()} emptyText={t.addDate} onChange={(next) => void change(next)} />
      {error ? <small className={styles.detailFieldError}>{error}</small> : null}
    </>
  );
}

function StyleControl({ garmentId, initial }: { readonly garmentId: string; readonly initial: readonly GarmentStyle[] }) {
  const router = useRouter();
  const t = useMessages().closet.detail;
  const [value, setValue] = useState<string | null>(initial[0] ?? null);
  const [message, setMessage] = useState("");
  async function change(next: string | null) {
    const previous = value;
    setValue(next);
    setMessage("");
    const result = await setGarmentPriceAndStyles({ garmentId, styles: next ? [next] : [] });
    if (!result.ok) {
      setValue(previous);
      setMessage(result.message);
      return;
    }
    router.refresh();
  }
  return (
    <>
      <StyleSelect className={styles.detailKind} tone="dark" ariaLabel={t.aria.style} value={value} onChange={(next) => void change(next)} />
      {message ? <small role="alert">{message}</small> : null}
    </>
  );
}

// A link to this piece (/piece/<id>): it opens wherever the person who follows it may see the piece,
// their own closet or a friend's, and nowhere for anyone else.
// The record's actions, one row of round icons (each named on hover and to screen readers): save to
// the Wishlist (a friend's piece), copy its link, and delete (the member's own, passed as children).
// "Worn today" on the member's own piece (ADR 0099): the piece goes on today's calendar day, alone or
// with what is there, so wear counts and cost per wear grow without saving a look first.
function WornToday({ garmentId }: { readonly garmentId: string }) {
  const t = useMessages().closet.detail;
  const feedback = useActionFeedback();
  const wear = () => feedback.run(async () => (await wearPieceOnDay({ day: localDay(), garmentId })).ok);
  return (
    <>
      <button
        type="button"
        className={`${styles.detailIcon} ${feedbackHost}`}
        onClick={wear}
        disabled={feedback.busy}
        aria-label={t.wornToday}
        title={t.wornTodayTitle}
      >
        <FeedbackIcon state={feedback.state} round={feedback.round}><CalendarIcon /></FeedbackIcon>
      </button>
      <span className={styles.srOnly} role="status">
        {feedback.state === "ok" ? t.onTodayCalendar : feedback.state === "error" ? t.notAdded : ""}
      </span>
    </>
  );
}

function PieceActions({ garmentId, canSave, children }: {
  readonly garmentId: string;
  readonly canSave: boolean;
  readonly children?: React.ReactNode;
}) {
  const t = useMessages().closet.detail;
  const copied = useActionFeedback();
  const saving = useActionFeedback();
  const saved = useSavedPieces();
  const [saveMessage, setSaveMessage] = useState("");

  // Clipboard refused (an insecure page or a denied permission) shows as a failure.
  const copy = () => copied.run(async () => {
    await navigator.clipboard.writeText(`${window.location.origin}/piece/${encodeURIComponent(garmentId)}`);
    return true;
  });

  const isSaved = saved?.isSaved(garmentId) ?? false;
  return (
    <div className={styles.detailShare}>
      {/* A friend's piece can go to the member's Wishlist (ADR 0045). */}
      {saved && canSave ? (
        <button
          type="button"
          className={`${styles.detailIcon} ${feedbackHost}`}
          aria-pressed={isSaved}
          aria-label={isSaved ? t.savedToWishlist : t.saveToWishlist}
          title={isSaved ? t.removeFromWishlist : t.saveToWishlistTitle}
          disabled={saving.busy}
          onClick={() => saving.run(async () => {
            const message = (await saved.toggle(garmentId)) ?? "";
            setSaveMessage(message);
            return message === "";
          })}
        >
          <FeedbackIcon state={saving.state} round={saving.round}><HeartIcon filled={isSaved} /></FeedbackIcon>
        </button>
      ) : null}
      <button
        type="button"
        className={`${styles.detailIcon} ${feedbackHost}`}
        onClick={copy}
        aria-label={t.copyLink}
        title={t.copyLinkTitle}
      >
        <FeedbackIcon state={copied.state} round={copied.round}><LinkIcon /></FeedbackIcon>
      </button>
      {children}
      {copied.state === "ok" ? <p role="status">{t.linkCopied}</p> : null}
      {saveMessage ? <p role="status">{saveMessage}</p> : null}
    </div>
  );
}

export function GarmentDetailContent({ garment, canEdit = false, ownBrands = [] }: GarmentDetailContentProps) {
  const archiveAllowed = useArchiveAllowed();
  const formatPrice = usePrice();
  const t = useMessages().closet.detail;
  const g = garmentWords(useMessages().garment);
  const [activeImageIndex, setActiveImageIndex] = useState(0);
  const [show3d, setShow3d] = useState(false);
  const listed = getGarmentImages(garment);
  const role = (listed[activeImageIndex] ?? listed[0]).label === "Back" ? "back" : "front";
  const touchUp = useTouchUp(garment.id, role);
  // Only the owner can switch versions; a touch-up replaces the photo and its other version with it.
  const photoVersion = usePhotoVersion(garment.id, role, canEdit && !garment.isSample, touchUp.kept?.at);
  // A photo just kept from a touch-up or a switch shows at once, before the page's refresh brings it
  // too; the latest of the two wins.
  const kept = [touchUp.kept, photoVersion.kept].filter((item) => item !== null).sort((a, b) => a.at - b.at);
  const images = listed.map((image) => {
    const latest = kept.filter((item) => item.role === image.label.toLowerCase()).at(-1);
    return latest ? { ...image, src: latest.url } : image;
  });
  const activeImage = images[activeImageIndex] ?? images[0];
  // While a touch-up is running or offered, the photo area belongs to it.
  const touchingUp = touchUp.state.kind !== "idle";
  // A piece written down without a photo: its owner adds one in the photo's place, and the photo
  // tools (2D/360°, touch up, versions) wait until there is one.
  const addingPhoto = canEdit && !garment.isSample && !garmentHasPhoto(garment);
  const kinds = subcategoriesOf(garment.category);
  // Tops, outerwear, dresses, trousers and skirts keep their flat sizes (ADR 0052).
  const sizeKind = sizeKindOf(garment.category, garment.subcategory);
  // Each written field changes in place for the owner (owner, 2026-10-27); Notes comes last, as the
  // longest and least often read.
  const text = (field: Exclude<GarmentDetailField, "season" | "category">, label: string, value: string | undefined | null, empty: string) => (canEdit
    ? <DetailTextControl key={`${garment.id}-${field}`} garmentId={garment.id} field={field} initial={value ?? ""} label={label} empty={empty} />
    : value ?? empty);
  const collection = readCollection(garment.collection);
  const code = collection ? collectionCode(collection) : "";
  const detailRows = [
    [t.fields.name, text("name", t.aria.name, garment.name, t.addName)],
    [t.fields.category, canEdit
      ? <CategoryControl key={garment.id} garmentId={garment.id} initial={garment.category} />
      : g.category(garment.category)],
    ...(kinds.length > 0
      ? [[t.fields.kind, canEdit
        ? <KindControl key={garment.id} garmentId={garment.id} category={garment.category} kinds={kinds} initial={garment.subcategory ?? ""} />
        : garment.subcategory ? g.kind(garment.category, garment.subcategory) : g.noKind(garment.category) ?? t.notRecorded] as const]
      : []),
    // Whose maker and collection are on the neck label reads them there; their owner changes them here.
    ...(canEdit || !code ? [[t.fields.brand, canEdit
      ? <ChoiceControl key={`${garment.id}-brand`} garmentId={garment.id} field="brand" initial={garment.brand ?? null} label={t.aria.brand} brands={ownBrands} />
      : garment.brand ?? t.notRecorded] as const] : []),
    ...(canEdit ? [[t.fields.collection,
      <DetailTextControl key={`${garment.id}-collection`} garmentId={garment.id} field="collection" initial={code} label={t.fields.collection} empty={t.addCollection}
          tidy={(written) => { const read = parseCollection(written); return read ? collectionCode(read) : written; }} />] as const] : []),
    ...(canEdit || garment.styleNumber ? [[t.fields.styleNumber, text("styleNumber", t.fields.styleNumber, garment.styleNumber, t.addStyleNumber)] as const] : []),
    ...(keepsSize(garment.category)
      ? [[t.fields.size, canEdit
        ? <ChoiceControl key={`${garment.id}-size-${garment.category}`} garmentId={garment.id} field="size" category={garment.category} initial={garment.size ?? null} label={t.aria.size} />
        : garment.size ? sizeLabel(garment.size) : t.notRecorded] as const]
      : []),
    [t.fields.color, canEdit
      ? <ChoiceControl key={`${garment.id}-color`} garmentId={garment.id} field="color" initial={garment.color ?? null} label={t.aria.color} />
      : garment.color ?? t.notRecorded],
    [t.fields.season, canEdit
      ? <SeasonControl key={garment.id} garmentId={garment.id} initial={garment.season ?? ""} />
      : garment.season ? g.season(garment.season) : t.notRecorded],
    [t.fields.material, canEdit
      ? <ChoiceControl key={`${garment.id}-material`} garmentId={garment.id} field="material" initial={garment.material ?? null} label={t.aria.material} />
      : garment.material ?? t.notRecorded],
    [t.fields.style, canEdit
      ? <StyleControl key={garment.id} garmentId={garment.id} initial={garment.styles ?? []} />
      : garment.styles?.length ? garment.styles.map((style) => g.style(style)).join(", ") : t.notRecorded],
    ...(sizeKind
      ? [[t.fields.sizes, <GarmentSizesControl key={`${garment.id}-${sizeKind}`} garmentId={garment.id} kind={sizeKind} shirt={garment.category === "tops"} cut={drawingCutOf(garment.subcategory)} initial={garment.measurements} canEdit={canEdit} />] as const]
      : []),
    [t.fields.bought, canEdit
      ? <PurchaseDateControl key={`${garment.id}-bought`} garmentId={garment.id} initial={garment.purchasedOn} />
      : garment.purchasedOn ? new Intl.DateTimeFormat(t.dateFormat, { day: "numeric", month: "short", year: "numeric", timeZone: "UTC" }).format(new Date(`${garment.purchasedOn}T00:00:00Z`)) : t.notRecorded],
    // Price just above Notes (owner, 2026-10-27), last of the fields, as on adding a piece.
    [t.fields.price, canEdit
      ? <PriceControl key={garment.id} garmentId={garment.id} initial={garment.purchasePrice} />
      : garment.purchasePrice != null ? formatPrice(garment.purchasePrice) : t.notRecorded],
    [t.fields.notes, text("notes", t.aria.notes, garment.notes, canEdit ? t.addNotes : t.noNotes)],
  ] as const;

  return (
    <>
      <div className={styles.detailStage}>
        <div className={styles.detailVisualColumn}>
          <motion.div
            className={styles.detailHeroAsset}
            data-comparing={touchUp.state.kind === "ready" || touchUp.state.kind === "saving"}
            layoutId={`garment-asset-${garment.id}`}
            transition={{ type: "spring", stiffness: 190, damping: 26, mass: 0.9 }}
          >
            {addingPhoto ? <GarmentAddPhoto garmentId={garment.id} /> : <AnimatePresence initial={false} mode="wait">
              <motion.div
                className={styles.detailImage}
                // The 3D view stays mounted while it flips between sides.
                key={show3d ? "3d" : activeImage.src}
                initial={{ opacity: 0, scale: 0.985 }}
                animate={{ opacity: 1, scale: 1 }}
                exit={{ opacity: 0, scale: 1.015 }}
                transition={{ duration: 0.24, ease: MOTION.easing.enter }}
              >
                {show3d ? (
                  <GarmentTiltView
                    frontSrc={images[0].src}
                    backSrc={images[1]?.src}
                    label={garment.name}
                    sizes="(max-width: 800px) 82vw, 54vw"
                    side={activeImageIndex === 1 ? "back" : "front"}
                    onSideChange={(side) => setActiveImageIndex(side === "back" ? 1 : 0)}
                  />
                ) : (
                  <GarmentImage
                    src={activeImage.src}
                    alt={t.imageAlt(garment.name, activeImage.label === "Back" ? "back" : "front")}
                    fill
                    priority
                    sizes="(max-width: 800px) 82vw, 54vw"
                  />
                )}
              </motion.div>
            </AnimatePresence>}
            {canEdit && !show3d && !addingPhoto ? <TouchUpStage touchUp={touchUp} /> : null}
          </motion.div>

          <motion.div
            className={styles.detailThumbnails}
            initial={{ opacity: 0, y: 12 }}
            animate={{ opacity: 1, y: 0 }}
            exit={{ opacity: 0, y: 8 }}
            transition={{ duration: 0.34, delay: 0.2 }}
            role="group"
            aria-label={t.imagesLabel}
          >
            {!touchingUp && !addingPhoto ? images.map((image, index) => (
              <button
                type="button"
                className={styles.detailThumbnail}
                data-active={index === activeImageIndex}
                aria-label={t.showImage(image.label === "Back" ? "back" : "front")}
                aria-pressed={index === activeImageIndex}
                // In 3D the thumbnails flip the piece to that side and stay in 3D.
                onClick={() => setActiveImageIndex(index)}
                key={image.label}
              >
                <GarmentImage src={image.src} alt="" fill sizes="72px" />
              </button>
            )) : null}
            {canEdit && !show3d && !addingPhoto ? <TouchUpActions touchUp={touchUp} /> : null}
          </motion.div>
          {canEdit ? <TouchUpMessage touchUp={touchUp} /> : null}
          {canEdit ? <PhotoVersionMessage version={photoVersion} /> : null}
        </div>

        {/* A view mode, not another image: placed like Compose's switch, apart from the photos. */}
        {addingPhoto ? null : <div className={styles.detailViewSwitch} role="group" aria-label={t.viewLabel}>
          {/* "360°", as Compose's view of a look (owner, 2026-11-16: "3D" read as a 3D model of the piece). */}
          {([[false, "2D", t.showPhoto], [true, "360°", t.show360]] as const).map(([is3d, text, label]) => (
            <button key={text} type="button" aria-label={label} aria-pressed={show3d === is3d} onClick={() => setShow3d(is3d)}>
              {show3d === is3d ? (
                <motion.span className={styles.detailViewActive} layoutId="detail-view" transition={{ type: "spring", stiffness: 420, damping: 36 }} />
              ) : null}
              <span className={styles.detailViewLabel}>{text}</span>
            </button>
          ))}
        </div>}
        {/* Photo tools sit together: the view switch, and under it touch-up. */}
        {addingPhoto ? null : <div className={styles.touchUpCorner}>
          {canEdit && !show3d ? <TouchUpButton touchUp={touchUp} role={role} redo={photoVersion.redo} /> : null}
          {canEdit && !show3d && !touchingUp ? <PhotoVersionButton version={photoVersion} /> : null}
        </div>}
      </div>

      <motion.aside
        className={styles.detailPanel}
        data-feedback-on="dark"
        initial={{ x: "104%" }}
        animate={{ x: 0 }}
        exit={{ x: "104%" }}
        transition={{ duration: 0.48, delay: 0.08, ease: MOTION.easing.enter }}
        data-labelled={code ? true : undefined}
      >
        {/* The neck label of a designer piece (ADR 0113), sewn over the panel's top edge: outside what
            scrolls, which passes under it. */}
        <AnimatePresence initial={false}>
          {code ? (
            <motion.p
              key="label"
              className={styles.neckLabel}
              aria-hidden={canEdit || undefined}
              initial={{ scaleY: 0 }}
              animate={{ scaleY: 1 }}
              exit={{ scaleY: 0 }}
              transition={{ duration: 0.36, ease: MOTION.easing.enter }}
            >
              {garment.brand ? <span className={styles.neckLabelBrand} data-long={garment.brand.length > 14 || undefined}>{garment.brand}</span> : null}
              <span className={styles.neckLabelCode}>{code}</span>
            </motion.p>
          ) : null}
        </AnimatePresence>
        <div className={styles.detailPanelScroll}>
        <div className={styles.detailPanelHeader}>
          <div>
            <p>{garment.isSample ? t.sampleEyebrow : t.recordEyebrow}</p>
            <h2 id="garment-detail-title">{garment.name}</h2>
          </div>
          {canEdit ? <FriendPrivacyControl garmentId={garment.id} hidden={garment.hiddenFromFriends ?? false} /> : null}
        </div>

        <dl className={styles.detailFields}>
          {detailRows.map(([label, value]) => (
            <div key={label}>
              <dt>{label}</dt>
              <dd>{value}</dd>
            </div>
          ))}
        </dl>

        <PieceActions garmentId={garment.id} canSave={!canEdit}>
          {canEdit ? <WornToday garmentId={garment.id} /> : null}
          {canEdit && archiveAllowed && !garment.isSample ? <ArchiveControl garment={garment} /> : null}
          {canEdit ? <DeleteGarmentControl garmentId={garment.id} /> : null}
        </PieceActions>

        {canEdit ? null : garment.imageUrl.startsWith("/mock/") ? (
          <p className={styles.detailPanelNote}>{t.demoNote}</p>
        ) : null}
        </div>
      </motion.aside>
    </>
  );
}
