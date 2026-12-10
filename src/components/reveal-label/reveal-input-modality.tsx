"use client";
import { useEffect } from "react";

// Records how the member last acted, on <html data-reveal-input>: "pointer", "keyboard", or "typing"
// while a text field clicked into has the focus. The page starts as "pointer" (app/layout.tsx). Focus looks apply unless it says "pointer"
// (tools/postcss/pointer-state.cjs adds that to every stylesheet), so nothing a click leaves focused
// keeps looking picked, while a field being typed in still shows it.
const TEXT = 'input:not([type="checkbox"], [type="radio"], [type="range"], [type="file"], [type="button"], [type="submit"]), textarea, [contenteditable="true"]';
const isText = (target: EventTarget | null) => target instanceof Element && target.matches(TEXT);

export function RevealInputModality() {
  useEffect(() => {
    const root = document.documentElement;
    const set = (value: "pointer" | "keyboard" | "typing") => {
      if (root.dataset.revealInput !== value) root.dataset.revealInput = value;
    };
    const stop = new AbortController();
    const on = { capture: true, signal: stop.signal } as const;
    document.addEventListener("pointerdown", (event) => set(isText(event.target) ? "typing" : "pointer"), on);
    document.addEventListener("pointermove", (event) => {
      if (event.pointerType !== "touch" && !isText(document.activeElement)) set("pointer");
    }, on);
    document.addEventListener("focusin", (event) => {
      if (root.dataset.revealInput === "keyboard") return;
      set(isText(event.target) ? "typing" : "pointer");
    }, on);
    document.addEventListener("keydown", (event) => {
      if (!["Shift", "Control", "Alt", "Meta"].includes(event.key)) set("keyboard");
    }, on);
    return () => {
      stop.abort();
      set("pointer");
    };
  }, []);
  return null;
}
