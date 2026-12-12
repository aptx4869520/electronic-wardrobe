"use client";
import { useEffect } from "react";
import reveal from "@/components/reveal-label/reveal-label.module.css";

// Floats an icon's name above it (owner, 2026-12-12): one shared element under <body>, so a parent's
// overflow never clips it and nothing beside the icon moves. Hosts are `.reveal` and `.named` controls.
// - Waits OPEN_DELAY before the first name, so sweeping the pointer along a row does not flash names;
//   after one has shown, the next opens at once, until COOL_DOWN passes with none open.
// - Keyboard focus shows it at once. Pressing hides it until the pointer leaves.
// - The chosen one (aria-pressed / aria-current) already shows its name beside the icon: no float.
// - Touch screens show the label in the page instead, so nothing floats there.
const OPEN_DELAY = 300;
const COOL_DOWN = 400;
const GAP = 7;
const HOSTS = `.${reveal.reveal}, .${reveal.named}`;
const CHOSEN = '[aria-pressed="true"], [aria-current="page"]';

function nameOf(host: HTMLElement): string {
  const label = host.querySelector(`.${reveal.label}`)?.textContent?.trim();
  return host.dataset.name || label || host.getAttribute("aria-label") || "";
}

export function RevealNameTip() {
  useEffect(() => {
    if (!window.matchMedia("(hover: hover) and (pointer: fine)").matches) return;
    const tip = document.createElement("div");
    tip.className = reveal.tip;
    tip.setAttribute("aria-hidden", "true");
    document.body.append(tip);

    let host: HTMLElement | null = null;
    let quiet: HTMLElement | null = null;
    let timer: number | undefined;
    let warmUntil = 0;

    const place = (target: HTMLElement) => {
      const box = target.getBoundingClientRect();
      const width = tip.offsetWidth;
      const left = Math.min(Math.max(8, box.left + box.width / 2 - width / 2), window.innerWidth - width - 8);
      const above = box.top - tip.offsetHeight - GAP;
      tip.style.left = `${left}px`;
      tip.style.top = `${above < 8 ? box.bottom + GAP : above}px`;
    };
    const show = (target: HTMLElement) => {
      const name = nameOf(target);
      if (!name || target.matches(CHOSEN) || target.classList.contains(reveal.keep) || target === quiet || !target.isConnected) return;
      tip.textContent = name;
      place(target);
      tip.dataset.open = "";
      warmUntil = Infinity;
    };
    const hide = () => {
      window.clearTimeout(timer);
      if (tip.hasAttribute("data-open")) warmUntil = Date.now() + COOL_DOWN;
      delete tip.dataset.open;
    };
    const enter = (target: HTMLElement) => {
      window.clearTimeout(timer);
      host = target;
      if (Date.now() < warmUntil) show(target);
      else timer = window.setTimeout(() => host === target && show(target), OPEN_DELAY);
    };

    const stop = new AbortController();
    const on = { capture: true, signal: stop.signal } as const;
    const hostOf = (target: EventTarget | null) =>
      target instanceof Element ? (target.closest(HOSTS) as HTMLElement | null) : null;

    document.addEventListener("pointerover", event => {
      const next = hostOf(event.target);
      if (next && next !== host) enter(next);
    }, on);
    document.addEventListener("pointerout", event => {
      const from = hostOf(event.target);
      if (!from || from.contains(event.relatedTarget as Node | null)) return;
      if (quiet === from) quiet = null;
      host = null;
      hide();
    }, on);
    document.addEventListener("pointerdown", event => {
      const pressed = hostOf(event.target);
      if (pressed) quiet = pressed;
      hide();
    }, on);
    document.addEventListener("focusin", event => {
      const next = hostOf(event.target);
      if (next && document.documentElement.dataset.revealInput === "keyboard" && next.matches(":focus-visible")) {
        host = next;
        show(next);
      }
    }, on);
    document.addEventListener("focusout", event => {
      if (hostOf(event.target) === host && !host?.matches(":hover")) hide();
    }, on);
    window.addEventListener("scroll", hide, { capture: true, passive: true, signal: stop.signal });
    window.addEventListener("resize", hide, { signal: stop.signal });

    return () => {
      stop.abort();
      window.clearTimeout(timer);
      tip.remove();
    };
  }, []);
  return null;
}
