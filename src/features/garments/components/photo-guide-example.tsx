"use client";

import Image from "next/image";
import { AnimatePresence, motion } from "motion/react";
import { useEffect, useId, useRef, useState } from "react";
import { PhotoGalleryIcon } from "@/components/icons/action-icons";
import styles from "@/features/garments/components/photo-guide-example.module.css";

type Kind = "flat" | "straight" | "frame" | "contrast" | "light" | "sides";
const COAT = "/mock/garments/black-wool-coat.webp";
const CUTOUT = "/mock/garments/cutouts/black-wool-coat.png";
const EXAMPLES = {
  flat: { title: "Lay it flat", captions: ["Lay flat, with the whole piece visible"], src: ["/photo-guides/flat-lay-on-wood.png"] },
  straight: { title: "Shoot straight on", captions: ["Straight above", "Avoid tilted angles"], src: [CUTOUT, CUTOUT] },
  frame: { title: "Keep the whole piece", captions: ["Leave a little space", "Avoid cropped edges"], src: [CUTOUT, CUTOUT] },
  contrast: { title: "Use a plain, contrasting surface", captions: ["Dark on light", "Avoid low contrast"], src: [CUTOUT, CUTOUT] },
  light: { title: "Soft, even light", captions: ["Even daylight", "Avoid dark, uneven light"], src: [COAT, COAT] },
  sides: { title: "One piece, two sides", captions: ["Front", "Back · optional"], src: [CUTOUT, "/mock/garments/backs/black-wool-coat.png"] },
} as const;

export function PhotoGuideExample({ kind }: { readonly kind: Kind }) {
  const data = EXAMPLES[kind]; const id = useId();
  const root = useRef<HTMLSpanElement>(null); const trigger = useRef<HTMLButtonElement>(null);
  const closing = useRef<ReturnType<typeof setTimeout> | null>(null);
  const [placement, setPlacement] = useState<{ left: number; top: number } | null>(null);
  function stopClosing() { if (closing.current) clearTimeout(closing.current); }
  function show() {
    stopClosing(); const box = trigger.current?.getBoundingClientRect(); if (!box) return;
    setPlacement({ left: Math.max(12, Math.min(box.left - 12, innerWidth - Math.min(324, innerWidth - 24) - 12)), top: Math.max(12, Math.min(box.bottom + 8, innerHeight - (kind === "flat" ? 410 : 270))) });
  }
  useEffect(() => {
    if (!placement) return;
    const close = () => setPlacement(null);
    const outside = (event: PointerEvent) => { if (!root.current?.contains(event.target as Node)) close(); };
    window.addEventListener("resize", close); window.addEventListener("scroll", close, true); document.addEventListener("pointerdown", outside);
    return () => { window.removeEventListener("resize", close); window.removeEventListener("scroll", close, true); document.removeEventListener("pointerdown", outside); };
  }, [placement]);
  useEffect(() => () => { if (closing.current) clearTimeout(closing.current); }, []);
  return <span ref={root} className={styles.example}
    onPointerEnter={event => { if (event.pointerType === "mouse") show(); }}
    onPointerLeave={event => { if (event.pointerType === "mouse") { stopClosing(); closing.current = setTimeout(() => setPlacement(null), 160); } }}
    onBlur={event => { if (!event.currentTarget.contains(event.relatedTarget)) setPlacement(null); }}
    onKeyDown={event => { if (event.key === "Escape") { event.preventDefault(); setPlacement(null); } }}>
    <button ref={trigger} type="button" className={styles.trigger} aria-label={`${data.title}: photo examples`} aria-expanded={!!placement} aria-controls={placement ? id : undefined}
      onFocus={event => { if (event.currentTarget.matches(":focus-visible")) show(); }} onClick={() => placement ? setPlacement(null) : show()}><PhotoGalleryIcon /></button>
    <AnimatePresence>{placement ? <motion.span id={id} role="note" className={styles.panel} style={placement} initial={{ opacity: 0, y: 5 }} animate={{ opacity: 1, y: 0 }} exit={{ opacity: 0, y: 3 }} transition={{ duration: .16 }}>
      <span className={styles.title}>{data.title}</span>
      <span className={styles.pair} data-single={data.captions.length === 1 || undefined}>{data.captions.map((caption, index) => <span key={caption} className={styles.sample}>
        <span className={styles.picture} data-kind={kind} data-alternate={index === 1 || undefined}><Image src={data.src[index]} alt={`${caption} — illustrative photo example`} fill sizes={kind === "flat" ? "220px" : "145px"} /></span>
        <span className={styles.caption}>{caption}</span>
      </span>)}</span>
    </motion.span> : null}</AnimatePresence>
  </span>;
}
