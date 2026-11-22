"use client";

import dynamic from "next/dynamic";
import { motion } from "motion/react";
import { useCallback, useEffect, useMemo, useRef, useState, type PointerEvent } from "react";
import type { CloudView } from "@/features/garments/components/garment-cloud-scene";
import type { Garment } from "@/features/garments/types";
import { garmentHasPhoto } from "@/features/wardrobe/member-wardrobe";
import { MOTION } from "@/lib/config/motion";
import styles from "@/features/garments/components/closet.module.css";

// WebGL is client-only, and only loaded when the cloud is shown.
const GarmentCloudScene = dynamic(() => import("@/features/garments/components/garment-cloud-scene"), { ssr: false });

interface GarmentCloudViewProps {
  readonly garments: readonly Garment[];
  readonly selectedId?: string;
  readonly onSelect: (garmentId: string) => void;
  readonly onOpen: (garment: Garment, trigger: HTMLButtonElement) => void;
  readonly interactionDisabled?: boolean;
}

const DRAG_TURN = 0.006; // radians per pixel
const CLICK_SLOP = 6; // pixels a press may move and still count as a click
const WHEEL_ZOOM = 0.0012;
const PINCH_ZOOM = 0.004;
const NAME_OFFSET = 16; // pixels between the pointer and the hovered piece's name
const RESERVE_MARGIN = 16; // pixels kept between the cloud and the Add button
const clamp = (value: number, min: number, max: number) => Math.min(max, Math.max(min, value));

// The Closet's cloud view (ADR 0073): drag to turn it, scroll or pinch to come closer, click a piece
// to open it. A list of the pieces sits under the canvas for keyboards and screen readers: Tab moves
// through it, the focused piece grows in the cloud, Enter opens it.
export function GarmentCloudView({ garments: all, selectedId, onSelect, onOpen, interactionDisabled = false }: GarmentCloudViewProps) {
  // Pieces without a photo would float as blank cards; they stay in the grid and its list.
  const garments = useMemo(() => all.filter(garmentHasPhoto), [all]);
  const stage = useRef<HTMLDivElement>(null);
  // The hovered piece's name follows the pointer; it is moved directly, without a render per move.
  const nameTag = useRef<HTMLParagraphElement>(null);
  const buttons = useRef(new Map<string, HTMLButtonElement>());
  const view = useRef<CloudView>({ yaw: 0, pitch: -0.12, zoom: 0.08, dragged: false, touchedAt: 0, reserve: 0 });
  const pointers = useRef(new Map<number, { x: number; y: number }>());
  const start = useRef({ x: 0, y: 0, pinch: 0 });
  const [hoveredId, setHoveredId] = useState<string | null>(null);
  const [focusedId, setFocusedId] = useState<string | null>(null);
  const highlightedId = focusedId ?? hoveredId;
  const named = garments.find((garment) => garment.id === highlightedId) ?? null;

  const touch = () => { view.current.touchedAt = performance.now(); };

  const pick = useCallback((id: string) => {
    const garment = garments.find((item) => item.id === id);
    const trigger = buttons.current.get(id);
    if (!garment || !trigger || interactionDisabled) return;
    onSelect(id);
    onOpen(garment, trigger);
  }, [garments, interactionDisabled, onOpen, onSelect]);

  // The cloud keeps clear of what floats over its foot (the Add button, or the demo notice): the
  // strip from their top edge, with a margin, to the stage's bottom. Measured again on resize.
  useEffect(() => {
    const element = stage.current;
    if (!element) return;
    const measure = () => {
      const box = element.getBoundingClientRect();
      const tops = [styles.addPiece, styles.demoNotice]
        .flatMap((name) => [...document.querySelectorAll<HTMLElement>(`.${CSS.escape(name)}`)])
        .map((item) => item.getBoundingClientRect().top)
        .filter((top) => top < box.bottom && top > box.top);
      view.current.reserve = tops.length ? box.bottom - Math.min(...tops) + RESERVE_MARGIN : 0;
    };
    measure();
    const observer = new ResizeObserver(measure);
    observer.observe(element);
    window.addEventListener("resize", measure);
    return () => {
      observer.disconnect();
      window.removeEventListener("resize", measure);
    };
  }, []);

  // The wheel moves closer or further instead of scrolling the page while over the cloud.
  useEffect(() => {
    const element = stage.current;
    if (!element || interactionDisabled) return;
    function wheel(event: WheelEvent) {
      event.preventDefault();
      const lines = event.deltaMode === 1 ? 16 : event.deltaMode === 2 ? 400 : 1;
      view.current.zoom = clamp(view.current.zoom - event.deltaY * lines * WHEEL_ZOOM, 0, 1);
      touch();
    }
    element.addEventListener("wheel", wheel, { passive: false });
    return () => element.removeEventListener("wheel", wheel);
  }, [interactionDisabled]);

  const pinchDistance = () => {
    const [a, b] = [...pointers.current.values()];
    return a && b ? Math.hypot(a.x - b.x, a.y - b.y) : 0;
  };

  function down(event: PointerEvent<HTMLDivElement>) {
    if (interactionDisabled) return;
    pointers.current.set(event.pointerId, { x: event.clientX, y: event.clientY });
    if (pointers.current.size === 1) { start.current = { x: event.clientX, y: event.clientY, pinch: 0 }; view.current.dragged = false; }
    if (pointers.current.size === 2) { start.current.pinch = pinchDistance(); view.current.dragged = true; }
    touch();
  }

  // Keeps the name beside the pointer, on the side with room, inside the stage.
  function placeName(event: PointerEvent<HTMLDivElement>) {
    const tag = nameTag.current;
    const box = stage.current?.getBoundingClientRect();
    if (!tag || !box) return;
    const x = event.clientX - box.left;
    const y = event.clientY - box.top;
    const width = tag.offsetWidth;
    const left = x + NAME_OFFSET + width > box.width - 8 ? x - NAME_OFFSET - width : x + NAME_OFFSET;
    const top = Math.min(Math.max(y + NAME_OFFSET, 8), box.height - tag.offsetHeight - 8);
    tag.style.setProperty("--name-x", `${Math.max(8, left)}px`);
    tag.style.setProperty("--name-y", `${top}px`);
  }

  function move(event: PointerEvent<HTMLDivElement>) {
    if (event.pointerType === "mouse") placeName(event);
    const last = pointers.current.get(event.pointerId);
    if (!last || interactionDisabled) return;
    const next = { x: event.clientX, y: event.clientY };
    pointers.current.set(event.pointerId, next);
    if (pointers.current.size === 2) {
      const distance = pinchDistance();
      view.current.zoom = clamp(view.current.zoom + (distance - start.current.pinch) * PINCH_ZOOM, 0, 1);
      start.current.pinch = distance;
    } else {
      view.current.yaw += (next.x - last.x) * DRAG_TURN;
      view.current.pitch = clamp(view.current.pitch + (next.y - last.y) * DRAG_TURN, -0.9, 0.9);
      if (Math.hypot(next.x - start.current.x, next.y - start.current.y) > CLICK_SLOP) view.current.dragged = true;
    }
    touch();
  }

  function up(event: PointerEvent<HTMLDivElement>) {
    pointers.current.delete(event.pointerId);
    // Cleared after the click that ends this press has been handled by the scene.
    if (pointers.current.size === 0) setTimeout(() => { view.current.dragged = false; }, 0);
  }

  return (
    <motion.div
      ref={stage}
      className={styles.cloudView}
      role="region"
      aria-label="Cloud of pieces. Drag to turn it, scroll or pinch to come closer, and click a piece to open it. Tab through the list to choose by keyboard."
      onPointerDown={down}
      onPointerMove={move}
      onPointerUp={up}
      onPointerCancel={up}
      onPointerLeave={(event) => { if (event.pointerType === "mouse") up(event); }}
      initial={{ opacity: 0 }}
      animate={{ opacity: 1 }}
      exit={{ opacity: 0 }}
      transition={{ duration: 0.3, ease: MOTION.easing.enter }}
    >
      <div className={styles.cloudCanvas} data-pointer={hoveredId ? "piece" : undefined}>
        <GarmentCloudScene garments={garments} view={view} highlightedId={highlightedId} onHover={setHoveredId} onPick={pick} />
      </div>
      {/* Beside the pointer while hovering; at the top while a piece is chosen by keyboard. */}
      <p
        ref={nameTag}
        className={styles.cloudName}
        aria-hidden="true"
        data-shown={named ? true : undefined}
        data-place={focusedId ? "top" : "pointer"}
      >
        {named?.name ?? ""}
      </p>
      <ol className={styles.cloudList} aria-label="Pieces">
        {garments.map((garment) => (
          <li key={garment.id}>
            <button
              type="button"
              ref={(element) => { if (element) buttons.current.set(garment.id, element); else buttons.current.delete(garment.id); }}
              aria-current={garment.id === selectedId ? "true" : undefined}
              disabled={interactionDisabled}
              onFocus={() => setFocusedId(garment.id)}
              onBlur={() => setFocusedId((current) => (current === garment.id ? null : current))}
              onClick={() => pick(garment.id)}
            >
              {garment.name}
            </button>
          </li>
        ))}
      </ol>
    </motion.div>
  );
}
