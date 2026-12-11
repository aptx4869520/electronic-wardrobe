"use client";

import Image from "next/image";
import { useEffect, useId, useRef, useState, type KeyboardEvent } from "react";
import { CameraIcon, CheckIcon, CloseIcon } from "@/components/icons/action-icons";
import { useMessages } from "@/i18n/client";
import styles from "@/features/garments/components/photo-guide.module.css";

// Everyday phone photos of one white shirt (owner, 2026-12-11; a dress before): the straight-on, tilted,
// light-on-white and back shots are generated, the cropped and dim ones are made from the straight-on one.
const GOOD = "/photo-guides/shirt-straight.webp";
const TIPS = [
  { kind: "flat", second: null, secondIsGood: false },
  { kind: "straight", second: "/photo-guides/shirt-tilted.webp", secondIsGood: false },
  { kind: "frame", second: "/photo-guides/shirt-cropped.webp", secondIsGood: false },
  { kind: "contrast", second: "/photo-guides/shirt-light-on-white.webp", secondIsGood: false },
  { kind: "light", second: "/photo-guides/shirt-dim-light.webp", secondIsGood: false },
  { kind: "sides", second: "/photo-guides/shirt-back.webp", secondIsGood: true },
] as const;
// Opens on the second tip: the first one that shows a right and a wrong photo side by side.
const FIRST_OPEN = 1;
// A mouse crossing the list on its way to the photos does not switch tips.
const HOVER_DELAY_MS = 90;

// Set once the guide has been closed on this device, so it opens by itself only the first time.
const SEEN_KEY = "ordrobe.photo-guide.seen";

function seenBefore() {
  try { return localStorage.getItem(SEEN_KEY) === "1"; } catch { return true; }
}
function markSeen() {
  try { localStorage.setItem(SEEN_KEY, "1"); } catch { /* Private mode: it may open again next time. */ }
}

/**
 * How to photograph a piece (owner, 2026-12-11): a quiet link that opens a drawer on the right, so the
 * form never moves. `openFirst`: the member has no piece of their own yet; it then opens by itself, once.
 */
export function PhotoGuide({ openFirst = false }: { readonly openFirst?: boolean }) {
  const messages = useMessages().closet;
  const t = messages.createForm;
  const guide = messages.guide;
  const id = useId();
  const [open, setOpen] = useState(FIRST_OPEN);
  const tabs = useRef<(HTMLButtonElement | null)[]>([]);
  const drawer = useRef<HTMLDialogElement>(null);
  const hover = useRef<ReturnType<typeof setTimeout> | null>(null);

  function stopHover() {
    if (hover.current) clearTimeout(hover.current);
    hover.current = null;
  }
  useEffect(() => stopHover, []);

  useEffect(() => {
    const element = drawer.current;
    if (openFirst && element && !element.open && !seenBefore()) element.showModal();
    // The page stays mounted when left (cacheComponents): an open modal would keep the next page inert.
    return () => element?.close();
  }, [openFirst]);

  function choose(index: number) {
    stopHover();
    setOpen(index);
  }

  function onKeyDown(event: KeyboardEvent) {
    const last = TIPS.length - 1;
    const next = event.key === "ArrowDown" ? (open === last ? 0 : open + 1)
      : event.key === "ArrowUp" ? (open === 0 ? last : open - 1)
      : event.key === "Home" ? 0
      : event.key === "End" ? last
      : null;
    if (next === null) return;
    event.preventDefault();
    choose(next);
    tabs.current[next]?.focus();
  }

  return (
    <>
    <button type="button" className={styles.opener} aria-haspopup="dialog" onClick={() => { if (!drawer.current?.open) drawer.current?.showModal(); }}>
      <CameraIcon />{t.guideLink}
    </button>
    <dialog
      ref={drawer}
      className={styles.drawer}
      aria-labelledby={`${id}-title`}
      onClose={markSeen}
      onClick={(event) => { if (event.target === event.currentTarget) event.currentTarget.close(); }}
    >
      <div className={styles.guide}>
      <div className={styles.top}>
        <h2 id={`${id}-title`}>{t.guideTitle}</h2>
        <button type="button" className={styles.close} aria-label={t.guideClose} onClick={() => drawer.current?.close()}><CloseIcon /></button>
      </div>
      <p className={styles.lead}>{t.guideLead}</p>
      <div className={styles.split}>
        <div className={styles.tabs} role="tablist" aria-orientation="vertical" aria-labelledby={`${id}-title`} onKeyDown={onKeyDown}>
          {TIPS.map(({ kind }, index) => (
            <button
              key={kind}
              ref={(element) => { tabs.current[index] = element; }}
              id={`${id}-${kind}`}
              type="button"
              role="tab"
              aria-selected={index === open}
              tabIndex={index === open ? 0 : -1}
              onClick={() => choose(index)}
              onPointerEnter={(event) => {
                if (event.pointerType !== "mouse") return;
                stopHover();
                hover.current = setTimeout(() => setOpen(index), HOVER_DELAY_MS);
              }}
              onPointerLeave={stopHover}
            >
              {t[`${kind}Lead`]}
            </button>
          ))}
        </div>
        <div className={styles.panels}>
          {TIPS.map(({ kind, second, secondIsGood }, index) => {
            const captions: readonly string[] = guide[`${kind}Captions`];
            const photos = second ? [GOOD, second] : [GOOD];
            return (
              <div key={kind} className={styles.panel} role="tabpanel" aria-labelledby={`${id}-${kind}`} data-open={index === open || undefined} tabIndex={index === open ? 0 : -1}>
                <div className={styles.pair}>
                  {photos.map((src, place) => {
                    const good = place === 0 || secondIsGood;
                    return (
                      <figure key={src}>
                        <span className={styles.picture}>
                          <Image src={src} alt={guide.exampleAlt(captions[place])} fill sizes="200px" />
                        </span>
                        <figcaption data-good={good || undefined}>
                          {good ? <CheckIcon /> : <CloseIcon />}
                          {captions[place]}
                        </figcaption>
                      </figure>
                    );
                  })}
                </div>
                <p>{t[`${kind}Body`]}</p>
              </div>
            );
          })}
        </div>
      </div>
      <p className={styles.note}>{t.noBack}</p>
      </div>
    </dialog>
    </>
  );
}
