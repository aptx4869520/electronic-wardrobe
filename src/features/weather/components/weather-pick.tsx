"use client";

import Link from "next/link";
import { useMemo, useRef, useState } from "react";
import { GarmentImage } from "@/features/garments/components/garment-image";
import type { Garment } from "@/features/garments/types";
import type { Commute, Layering } from "@/features/preferences/outfit-preferences";
import { aiOutfitPick, saveOutfitAnswers, weatherPickContext, type AiAllowance, type PickContext } from "@/features/weather/actions/weather-pick";
import type { AiLook } from "@/features/weather/server/ai-outfit-pick";
import type { Sensitivity } from "@/features/weather/outfit-basis";
import { OCCASIONS, pickOutfits, type Occasion, type PickNote } from "@/features/weather/outfit-pick";
import { GARMENT_IMAGE_PLACEHOLDER } from "@/features/wardrobe/member-wardrobe";
import { useMessages } from "@/i18n/client";
import reveal from "@/components/reveal-label/reveal-label.module.css";
import styles from "@/features/weather/components/weather-pick.module.css";

type Ready = Extract<PickContext, { status: "ready" }>;
type Shown =
  | { readonly status: "closed" }
  | { readonly status: "loading" }
  | { readonly status: "denied" }
  | { readonly status: "questions"; readonly context: Ready }
  | { readonly status: "looks"; readonly context: Ready }
  | Exclude<PickContext, Ready>;

// The AI pick's state (ADR 0103): asked for, its looks, or why there are none.
type AiShown =
  | { readonly status: "loading" }
  | { readonly status: "ready"; readonly looks: readonly AiLook[]; readonly kept: boolean }
  | { readonly status: "failed" }
  | { readonly status: "short"; readonly cost: number; readonly balance: number };

interface Answers {
  readonly sensitivity: Sensitivity | null;
  readonly commute: Commute | null;
  readonly layering: Layering | null;
}

const SKIPPED_KEY = "ordrobe.weatherPick.skippedQuestions";
const readSkipped = () => { try { return window.localStorage.getItem(SKIPPED_KEY) === "1"; } catch { return false; } };
const keepSkipped = () => { try { window.localStorage.setItem(SKIPPED_KEY, "1"); } catch { /* private window: asked again next visit */ } };

// "What to wear" beside the weather pill on Compose (owner, 2026-11-23, layout A): a bottom sheet with
// the occasion, three looks from the member's own closet picked by the rules in outfit-pick, and "wear
// this", which puts the look on the stage. The first time, it asks three questions; they can skip.
export function WeatherPick({ garments, onWear }: {
  readonly garments: readonly Garment[];
  readonly onWear: (garmentIds: readonly string[]) => void;
}) {
  const t = useMessages().weatherPick;
  const dialogRef = useRef<HTMLDialogElement>(null);
  const [shown, setShown] = useState<Shown>({ status: "closed" });
  const [occasion, setOccasion] = useState<Occasion>("everyday");
  const [skip, setSkip] = useState<readonly string[]>([]);
  const [answers, setAnswers] = useState<Answers>({ sensitivity: null, commute: null, layering: null });
  const [ai, setAi] = useState<AiShown | null>(null);
  const [allowance, setAllowance] = useState<AiAllowance | null>(null);
  // Where the weather was read for, so the AI pick reads the same day.
  const located = useRef<{ lat: number; lon: number } | undefined>(undefined);

  function show(next: Shown) {
    setShown(next);
    const dialog = dialogRef.current;
    if (dialog && !dialog.open) dialog.showModal();
  }

  function arrive(result: PickContext) {
    if (result.status !== "ready") { show(result); return; }
    setAnswers({ sensitivity: result.preferences.sensitivity, commute: result.preferences.commute, layering: result.preferences.layering });
    setAllowance(result.ai);
    show({ status: result.firstTime && !readSkipped() ? "questions" : "looks", context: result });
  }

  function open() {
    setSkip([]);
    setAi(null);
    show({ status: "loading" });
    void weatherPickContext().then(arrive, () => show({ status: "unavailable" }));
  }

  // Pressing "Use where I am" is the member asking, so the browser may prompt here.
  function locate() {
    if (!("geolocation" in navigator)) { show({ status: "denied" }); return; }
    show({ status: "loading" });
    navigator.geolocation.getCurrentPosition(
      (position) => {
        located.current = { lat: position.coords.latitude, lon: position.coords.longitude };
        void weatherPickContext(located.current).then(arrive, () => show({ status: "unavailable" }));
      },
      () => show({ status: "denied" }),
      { maximumAge: 30 * 60 * 1000, timeout: 10_000 },
    );
  }

  function close() {
    dialogRef.current?.close();
  }

  const context = shown.status === "looks" || shown.status === "questions" ? shown.context : null;
  const byId = useMemo(() => new Map(garments.map((garment) => [garment.id, garment])), [garments]);
  const result = useMemo(() => {
    if (!context) return null;
    return pickOutfits({
      pieces: garments,
      day: context.day,
      preferences: { ...context.preferences, ...answers },
      occasion,
      recentlyWorn: new Set(context.recentlyWorn),
      wear: new Map(context.wear),
      today: context.today,
      skip,
    });
  }, [context, garments, answers, occasion, skip]);

  function wear(look: { readonly pieceIds: readonly string[] }) {
    onWear(look.pieceIds);
    close();
  }

  function askAi(again: boolean) {
    setAi({ status: "loading" });
    void aiOutfitPick({ occasion, again, location: located.current }).then((answer) => {
      if (answer.status === "ready") {
        setAllowance(answer.ai);
        setAi({ status: "ready", looks: answer.looks, kept: answer.kept });
      } else if (answer.status === "points-short") {
        setAi({ status: "short", cost: answer.cost, balance: answer.balance });
      } else {
        setAi({ status: "failed" });
      }
    }, () => setAi({ status: "failed" }));
  }

  const aiPrice = allowance ? (allowance.cost === 0 ? (allowance.freeLeft > 1000 ? t.ai.noCharge : t.ai.free(allowance.freeLeft)) : t.ai.cost(allowance.cost)) : "";

  function finishQuestions(save: boolean) {
    if (!context) return;
    if (save) void saveOutfitAnswers(answers);
    else keepSkipped();
    setShown({ status: "looks", context });
  }

  const note = (entry: PickNote): string => {
    const name = (id: string) => byId.get(id)?.name ?? "";
    switch (entry.kind) {
      case "warm-enough": return t.notes.warmEnough;
      case "too-light": return t.notes.tooLight;
      case "too-warm": return t.notes.tooWarm;
      case "layer-off": return t.notes.layerOff(name(entry.pieceId));
      case "rain-shoes": return t.notes.rainShoes(name(entry.pieceId));
      case "rain-risk": return t.notes.rainRisk(name(entry.pieceId));
      case "occasion": return t.notes.occasion;
      case "your-styles": return t.notes.yourStyles;
      case "colours": return t.notes.colours[entry.strategy];
      case "no-shoes": return t.notes.noShoes;
      case "no-outerwear": return t.notes.noOuterwear;
      case "worn-recently": return t.notes.wornRecently(name(entry.pieceId));
      case "too-many-colours": return t.notes.tooManyColours;
    }
  };

  const looks = result?.status === "ready" ? result.looks : [];
  // How the day feels, when the hourly forecast gave it: it is what the looks are picked for.
  const feels = (day: Ready["day"]) => typeof day.feelsMinC === "number" && typeof day.feelsMaxC === "number" ? ` · ${t.feels(day.feelsMinC, day.feelsMaxC)}` : "";

  return (
    <>
      <button type="button" className={`${styles.open} ${reveal.reveal}`} onClick={open} aria-label={t.openLabel} aria-haspopup="dialog">
        <SparkIcon /><span className={`${reveal.label} ${reveal.labelAfter}`}>{t.open}</span>
      </button>

      <dialog ref={dialogRef} className={styles.sheet} aria-labelledby="weather-pick-title"
        onClose={() => setShown({ status: "closed" })}
        onClick={(event) => { if (event.target === event.currentTarget) close(); }}>
        <div className={styles.body}>
          <span className={styles.grab} aria-hidden="true" />
          <header className={styles.head}>
            <p className={styles.eyebrow} id="weather-pick-title">
              {t.title}{context ? ` · ${t.range(context.day.minC, context.day.maxC)}${feels(context.day)}${context.day.rainChance !== null ? ` · ${t.rain(context.day.rainChance)}` : ""}` : ""}
            </p>
            <button type="button" className={styles.close} onClick={close} aria-label={t.close}>
              <svg viewBox="0 0 24 24" width="18" height="18" aria-hidden="true"><path d="M6 6l12 12M18 6L6 18" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" /></svg>
            </button>
          </header>

          {shown.status === "loading" ? <p className={styles.message} aria-busy="true">{t.loading}</p> : null}
          {shown.status === "needs-location" ? (
            <div className={styles.message}>
              <p>{t.needsLocation}</p>
              <div className={styles.actions}>
                <Link href="/profile?section=settings" className={styles.quiet}>{t.choosePlace}</Link>
                <button type="button" className={styles.primary} onClick={locate}>{t.locate}</button>
              </div>
            </div>
          ) : null}
          {shown.status === "denied" ? (
            <div className={styles.message}>
              <p>{t.needsLocation}</p>
              <div className={styles.actions}><Link href="/profile?section=settings" className={styles.primary}>{t.choosePlace}</Link></div>
            </div>
          ) : null}
          {shown.status === "outside" ? <p className={styles.message}>{t.outside}</p> : null}
          {shown.status === "unavailable" || shown.status === "signed-out" ? <p className={styles.message}>{t.unavailable}</p> : null}

          {shown.status === "questions" ? (
            <div className={styles.questions}>
              <p className={styles.intro}>{t.firstIntro}</p>
              <Question label={t.qSensitivity} options={t.sensitivity} value={answers.sensitivity}
                onChange={(value) => setAnswers({ ...answers, sensitivity: value as Sensitivity })} />
              <Question label={t.qCommute} options={t.commute} value={answers.commute}
                onChange={(value) => setAnswers({ ...answers, commute: value as Commute })} />
              <Question label={t.qLayering} options={t.layering} value={answers.layering}
                onChange={(value) => setAnswers({ ...answers, layering: value as Layering })} />
              <div className={styles.actions}>
                <button type="button" className={styles.text} onClick={() => finishQuestions(false)}>{t.skip}</button>
                <button type="button" className={styles.primary} onClick={() => finishQuestions(true)}>{t.showLooks}</button>
              </div>
            </div>
          ) : null}

          {shown.status === "looks" ? (
            <>
              <div className={styles.occasions} role="group" aria-label={t.occasionGroup}>
                {OCCASIONS.map((entry) => (
                  <button key={entry} type="button" className={styles.chip} aria-pressed={occasion === entry}
                    onClick={() => { setOccasion(entry); setSkip([]); setAi(null); }}>
                    {t.occasions[entry]}
                  </button>
                ))}
              </div>
              {ai ? (
                <AiLooks ai={ai} byId={byId} price={aiPrice} onWear={wear} onAgain={() => askAi(true)} onBack={() => setAi(null)} />
              ) : null}
              {!ai && result?.status === "not-enough" ? <p className={styles.message}>{t.notEnough}</p> : null}
              {!ai && result?.status === "ready" && looks.length === 0 ? <p className={styles.message}>{t.noMore}</p> : null}
              {!ai && looks.length ? (
                <ol className={styles.looks}>
                  {looks.map((look, index) => (
                    <li key={look.pieceIds.join()} className={styles.look} aria-label={t.lookLabel(index + 1, looks.length)}>
                      <div className={styles.flat}>
                        {look.pieceIds.map((id) => {
                          const garment = byId.get(id);
                          return garment ? (
                            <span key={id} className={styles.piece}>
                              <GarmentImage src={garment.imageUrl || GARMENT_IMAGE_PLACEHOLDER} alt={garment.name} fill sizes="88px" />
                            </span>
                          ) : null;
                        })}
                      </div>
                      <Meter total={look.warmth.total} need={look.warmth.needAtLow} label={t.warmthLabel(look.warmth.total, look.warmth.needAtLow)} />
                      <ul className={styles.notes}>
                        {look.notes.slice(0, 3).map((entry, at) => (
                          <li key={`${entry.kind}${"pieceId" in entry ? entry.pieceId : ""}`} data-first={at === 0 || undefined}>{note(entry)}</li>
                        ))}
                      </ul>
                      <button type="button" className={styles.primary} onClick={() => wear(look)}>{t.wear}</button>
                    </li>
                  ))}
                </ol>
              ) : null}
              {!ai && (looks.length || allowance) ? (
                <div className={styles.actions}>
                  {looks.length ? (
                    <button type="button" className={styles.quiet}
                      onClick={() => setSkip([...skip, ...looks.map((look) => look.pieceIds.join(","))])}>
                      {t.more}
                    </button>
                  ) : null}
                  {allowance && result?.status !== "not-enough" ? (
                    <button type="button" className={styles.ask} onClick={() => askAi(false)}>
                      <SparkIcon /><span>{t.ai.ask}</span><small>{aiPrice}</small>
                    </button>
                  ) : null}
                </div>
              ) : null}
            </>
          ) : null}
        </div>
      </dialog>
    </>
  );
}

// Claude's looks (ADR 0103), in the same cards as the quick picks, each with its reason.
function AiLooks({ ai, byId, price, onWear, onAgain, onBack }: {
  readonly ai: AiShown;
  readonly byId: ReadonlyMap<string, Garment>;
  readonly price: string;
  readonly onWear: (look: AiLook) => void;
  readonly onAgain: () => void;
  readonly onBack: () => void;
}) {
  const t = useMessages().weatherPick;
  if (ai.status === "loading") return <p className={styles.message} aria-busy="true">{t.ai.loading}</p>;
  return (
    <>
      {ai.status === "failed" ? <p className={styles.message}>{t.ai.failed}</p> : null}
      {ai.status === "short" ? (
        <div className={styles.message}>
          <p>{t.ai.short(ai.cost, ai.balance)}</p>
          <div className={styles.actions}><Link href="/plans" className={styles.primary}>{t.ai.getPoints}</Link></div>
        </div>
      ) : null}
      {ai.status === "ready" ? (
        <>
          {ai.kept ? <p className={styles.aiKept}>{t.ai.kept}</p> : null}
          <ol className={styles.looks}>
            {ai.looks.map((look, index) => (
              <li key={look.pieceIds.join()} className={styles.look} aria-label={t.lookLabel(index + 1, ai.looks.length)}>
                <div className={styles.flat}>
                  {look.pieceIds.map((id) => {
                    const garment = byId.get(id);
                    return garment ? (
                      <span key={id} className={styles.piece}>
                        <GarmentImage src={garment.imageUrl || GARMENT_IMAGE_PLACEHOLDER} alt={garment.name} fill sizes="88px" />
                      </span>
                    ) : null;
                  })}
                </div>
                <p className={styles.reason}><span className={styles.aiTag}>AI</span>{look.reason}</p>
                <button type="button" className={styles.primary} onClick={() => onWear(look)}>{t.wear}</button>
              </li>
            ))}
          </ol>
        </>
      ) : null}
      <div className={styles.actions}>
        <button type="button" className={styles.text} onClick={onBack}>{t.ai.back}</button>
        <button type="button" className={styles.ask} onClick={onAgain}>
          <SparkIcon /><span>{t.ai.again}</span><small>{price}</small>
        </button>
      </div>
    </>
  );
}

function Question({ label, options, value, onChange }: {
  readonly label: string;
  readonly options: Readonly<Record<string, string>>;
  readonly value: string | null;
  readonly onChange: (value: string) => void;
}) {
  return (
    <div className={styles.question} role="group" aria-label={label}>
      <p>{label}</p>
      <div className={styles.options}>
        {Object.entries(options).map(([key, text]) => (
          <button key={key} type="button" className={styles.chip} aria-pressed={value === key} onClick={() => onChange(key)}>{text}</button>
        ))}
      </div>
    </div>
  );
}

// Warmth against the day's low: the band is "about right", the mark is this look.
function Meter({ total, need, label }: { readonly total: number; readonly need: number; readonly label: string }) {
  const span = 0.6;
  const at = (value: number) => `${Math.min(100, Math.max(0, ((value - (need - span / 2)) / span) * 100))}%`;
  return (
    <div className={styles.meter} role="img" aria-label={label}>
      <span className={styles.band} style={{ left: at(need - 0.12), right: `calc(100% - ${at(need + 0.2)})` }} />
      <span className={styles.mark} style={{ left: at(total) }} />
    </div>
  );
}

// A small four-point spark: picked for you, unlike the weather pill's hanger hint.
function SparkIcon() {
  return (
    <svg viewBox="0 0 16 16" width="14" height="14" fill="currentColor" aria-hidden="true">
      <path d="M8 1.5c.4 3.2 1.3 4.1 4.5 4.5-3.2.4-4.1 1.3-4.5 4.5-.4-3.2-1.3-4.1-4.5-4.5 3.2-.4 4.1-1.3 4.5-4.5z" />
      <path d="M12.6 10.2c.2 1.3.6 1.7 1.9 1.9-1.3.2-1.7.6-1.9 1.9-.2-1.3-.6-1.7-1.9-1.9 1.3-.2 1.7-.6 1.9-1.9z" />
    </svg>
  );
}
