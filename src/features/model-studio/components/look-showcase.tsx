"use client";

import { AnimatePresence, motion } from "motion/react";
import Image from "next/image";
import dynamic from "next/dynamic";
import Link from "next/link";
import { useRouter, useSearchParams } from "next/navigation";
import { useCallback, useEffect, useMemo, useState } from "react";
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
import { CalendarIcon, LinkIcon, OpenIcon } from "@/components/icons/action-icons";
import reveal from "@/components/reveal-label/reveal-label.module.css";
import { setCalendarDay } from "@/features/calendar/actions/calendar";
import { localDay } from "@/features/calendar/calendar-day";

const PersonalPhotoStudio = dynamic(() => import("@/features/model-studio/components/personal-photo-studio").then(module => module.PersonalPhotoStudio), { ssr: false });

interface LookShowcaseProps {
  readonly mode: "demo" | "member" | "friend";
  readonly garments: readonly Garment[];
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
export function LookShowcase({ mode, garments, looks, pictures = {}, basePath = "/model?", savedBody = null }: LookShowcaseProps) {
  const params = useSearchParams();
  const byId = useMemo(() => new Map(garments.map((garment) => [garment.id, garment])), [garments]);
  const [lookId, setLookId] = useState(() => {
    const asked = params.get("look");
    return looks.some((look) => look.id === asked) ? asked : looks[0]?.id ?? null;
  });
  // ?photo=<id> (from the Photos page) opens Your photo try-on, starting from that kept picture.
  const askedPhoto = mode === "member" ? params.get("photo") : null;
  const [target, setTarget] = useState<"mannequin" | "photo">(askedPhoto ? "photo" : "mannequin");
  const [photoOpened, setPhotoOpened] = useState(Boolean(askedPhoto));
  const [copied, setCopied] = useState(false);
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
    if (!lookId) return;
    window.history.replaceState(window.history.state, "", `${basePath}look=${encodeURIComponent(lookId)}`);
  }, [basePath, lookId]);

  async function copyLink() {
    try {
      await navigator.clipboard.writeText(window.location.href);
      setCopied(true);
    } catch {
      setCopied(false);
    }
  }

  return (
    <div className={styles.page} data-mode-switch={mode === "member" || undefined}>
      <h1 className={styles.srOnly}>Model</h1>
      {mode === "member" ? <div className={styles.modeSwitch} role="group" aria-label="Try-on target">
        {(["mannequin", "photo"] as const).map(value => <button type="button" key={value} aria-pressed={target === value} title={value === "mannequin" ? "Try clothes on an adjustable 3D mannequin" : "Generate a full-length white-studio portrait using your face and clothes"}
          onClick={() => { setTarget(value); if (value === "photo") setPhotoOpened(true); }}>
          {target === value ? <motion.span className={styles.modeActive} layoutId="try-on-target" transition={{ type: "spring", stiffness: 420, damping: 36 }} /> : null}
          <span className={styles.modeLabel}>{value === "mannequin" ? "Mannequin try-on" : "Your photo try-on"}</span>
        </button>)}
      </div> : null}
      {mode === "member" && photoOpened ? <div className={styles.photoWorkspace} hidden={target !== "photo"}>
        <PersonalPhotoStudio active={target === "photo"} garments={garments} looks={looks} look={look} onSelectLook={setLookId} savedPhotoId={askedPhoto?.startsWith("tryon_") ? askedPhoto : null} />
      </div> : null}
      <div className={styles.workspace} style={target === "photo" ? { display: "none" } : undefined}>
        <section className={styles.stage} aria-label="Look on the mannequin">
          {look && mode === "member" ? (
            <div className={styles.sideSwitch} role="group" aria-label="Side">
              {(["front", "back"] as const).map((value) => (
                <button key={value} type="button" aria-pressed={side === value} onClick={() => setSide(value)}>
                  {side === value ? (
                    <motion.span className={styles.sideActive} layoutId="model-side" transition={{ type: "spring", stiffness: 420, damping: 36 }} />
                  ) : null}
                  <span className={styles.sideLabel}>{value === "front" ? "Front" : "Back"}</span>
                </button>
              ))}
            </div>
          ) : null}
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
                <p>{mode === "friend" ? "No looks shared yet." : "No saved looks yet."}</p>
                {mode !== "friend" ? <Link href="/outfits">Compose a look</Link> : null}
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

          {look ? (
            <div className={styles.caption}>
              <div>
                <h2>{look.name}</h2>
                <p>{worn.map((garment) => garment.name).join(" · ")}</p>
              </div>
              <div className={styles.actions}>
                {/* What you do with the look first; sharing it last. Icons, named on hover. */}
                {mode !== "friend" ? (
                  <Link className={reveal.reveal} href={`/outfits?look=${encodeURIComponent(look.id)}`}>
                    <span className={reveal.label}>Open in Compose</span><OpenIcon />
                  </Link>
                ) : null}
                {mode === "member" ? <WearToday key={look.id} lookId={look.id} /> : null}
                <button type="button" className={reveal.reveal} onClick={copyLink}>
                  <span className={reveal.label}>{copied ? "Copied" : "Copy link"}</span><LinkIcon />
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
                  if (!result.ok) setBodyNotice("This body is used now but could not be saved to your account.");
                }, () => setBodyNotice("This body is used now but could not be saved to your account."));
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
          <p className={styles.eyebrow} id="saved-looks-title">Saved looks</p>
          {looks.length === 0 ? (
            <p className={styles.note}>
              {mode === "friend" ? "Looks your friend saves appear here." : "Looks you save on Compose appear here, worn by the mannequin."}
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
                      setCopied(false);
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
    else setError(result.reason === "no-picture" ? "This picture is not ready to share." : "That did not work. Try again.");
  }

  const status = pinned === null
    ? "Friends see this look on the default mannequin."
    : pinned === shown ? "Friends see this picture." : "Friends see a picture you shared earlier.";
  return (
    <div className={styles.friendShare} aria-live="polite">
      <p>{error || status}</p>
      {confirming ? (
        <div className={styles.friendShareActions}>
          <span>Friends will see this look on your body.</span>
          <button type="button" className={styles.friendShareYes} disabled={busy} onClick={() => void act(true)}>Share</button>
          <button type="button" disabled={busy} onClick={() => setConfirming(false)}>Cancel</button>
        </div>
      ) : (
        <div className={styles.friendShareActions}>
          {canShare ? (
            <button type="button" disabled={busy} onClick={() => setConfirming(true)}>
              {pinned === null ? "Show friends this picture" : "Show friends this one instead"}
            </button>
          ) : null}
          {pinned !== null ? <button type="button" disabled={busy} onClick={() => void act(false)}>Stop sharing</button> : null}
        </div>
      )}
    </div>
  );
}

// The body being set, once the sliders' model is here (it is fetched when they first open).
function BodyPreviewLoader(props: Omit<Parameters<typeof BodyPreview>[0], "model">) {
  const { model, failed } = useBodyModel();
  if (!model) return <p className={styles.empty}>{failed ? "The sizes could not be loaded." : "Loading the mannequin…"}</p>;
  return <BodyPreview model={model} {...props} />;
}

// A friend's look: their try-on picture if they made one, otherwise its pieces side by side.
function FriendPicture({ src, pieces }: { readonly src?: string; readonly pieces: readonly Garment[] }) {
  if (src) {
    return (
      <figure className={styles.photo}>
        <Image src={src} alt="The display mannequin wearing this look" width={768} height={1024} sizes="(max-width: 720px) 100vw, 60vw" unoptimized />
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
  const src = demoTryOnUrl(garmentIds);
  if (!src) return <p className={styles.empty}>Nothing in this look can be worn by the mannequin.</p>;
  return (
    <figure className={styles.photo}>
      <Image
        src={src}
        alt="The display mannequin wearing this look"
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
      <button type="button" className={styles.lookRemove} aria-label={`Delete ${look.name}`} onClick={() => setConfirming(true)}>
        <svg viewBox="0 0 12 12" width="10" height="10" aria-hidden="true">
          <path d="M2.5 2.5l7 7M9.5 2.5l-7 7" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" />
        </svg>
      </button>
    );
  }
  return (
    <div className={styles.lookConfirm} role="group" aria-label={`Delete ${look.name}?`}>
      <span>{failed ? "Not deleted. Try again?" : `Delete “${look.name}”?`}</span>
      <div>
        <button type="button" className={styles.lookConfirmDelete} onClick={remove} disabled={busy}>
          {busy ? "Deleting…" : "Delete"}
        </button>
        <button type="button" onClick={() => setConfirming(false)} disabled={busy}>Keep</button>
      </div>
    </div>
  );
}

// Puts the look on today in the outfit calendar (ADR 0043); then links there.
function WearToday({ lookId }: { readonly lookId: string }) {
  const [state, setState] = useState<"idle" | "busy" | "done" | "failed">("idle");

  async function wear() {
    setState("busy");
    const result = await setCalendarDay({ day: localDay(), lookId });
    setState(result.ok ? "done" : "failed");
  }

  if (state === "done") {
    return <Link className={reveal.reveal} href="/calendar"><span className={reveal.label}>On today</span><OpenIcon /></Link>;
  }
  // A failure stays spelled out until it is tried again.
  return (
    <button type="button" className={state === "failed" ? undefined : reveal.reveal} onClick={wear} disabled={state === "busy"}>
      <span className={state === "failed" ? undefined : reveal.label}>
        {state === "failed" ? "Not added. Try again" : state === "busy" ? "Adding…" : "Wear today"}
      </span>
      <CalendarIcon />
    </button>
  );
}
