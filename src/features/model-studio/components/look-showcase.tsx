"use client";

import { studioLookHref, studioModeHref, studioTarget, type StudioTarget } from "@/features/model-studio/studio-navigation";
import { StudioModeIcon } from "./studio-mode-icon";
import { TOOL_KINDS, studioAction, type StudioAction } from "@/features/photo-tools/options";
import { ToolIcon } from "@/features/photo-tools/photo-tool-panel";
import { UploadStudio } from "@/features/photo-tools/upload-studio";
import { photoToolWords } from "@/features/photo-tools/words";
import { useLocale } from "@/i18n/client";
import { AnimatePresence, motion } from "motion/react";
import Image from "next/image";
import dynamic from "next/dynamic";
import Link from "next/link";
import { useRouter, useSearchParams } from "next/navigation";
import { useCallback, useEffect, useMemo, useRef, useState, type CSSProperties } from "react";
import { GarmentImage } from "@/features/garments/components/garment-image";
import type { Garment } from "@/features/garments/types";
import { demoTryOnUrl } from "@/features/model-studio/model-garments";
import { shareLookPicture, stopSharingLookPicture } from "@/features/friends/actions/friend-picture";
import { deleteLook } from "@/features/outfits/actions/save-look";
import type { Outfit } from "@/features/outfits/types";
import { bodyFromId, bodyId, defaultBodySpec, holdBody } from "@/features/try-on/body/body-key";
import type { BodySpec } from "@/features/try-on/body/body-model";
import { saveMemberBody } from "@/features/try-on/actions/member-body";
import { BodyPanel } from "@/features/try-on/components/body-panel";
import { BodyPreview } from "@/features/try-on/components/body-preview";
import { TryOnView } from "@/features/try-on/components/try-on-view";
import { useBodyModel } from "@/features/try-on/components/use-body-model";
import { MOTION } from "@/lib/config/motion";
import styles from "@/features/model-studio/components/look-showcase.module.css";
import { CalendarIcon, FriendsIcon, LinkIcon, OpenIcon } from "@/components/icons/action-icons";
import { FeedbackIcon, feedbackHost, useActionFeedback } from "@/components/action-feedback/action-feedback";
import { InfoTip } from "@/components/info-tip/info-tip";
import reveal from "@/components/reveal-label/reveal-label.module.css";
import { setCalendarDay } from "@/features/calendar/actions/calendar";
import { localDay } from "@/features/calendar/calendar-day";
import { useMessages } from "@/i18n/client";

const PersonalPhotoStudio = dynamic(() => import("@/features/model-studio/components/personal-photo-studio").then(module => module.PersonalPhotoStudio), { ssr: false });

// Try-on, models, photos, video: a wider gap before the first tool of each group.
const GROUP_STARTS: ReadonlySet<StudioAction> = new Set(["model-create", "packshot", "video"]);

interface LookShowcaseProps {
  readonly mode: "demo" | "member" | "friend";
  readonly garments: readonly Garment[];
  // The member's archived pieces (owner, 2026-11-26): only so an old look still shows them, marked.
  readonly archived?: readonly Garment[];
  readonly looks: readonly Outfit[];
  // A friend's looks show only pictures already made (by look ID); nothing is started for them.
  readonly pictures?: Readonly<Record<string, string>>;
  // Where the chosen look lives in the address bar; Model by default.
  readonly basePath?: string;
  // The member's own body (ADR 0077), saved when they last applied the sliders; null for the default.
  readonly savedBody?: BodySpec | null;
}

// Model shows finished looks (ADR 0027): the saved looks from Compose, worn by the display
// mannequin. Visitors see the demo's pre-made pictures; a member's look is dressed when they ask
// and kept (ADR 0026). Picking and changing garments stays on Compose.
export function LookShowcase({ mode, garments, archived = [], looks, pictures = {}, basePath = "/model?", savedBody = null }: LookShowcaseProps) {
  const t = useMessages().compose.showcase;
  const params = useSearchParams();
  const byId = useMemo(() => new Map([...garments, ...archived].map((garment) => [garment.id, garment])), [garments, archived]);
  const nameArchived = useMessages().closet.archive.nameArchived;
  const [lookId, setLookId] = useState(() => {
    const asked = params.get("look");
    return looks.some((look) => look.id === asked) ? asked : looks[0]?.id ?? null;
  });
  // ?photo=<id> (from the Photos page) opens Your photo try-on, starting from that kept picture.
  const askedPhoto = mode === "member" ? params.get("photo") : null;
  const target = mode === "member" ? studioTarget(params) : "mannequin";
  const toolWords = photoToolWords(useLocale());
  const action = studioAction(params.get("action"));
  const [toolsOpened, setToolsOpened] = useState(target === "generate");
  const [photoOpened, setPhotoOpened] = useState(Boolean(askedPhoto));
  const copied = useActionFeedback();
  // Members' looks can be seen from the back too (ADR 0041): its own picture, made on request.
  const [side, setSide] = useState<"front" | "back">("front");
  // The mannequin's sizes (ADR 0054): the applied body (its own pictures) and, while the sliders are
  // open, the one being set. A member's applied body is kept in their account (ADR 0077); an address
  // from before that (body=160-38-88-74-100) is still read when nothing is saved.
  const [applied, setApplied] = useState<BodySpec>(() => savedBody
    ? holdBody(savedBody)
    : holdBody(bodyFromId(`${bodyId(null)}~${params.get("body") ?? ""}`) ?? defaultBodySpec()));
  const [bodyNotice, setBodyNotice] = useState("");
  const [draft, setDraft] = useState<{ readonly body: BodySpec; readonly dragging: boolean } | null>(null);
  const [sizesOpen, setSizesOpen] = useState(false);
  const [measured, setMeasured] = useState<BodySpec | null>(null);
  const previewing = draft !== null && bodyId(draft.body) !== bodyId(applied);
  // After a look is deleted the list refreshes without it; the first remaining look shows instead.
  const look = looks.find((candidate) => candidate.id === lookId) ?? looks[0] ?? null;
  const worn = (look?.garmentIds ?? []).flatMap((id) => byId.get(id) ?? []);
  // The picture friends see for each look (ADR 0078): changes made here, over what the page loaded.
  const [pins, setPins] = useState<Readonly<Record<string, string | null>>>({});
  const pinnedOf = (candidate: Outfit) => (candidate.id in pins ? pins[candidate.id] : candidate.friendPictureId ?? null);
  // The finished picture on show, for the view it belongs to (look, side and body).
  const [shown, setShown] = useState<{ readonly view: string; readonly id: string | null } | null>(null);

  // Keep the chosen look in the address bar so it can be shared. The body stays out of it (ADR 0077):
  // it is kept in the account, and a shared link shows the default mannequin.
  const appliedId = bodyId(applied);
  const view = `${look?.id ?? "none"}-${side}-${appliedId}`;
  const onPicture = useCallback((id: string | null) => setShown({ view, id }), [view]);
  const shownPicture = shown?.view === view && !previewing && side === "front" ? shown.id : null;
  useEffect(() => {
    if (!lookId || target !== "mannequin") return;
    const href = studioLookHref(window.location.href, basePath, lookId);
    if (href) window.history.replaceState(null, "", href);
  }, [basePath, lookId, target]);

  // On a narrow screen the tools scroll sideways: the one in use is brought into view.
  const rail = useRef<HTMLDivElement>(null);
  useEffect(() => {
    const box = rail.current, tool = box?.querySelector<HTMLElement>('[aria-pressed="true"]');
    if (!box || !tool) return;
    const frame = box.getBoundingClientRect(), at = tool.getBoundingClientRect();
    if (at.left < frame.left || at.right > frame.right) box.scrollBy({ left: at.left - frame.left - (frame.width - at.width) / 2, behavior: "smooth" });
  }, [target, action]);

  function selectTarget(value: StudioTarget, tool?: StudioAction) {
    const href = studioModeHref(window.location.href, basePath, value);
    if (!href) return;
    if (value === "photo") setPhotoOpened(true);
    const next = new URL(href, window.location.href);
    if (value === "generate") { setToolsOpened(true); next.searchParams.set("action", tool ?? "edit"); }
    else next.searchParams.delete("action");
    window.history.replaceState(null, "", `${next.pathname}${next.search}${next.hash}`);
  }

  const copyLink = () => copied.run(async () => {
    await navigator.clipboard.writeText(window.location.href);
    return true;
  });

  return (
    <div className={styles.page} data-mode-switch={mode === "member" || undefined} data-target={target}>
      <h1 className={styles.srOnly}>{t.title}</h1>
      {mode === "member" ? <div className={styles.modeRail}><div ref={rail} className={styles.modeSwitch} style={{ "--studio-icon-count": TOOL_KINDS.length + 3 } as CSSProperties} role="group" aria-label={toolWords.studioTools}>
        {(["mannequin", "photo"] as const).map(value => <button type="button" key={value} className={reveal.reveal} aria-label={value === "mannequin" ? t.mannequinTry : t.photoTry} aria-pressed={target === value} onClick={() => selectTarget(value)}>
          {target === value ? <motion.span className={styles.modeActive} layoutId="try-on-target" transition={{ type: "spring", stiffness: 420, damping: 36 }} /> : null}
          <span className={styles.modeIcon}><StudioModeIcon mode={value}/></span>
          <span className={`${styles.modeLabel} ${reveal.label} ${reveal.labelAfter}`}>{value === "mannequin" ? t.mannequinTry : t.photoTry}</span>
        </button>)}
        {([...TOOL_KINDS, "video"] as const).map(value => <button type="button" key={value} className={reveal.reveal} aria-label={toolWords[value]} data-group-start={GROUP_STARTS.has(value) || undefined} aria-pressed={target === "generate" && action === value} onClick={() => selectTarget("generate", value)}>
          {target === "generate" && action === value ? <motion.span className={styles.modeActive} layoutId="try-on-target" transition={{ type: "spring", stiffness: 420, damping: 36 }} /> : null}
          <span className={styles.modeIcon}><ToolIcon kind={value}/></span><span className={`${styles.modeLabel} ${reveal.label} ${reveal.labelAfter}`}>{toolWords[value]}</span>
        </button>)}
      </div></div> : null}
      {mode === "member" && (photoOpened || target === "photo") ? <div className={styles.photoWorkspace} hidden={target !== "photo"}>
        <PersonalPhotoStudio active={target === "photo"} garments={garments} looks={looks} look={look} onSelectLook={setLookId} savedPhotoId={askedPhoto?.startsWith("tryon_") ? askedPhoto : null} />
      </div> : null}
      {mode === "member" && (toolsOpened || target === "generate") ? <div className={styles.toolWorkspace} hidden={target !== "generate"}><UploadStudio action={action} active={target === "generate"}/></div> : null}
      <div className={styles.workspace} style={target !== "mannequin" ? { display: "none" } : undefined}>
        <section className={styles.stage} aria-label={t.stage}>
          <AnimatePresence initial={false} mode="wait">
          <motion.div
            key={`${look?.id ?? "none"}-${side}`}
            className={styles.picture}
            initial={{ opacity: 0, y: MOTION.distance.xs }}
            animate={{ opacity: 1, y: 0 }}
            exit={{ opacity: 0 }}
            transition={{ duration: MOTION.duration.state, ease: MOTION.easing.enter }}
          >
            <div className={styles.frame}>
            {!look ? (
              <div className={styles.empty}>
                <p>{mode === "friend" ? t.noLooksFriend : t.noLooks}</p>
                {mode !== "friend" ? <Link href="/outfits">{t.composeLook}</Link> : null}
              </div>
            ) : mode === "member" && previewing ? (
              <BodyPreviewLoader
                garmentIds={look.garmentIds}
                body={draft.body}
                dragging={draft.dragging}
                side={side}
                onMeasured={setMeasured}
              />
            ) : mode === "member" ? (
              <TryOnView key={view} garmentIds={look.garmentIds} onRequest side={side} body={applied} onPicture={onPicture} />
            ) : mode === "friend" ? (
              <FriendPicture src={pictures[look.id]} pieces={worn} />
            ) : (
              <DemoPicture garmentIds={look.garmentIds} />
            )}
            </div>
          </motion.div>
          </AnimatePresence>

          <div className={styles.stageFooter}>
          {look && mode === "member" ? (
            <div className={styles.sideSwitch} role="group" aria-label={t.sideGroup}>
              {(["front", "back"] as const).map((value) => (
                <button key={value} type="button" aria-pressed={side === value} onClick={() => setSide(value)}>
                  {side === value ? (
                    <motion.span className={styles.sideActive} layoutId="model-side" transition={{ type: "spring", stiffness: 420, damping: 36 }} />
                  ) : null}
                  <span className={styles.sideLabel}>{value === "front" ? t.front : t.back}</span>
                </button>
              ))}
            </div>
          ) : null}
          {look ? (
            <div className={styles.caption}>
              <div>
                <div className={styles.lookTitle}>
                  <h2>{look.name}</h2>
                  {/* What friends see of it, kept in an icon (owner, 2026-12-12). */}
                  {mode === "member" ? (
                    <InfoTip title={t.friendsSee} shown={<FriendsIcon />}>
                      {pinnedOf(look) === null ? t.friendsDefault : pinnedOf(look) === shownPicture ? t.friendsThis : t.friendsEarlier}
                    </InfoTip>
                  ) : null}
                </div>
                <p>{worn.map((garment) => (garment.archive ? nameArchived(garment.name) : garment.name)).join(" · ")}</p>
              </div>
              <div className={styles.actions}>
                {/* What you do with the look first; sharing it last. Icons whose names float above them, so nothing moves (owner, 2026-12-12). */}
                {mode !== "friend" ? (
                  <Link className={reveal.named} data-name={t.openInCompose} aria-label={t.openInCompose} href={`/outfits?look=${encodeURIComponent(look.id)}`}>
                    <OpenIcon />
                  </Link>
                ) : null}
                {mode === "member" ? <WearToday key={look.id} lookId={look.id} /> : null}
                <button type="button" className={`${reveal.named} ${feedbackHost}`} data-name={copied.state === "ok" ? t.copied : t.copyLink} aria-label={copied.state === "ok" ? t.copied : t.copyLink} onClick={copyLink}>
                  <FeedbackIcon state={copied.state} round={copied.round}><LinkIcon /></FeedbackIcon>
                </button>
              </div>
            </div>
          ) : null}
          {look && mode === "member" ? (
            <FriendShare
              key={look.id}
              lookId={look.id}
              pinned={pinnedOf(look)}
              shown={shownPicture}
              ownBody={appliedId !== bodyId(null)}
              body={applied}
              onPinned={(id) => setPins((current) => ({ ...current, [look.id]: id }))}
            />
          ) : null}
          </div>
        </section>

        <aside className={styles.looks} aria-labelledby="saved-looks-title">
          {mode === "member" ? (
            <BodyPanel
              draft={draft?.body ?? applied}
              applied={applied}
              measured={measured}
              isDefault={bodyId(draft?.body ?? applied) === bodyId(null)}
              expanded={sizesOpen}
              onExpandedChange={(open) => {
                setSizesOpen(open);
                if (open) {
                  if (!draft) setMeasured(null);
                  setDraft(draft ?? { body: applied, dragging: false });
                  setSide("front");
                }
              }}
              onChange={(body, dragging) => {
                setDraft({ body, dragging });
                setMeasured(null);
              }}
              onApply={() => {
                if (!draft) return;
                // What the body measures, not what was asked out of its reach: one body, one picture.
                const reached = measured && !draft.dragging
                  ? { ...draft.body, shoulders: measured.shoulders, chest: measured.chest, waist: measured.waist, hips: measured.hips }
                  : draft.body;
                const next = holdBody(reached);
                setApplied(next);
                setBodyNotice("");
                // Saved to the account so the next visit, on any device, opens on this body.
                void saveMemberBody(next).then((result) => {
                  if (!result.ok) setBodyNotice(t.bodyNotSaved);
                }, () => setBodyNotice(t.bodyNotSaved));
                setMeasured(null);
                setDraft(null);
                setSizesOpen(false);
              }}
              onReset={() => {
                setMeasured(null);
                setDraft({ body: defaultBodySpec(), dragging: false });
              }}
              onCollapse={() => setSizesOpen(false)}
            />
          ) : null}
          {bodyNotice ? <p className={styles.note} role="status">{bodyNotice}</p> : null}
          <p className={styles.eyebrow} id="saved-looks-title">{t.savedLooks}</p>
          {looks.length === 0 ? (
            <p className={styles.note}>
              {mode === "friend" ? t.emptyFriend : t.empty}
            </p>
          ) : (
            <ul>
              {looks.map((candidate) => (
                <li key={candidate.id} className={styles.lookItem}>
                  <button
                    type="button"
                    className={styles.look}
                    aria-pressed={candidate.id === lookId}
                    onClick={() => {
                      setLookId(candidate.id);
                    }}
                  >
                    {candidate.id === lookId ? (
                      <motion.span
                        className={styles.lookActive}
                        layoutId="model-look"
                        transition={{ type: "spring", stiffness: 420, damping: 36 }}
                      />
                    ) : null}
                    <span className={styles.lookName}>{candidate.name}</span>
                    <span className={styles.thumbs} aria-hidden="true">
                      {candidate.garmentIds.slice(0, 5).flatMap((id) => {
                        const garment = byId.get(id);
                        return garment ? [
                          <span className={styles.thumb} key={id}>
                            <GarmentImage src={garment.imageUrl} alt="" fill sizes="40px" />
                          </span>,
                        ] : [];
                      })}
                    </span>
                  </button>
                  {mode === "member" ? (
                    <RemoveLook
                      look={candidate}
                      onDeleted={() => {
                        if (candidate.id === lookId) setLookId(looks.find((other) => other.id !== candidate.id)?.id ?? null);
                      }}
                    />
                  ) : null}
                </li>
              ))}
            </ul>
          )}
        </aside>
      </div>
    </div>
  );
}

// What friends see of this look (ADR 0078): the default mannequin's picture, unless the member
// shares the picture on show, made on their own body. Sharing asks first: it shows their shape.
function FriendShare({ lookId, pinned, shown, ownBody, body, onPinned }: {
  readonly lookId: string;
  readonly pinned: string | null;
  readonly shown: string | null;
  readonly ownBody: boolean;
  readonly body: BodySpec;
  readonly onPinned: (pictureId: string | null) => void;
}) {
  const t = useMessages().compose.showcase;
  const [confirming, setConfirming] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const canShare = shown !== null && shown !== pinned && (pinned !== null || ownBody);

  async function act(share: boolean) {
    setBusy(true);
    setError("");
    const result = await (share ? shareLookPicture({ lookId, body }) : stopSharingLookPicture({ lookId }))
      .catch(() => ({ ok: false as const, reason: "failed" as const }));
    setBusy(false);
    setConfirming(false);
    if (result.ok) onPinned(result.pictureId);
    else setError(result.reason === "no-picture" ? t.pictureNotReady : t.didNotWork);
  }

  // What friends see now is said beside the look's name; here only what can be done about it.
  if (!error && !confirming && !canShare && pinned === null) return null;
  return (
    <div className={styles.friendShare} aria-live="polite">
      {error ? <p>{error}</p> : null}
      {confirming ? (
        <div className={styles.friendShareActions}>
          <span>{t.friendsWillSee}</span>
          <button type="button" className={styles.friendShareYes} disabled={busy} onClick={() => void act(true)}>{t.share}</button>
          <button type="button" disabled={busy} onClick={() => setConfirming(false)}>{t.cancel}</button>
        </div>
      ) : (
        <div className={styles.friendShareActions}>
          {canShare ? (
            <button type="button" disabled={busy} onClick={() => setConfirming(true)}>
              {pinned === null ? t.showThis : t.showInstead}
            </button>
          ) : null}
          {pinned !== null ? <button type="button" disabled={busy} onClick={() => void act(false)}>{t.stopSharing}</button> : null}
        </div>
      )}
    </div>
  );
}

// The body being set, once the sliders' model is here (it is fetched when they first open).
function BodyPreviewLoader(props: Omit<Parameters<typeof BodyPreview>[0], "model">) {
  const t = useMessages().compose.showcase;
  const { model, failed } = useBodyModel();
  if (!model) return <p className={styles.empty}>{failed ? t.sizesFailed : t.loadingMannequin}</p>;
  return <BodyPreview model={model} {...props} />;
}

// A friend's look: their try-on picture if they made one, otherwise its pieces side by side.
function FriendPicture({ src, pieces }: { readonly src?: string; readonly pieces: readonly Garment[] }) {
  const t = useMessages().compose.showcase;
  if (src) {
    return (
      <figure className={styles.photo}>
        <Image src={src} alt={t.mannequinAlt} width={768} height={1024} sizes="(max-width: 720px) 100vw, 60vw" unoptimized />
      </figure>
    );
  }
  return (
    <div className={styles.pieces}>
      {pieces.map((garment) => (
        <span className={styles.piece} key={garment.id}>
          <GarmentImage src={garment.imageUrl} alt={garment.name} fill sizes="200px" />
        </span>
      ))}
    </div>
  );
}

function DemoPicture({ garmentIds }: { readonly garmentIds: readonly string[] }) {
  const t = useMessages().compose.showcase;
  const src = demoTryOnUrl(garmentIds);
  if (!src) return <p className={styles.empty}>{t.nothingWearable}</p>;
  return (
    <figure className={styles.photo}>
      <Image
        src={src}
        alt={t.mannequinAlt}
        width={768}
        height={1024}
        sizes="(max-width: 720px) 100vw, 60vw"
        // Served as published: the optimiser caches by URL and would keep an old picture after the
        // set is regenerated under the same name.
        unoptimized
        priority
      />
    </figure>
  );
}

// A saved look's × (on hover; always on touch): asks inside the card, then deletes the look.
// Its pieces stay in the wardrobe.
function RemoveLook({ look, onDeleted }: { readonly look: Outfit; readonly onDeleted: () => void }) {
  const t = useMessages().compose.showcase;
  const router = useRouter();
  const [confirming, setConfirming] = useState(false);
  const [busy, setBusy] = useState(false);
  const [failed, setFailed] = useState(false);

  async function remove() {
    setBusy(true);
    const result = await deleteLook({ lookId: look.id });
    setBusy(false);
    if (!result.ok) {
      setFailed(true);
      return;
    }
    onDeleted();
    router.refresh();
  }

  if (!confirming) {
    return (
      <button type="button" className={styles.lookRemove} aria-label={t.deleteLook(look.name)} onClick={() => setConfirming(true)}>
        <svg viewBox="0 0 12 12" width="10" height="10" aria-hidden="true">
          <path d="M2.5 2.5l7 7M9.5 2.5l-7 7" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" />
        </svg>
      </button>
    );
  }
  return (
    <div className={styles.lookConfirm} role="group" aria-label={t.deleteGroup(look.name)}>
      <span>{failed ? t.deleteFailed : t.deleteConfirm(look.name)}</span>
      <div>
        <button type="button" className={styles.lookConfirmDelete} onClick={remove} disabled={busy}>
          {busy ? t.deleting : t.delete}
        </button>
        <button type="button" onClick={() => setConfirming(false)} disabled={busy}>{t.keep}</button>
      </div>
    </div>
  );
}

// Puts the look on today in the outfit calendar (ADR 0043); then links there.
// The look goes on today's calendar; the ring answers (owner, 2026-11-22), then the button is back.
function WearToday({ lookId }: { readonly lookId: string }) {
  const t = useMessages().compose.showcase;
  const feedback = useActionFeedback();
  const wear = () => feedback.run(async () => (await setCalendarDay({ day: localDay(), lookId })).ok);
  const says = feedback.state === "ok" ? t.onToday : feedback.state === "error" ? t.notAdded : t.wearToday;
  return (
    <button type="button" className={`${reveal.named} ${feedbackHost}`} data-name={says} aria-label={says} onClick={wear} disabled={feedback.busy}>
      <FeedbackIcon state={feedback.state} round={feedback.round}><CalendarIcon /></FeedbackIcon>
    </button>
  );
}
