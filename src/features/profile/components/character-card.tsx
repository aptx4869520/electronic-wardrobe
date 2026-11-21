"use client";

import Image from "next/image";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useEffect, useRef, useState, type ChangeEvent } from "react";
import type { CharacterStyle } from "@/features/profile/character-style";
import { advanceCharacter, removeCharacter, startCharacter, type CharacterResult } from "@/features/profile/actions/character";
import reveal from "@/components/reveal-label/reveal-label.module.css";
import styles from "@/features/profile/components/character-card.module.css";
import { shrinkPhoto } from "@/features/profile/components/shrink-photo";

const POLL_MS = 2500;
// A few failed checks in a row (a dropped connection) before giving up on the run.
const MAX_MISSES = 4;

interface CharacterCardProps {
  readonly characterUrl: string | null;
  // What the next run costs: "free" for the first one, a number of points, or null when not charged.
  readonly cost: "free" | number | null;
  // What the member has to spend, beside the cost (owner, 2026-11-22): a number, "unlimited" for the
  // no-charge list, or null when it could not be read.
  readonly points?: number | "unlimited" | null;
}

type Phase = "idle" | "consent" | "working";

// The two looks (ADR 0092): the trial's big-head figure, or one that keeps the photo's pose.
const LOOKS: readonly { readonly value: CharacterStyle; readonly label: string; readonly hint: string }[] = [
  { value: "chibi", label: "Chibi", hint: "Big head, standing, facing you" },
  { value: "pose", label: "My pose", hint: "Slimmer, in the pose from your photo" },
];

const costLabel = (cost: CharacterCardProps["cost"]) =>
  cost === "free" ? "Free the first time" : typeof cost === "number" ? `${cost} point${cost === 1 ? "" : "s"}` : null;

// The member's pixel character (ADR 0092): made from one photo, which is not kept.
export function CharacterCard({ characterUrl, cost, points = null }: CharacterCardProps) {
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
        setMessage(<>This needs {result.cost} point{result.cost === 1 ? "" : "s"}; you have {result.balance}. <Link href="/plans">Get points</Link></>);
        return;
      case "not-a-photo":
        setMessage("That file is not a photo we can read. Try a JPEG or PNG.");
        return;
      case "failed":
        setMessage("Your character could not be drawn this time. Nothing was charged; try another photo.");
        return;
      default:
        setMessage("Making characters is unavailable right now. Try again soon.");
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
    else setMessage("Removing is unavailable right now. Try again soon.");
  }

  const price = costLabel(cost);
  return (
    <section className={styles.card} aria-labelledby="character-title">
      <div className={styles.stage} data-empty={!characterUrl || undefined} data-working={phase === "working" || undefined}>
        {characterUrl ? (
          <Image src={characterUrl} alt="Your pixel character" width={56} height={112} className={styles.sprite} unoptimized />
        ) : null}
      </div>
      <div className={styles.body}>
        <h2 id="character-title">Pixel character</h2>
        <p className={styles.muted}>
          A little pixel figure of you, drawn from one full-length photo.
        </p>
        {phase === "consent" ? (
          <div className={styles.consent}>
            <fieldset className={styles.looks}>
              <legend>Look</legend>
              {LOOKS.map((option) => (
                <label key={option.value}>
                  <input type="radio" name="character-look" value={option.value} checked={look === option.value} onChange={() => setLook(option.value)} />
                  <span><strong>{option.label}</strong> · {option.hint}</span>
                </label>
              ))}
            </fieldset>
            <label>
              <input type="checkbox" checked={agreed} onChange={(event) => setAgreed(event.target.checked)} />
              <span>I agree that my photo is sent to our image model (on Replicate) to draw my character. The photo is not kept.</span>
            </label>
            <div className={styles.actions}>
              <button type="button" className={styles.primary} disabled={!agreed} onClick={() => input.current?.click()}>
                Choose a photo
              </button>
              <button type="button" className={styles.secondary} onClick={() => { setPhase("idle"); setAgreed(false); }}>
                Cancel
              </button>
            </div>
          </div>
        ) : (
          <div className={styles.actions}>
            <button type="button" className={styles.primary} disabled={phase === "working"} onClick={() => { setMessage(""); setPhase("consent"); }}>
              {characterUrl ? "Make a new one" : "Make my character"}
            </button>
            {characterUrl && phase !== "working" ? (
              <button type="button" className={styles.secondary} onClick={remove}>Remove</button>
            ) : null}
            {/* The cost, what the member has and where to get more, on one quiet line with even dots
                between (owner, 2026-11-22). */}
            {phase !== "working" && (price || points !== null) ? (
              <span className={styles.meta}>
                {price ? <span>{price}</span> : null}
                {points === "unlimited" ? (
                  <span className={`${styles.unlimited} ${reveal.reveal}`} tabIndex={0}>
                    <svg viewBox="0 0 48 24" width="24" height="12" aria-hidden="true" fill="none" stroke="currentColor" strokeWidth="3.4" strokeLinecap="round">
                      <path d="M24 12c-4.2-5.4-7.6-8-11-8a8 8 0 0 0 0 16c3.4 0 6.8-2.6 11-8zm0 0c4.2 5.4 7.6 8 11 8a8 8 0 0 0 0-16c-3.4 0-6.8 2.6-11 8z" />
                    </svg>
                    <span className={`${reveal.label} ${reveal.labelAfter}`}>Unlimited points</span>
                  </span>
                ) : typeof points === "number" ? (
                  <>
                    <span>{points} {points === 1 ? "point" : "points"} left</span>
                    <Link href="/plans" className={styles.more}>Get more</Link>
                  </>
                ) : null}
              </span>
            ) : null}
          </div>
        )}
        <input ref={input} type="file" accept="image/jpeg,image/png,image/webp" hidden onChange={choose} />
        <p role="status" aria-live="polite" className={styles.message}>
          {phase === "working" ? "Drawing your character… this takes about half a minute." : message}
        </p>
      </div>
    </section>
  );
}
