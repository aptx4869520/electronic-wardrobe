"use client";

import Image from "next/image";
import { useEffect, useId, useRef, useState, type KeyboardEvent } from "react";
import { CheckIcon, CloseIcon } from "@/components/icons/action-icons";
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

/** How to photograph a piece (owner, 2026-12-11, layout C): the tips on the left, the chosen one on the right. */
export function PhotoGuide() {
  const messages = useMessages().closet;
  const t = messages.createForm;
  const guide = messages.guide;
  const id = useId();
  const [open, setOpen] = useState(FIRST_OPEN);
  const tabs = useRef<(HTMLButtonElement | null)[]>([]);
  const hover = useRef<ReturnType<typeof setTimeout> | null>(null);

  function stopHover() {
    if (hover.current) clearTimeout(hover.current);
    hover.current = null;
  }
  useEffect(() => stopHover, []);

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
    <section className={styles.guide} aria-labelledby={`${id}-title`}>
      <h2 id={`${id}-title`}>{t.guideTitle}</h2>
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
    </section>
  );
}
