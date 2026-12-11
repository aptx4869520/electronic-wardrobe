"use client";

import Image from "next/image";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { InfoTip } from "@/components/info-tip/info-tip";
import { requireFilled } from "@/components/required-field/required-field";
import { useEffect, useRef, useState, type ChangeEvent } from "react";
import type { CharacterStyle } from "@/features/profile/character-style";
import { advanceCharacter, removeCharacter, startCharacter, type CharacterResult } from "@/features/profile/actions/character";
import styles from "@/features/profile/components/character-card.module.css";
import { SavedCharactersPanel } from "@/features/profile/components/saved-characters";
import type { SavedCharacters } from "@/features/profile/services/member-character";
import { shrinkPhoto } from "@/features/profile/components/shrink-photo";
import { useMessages } from "@/i18n/client";

const POLL_MS = 2500;
// A few failed checks in a row (a dropped connection) before giving up on the run.
const MAX_MISSES = 4;

interface CharacterCardProps {
  readonly characterUrl: string | null;
  // What the next run costs: "free" for the first one, a number of points, or null when not charged.
  readonly cost: "free" | number | null;
  // The saved characters (ADR 0098), shown on the right of the card.
  readonly saved?: SavedCharacters;
}

type Phase = "idle" | "consent" | "working";


// The member's pixel character (ADR 0092): made from one photo, which is not kept.
export function CharacterCard({ characterUrl, cost, saved }: CharacterCardProps) {
  const t = useMessages().people.profile.character;
  // The two looks (ADR 0092): the trial's big-head figure, or one that keeps the photo's pose.
  const looks: readonly { readonly value: CharacterStyle; readonly label: string; readonly hint: string }[] = [
    { value: "chibi", label: t.chibi, hint: t.chibiHint },
    { value: "pose", label: t.pose, hint: t.poseHint },
  ];
  const costLabel = (value: CharacterCardProps["cost"]) =>
    value === "free" ? t.free : typeof value === "number" ? t.points(value) : null;
  const router = useRouter();
  const input = useRef<HTMLInputElement>(null);
  const [phase, setPhase] = useState<Phase>("idle");
  const [agreed, setAgreed] = useState(false);
  const [look, setLook] = useState<CharacterStyle>("chibi");
  const [message, setMessage] = useState<React.ReactNode>("");
  const [token, setToken] = useState<string | null>(null);

  // While a run is working, ask again every few seconds until it is ready or has failed.
  useEffect(() => {
    if (!token) return;
    let stopped = false;
    let misses = 0;
    let timer: ReturnType<typeof setTimeout>;
    const tick = async () => {
      const result = await advanceCharacter(token).catch(() => ({ status: "unavailable" }) as const);
      if (stopped) return;
      if (result.status === "working") misses = 0;
      else if (result.status === "unavailable" && ++misses < MAX_MISSES) { /* try again */ }
      else {
        setToken(null);
        finish(result);
        return;
      }
      timer = setTimeout(tick, POLL_MS);
    };
    timer = setTimeout(tick, POLL_MS);
    return () => {
      stopped = true;
      clearTimeout(timer);
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps -- finish only reads setters and the router
  }, [token]);

  function finish(result: CharacterResult) {
    setPhase("idle");
    setAgreed(false);
    switch (result.status) {
      case "ready":
        setMessage("");
        router.refresh();
        return;
      case "points-short":
        setMessage(<>{t.pointsShort(result.cost, result.balance)} <Link href="/plans">{t.getPoints}</Link></>);
        return;
      case "full":
        // Nothing saved is deleted for a new one (ADR 0098): the member decides.
        setMessage(t.full(result.capacity));
        return;
      case "not-a-photo":
        setMessage(t.notAPhoto);
        return;
      case "failed":
        setMessage(t.failed);
        return;
      default:
        setMessage(t.unavailable);
    }
  }

  async function choose(event: ChangeEvent<HTMLInputElement>) {
    const file = event.target.files?.[0];
    event.target.value = "";
    if (!file) return;
    setMessage("");
    setPhase("working");
    const blob = await shrinkPhoto(file);
    if (!blob) return finish({ status: "not-a-photo" });
    const form = new FormData();
    form.set("photo", blob, "photo");
    form.set("consent", "yes");
    form.set("style", look);
    const result = await startCharacter(form).catch(() => ({ status: "unavailable" }) as const);
    if (result.status === "working") setToken(result.token);
    else finish(result);
  }

  async function remove() {
    setMessage("");
    const result = await removeCharacter();
    if (result.ok) router.refresh();
    else setMessage(t.removeUnavailable);
  }

  const price = costLabel(cost);
  return (
    <section className={styles.card} aria-labelledby="character-title">
      <div className={styles.stage} data-empty={!characterUrl || undefined} data-working={phase === "working" || undefined}>
        {characterUrl ? (
          <Image src={characterUrl} alt={t.alt} width={56} height={112} className={styles.sprite} unoptimized />
        ) : null}
      </div>
      <div className={styles.body}>
        <h2 id="character-title"><InfoTip title={t.title}>{t.intro}</InfoTip></h2>
        {phase === "consent" ? (
          <div className={styles.consent}>
            <fieldset className={styles.looks}>
              <legend>{t.look}</legend>
              {looks.map((option) => (
                <label key={option.value}>
                  <input type="radio" name="character-look" value={option.value} checked={look === option.value} onChange={() => setLook(option.value)} />
                  <span><strong>{option.label}</strong> · {option.hint}</span>
                </label>
              ))}
            </fieldset>
            <label>
              <input type="checkbox" required checked={agreed} onChange={(event) => setAgreed(event.target.checked)} />
              <span>{t.consent}</span>
            </label>
            <div className={styles.actions}>
              <button type="button" className={styles.primary} onClick={(event) => { if (requireFilled(event.currentTarget.parentElement?.parentElement)) input.current?.click(); }}>
                {t.choosePhoto}
              </button>
              <button type="button" className={styles.secondary} onClick={() => { setPhase("idle"); setAgreed(false); }}>
                {t.cancel}
              </button>
            </div>
          </div>
        ) : (
          <div className={styles.actions}>
            <button type="button" className={styles.primary} disabled={phase === "working"} onClick={() => { setMessage(""); setPhase("consent"); }}>
              {characterUrl ? t.makeNew : t.make}
            </button>
            {characterUrl && phase !== "working" ? (
              <button type="button" className={styles.secondary} onClick={remove}>{t.remove}</button>
            ) : null}
            {price && phase !== "working" ? <span className={styles.price}>{price}</span> : null}
          </div>
        )}
        <input ref={input} type="file" accept="image/jpeg,image/png,image/webp" hidden onChange={choose} />
        <p role="status" aria-live="polite" className={styles.message}>
          {phase === "working" ? t.working : message}
        </p>
      </div>
      {saved ? <SavedCharactersPanel {...saved} busy={phase === "working"} onMake={() => { setMessage(""); setPhase("consent"); }} /> : null}
    </section>
  );
}
