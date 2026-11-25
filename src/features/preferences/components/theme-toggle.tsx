"use client";

import { useEffect, useRef, useState, useSyncExternalStore, type MouseEvent } from "react";
import { THEME_STORAGE_KEY, type Theme } from "@/features/preferences/theme";
import { useMessages } from "@/i18n/client";

// The light/dark switch (owner, 2026-11-24): in the account menu, and beside "Log in" for visitors.
// The new colours open in a circle from the switch (sample A, globals.css "theme-reveal"); a browser
// without the View Transitions API changes at once.

const DARK_QUERY = "(prefers-color-scheme: dark)";

function currentTheme(): Theme {
  const chosen = document.documentElement.dataset.theme;
  if (chosen === "light" || chosen === "dark") return chosen;
  return window.matchMedia(DARK_QUERY).matches ? "dark" : "light";
}

function subscribe(notify: () => void) {
  const query = window.matchMedia(DARK_QUERY);
  const observer = new MutationObserver(notify);
  observer.observe(document.documentElement, { attributes: true, attributeFilter: ["data-theme"] });
  query.addEventListener("change", notify);
  return () => { observer.disconnect(); query.removeEventListener("change", notify); };
}

// The member's choice: a theme, or "system" to follow the device again.
export type ThemeChoice = Theme | "system";

export function chosenTheme(): ThemeChoice {
  const chosen = document.documentElement.dataset.theme;
  return chosen === "light" || chosen === "dark" ? chosen : "system";
}

// Resolves once the new colours are fully shown.
export function switchTheme(next: ThemeChoice, from: HTMLElement): Promise<void> {
  const root = document.documentElement;
  const box = from.getBoundingClientRect();
  const x = box.left + box.width / 2;
  const y = box.top + box.height / 2;
  root.style.setProperty("--theme-x", `${x}px`);
  root.style.setProperty("--theme-y", `${y}px`);
  // Far enough to cover the farthest corner of the window.
  root.style.setProperty("--theme-r", `${Math.hypot(Math.max(x, window.innerWidth - x), Math.max(y, window.innerHeight - y))}px`);
  const apply = () => {
    try {
      if (next === "system") window.localStorage.removeItem(THEME_STORAGE_KEY);
      else window.localStorage.setItem(THEME_STORAGE_KEY, next);
    } catch { /* the choice lasts for this page only */ }
    if (next === "system") delete root.dataset.theme;
    else root.dataset.theme = next;
  };
  // Nothing changes on screen (e.g. "system" while the device already shows the same theme): no reveal.
  const before = currentTheme();
  const after = next === "system" ? (window.matchMedia(DARK_QUERY).matches ? "dark" : "light") : next;
  if (before === after || typeof document.startViewTransition !== "function") { apply(); return Promise.resolve(); }
  root.dataset.themeSwitching = "";
  const transition = document.startViewTransition(apply);
  return transition.finished.catch(() => undefined).finally(() => { delete root.dataset.themeSwitching; });
}

export function ThemeToggle({ className, withLabel = false, onSwitched }: {
  readonly className?: string;
  // In the account menu the switch says what it turns on; beside "Log in" it is an icon only.
  readonly withLabel?: boolean;
  readonly onSwitched?: () => void;
}) {
  const t = useMessages().account.navAction;
  const theme = useSyncExternalStore(subscribe, currentTheme, () => "light" as Theme);
  const next: Theme = theme === "dark" ? "light" : "dark";
  const label = next === "dark" ? t.themeDark : t.themeLight;
  // While the reveal plays the page is covered by its snapshot, so the browser reports the pointer as
  // having left the switch and the faint resting look came back under the pointer (owner, 2026-11-25).
  // Leaves during the reveal are ignored; afterwards the switch stays lit while the pointer is still
  // where it pressed, until it really leaves.
  const [lit, setLit] = useState(false);
  const switching = useRef(false);
  const self = useRef<HTMLButtonElement>(null);
  // The browser already counted the pointer as gone, so no leave comes when it really goes: the first
  // move outside the switch puts the faint look back.
  useEffect(() => {
    if (!lit) return;
    const onMove = (event: PointerEvent) => {
      if (switching.current) return;
      if (!(event.target instanceof Node && self.current?.contains(event.target))) setLit(false);
    };
    document.addEventListener("pointermove", onMove);
    return () => document.removeEventListener("pointermove", onMove);
  }, [lit]);
  return (
    <button
      ref={self}
      type="button"
      className={className}
      aria-label={withLabel ? undefined : label}
      data-theme-toggle
      data-lit={lit || undefined}
      onMouseLeave={() => { if (!switching.current) setLit(false); }}
      onClick={(event: MouseEvent<HTMLButtonElement>) => {
        const button = event.currentTarget;
        const { clientX, clientY } = event;
        const byPointer = event.detail > 0;
        switching.current = true;
        setLit(byPointer);
        void switchTheme(next, button).then(() => {
          switching.current = false;
          const under = document.elementFromPoint(clientX, clientY);
          setLit(byPointer && Boolean(under && button.contains(under)));
        });
        // A pointer press should not leave the switch focused (the keyboard keeps focus).
        if (event.detail > 0) event.currentTarget.blur();
        onSwitched?.();
      }}
    >
      <svg viewBox="0 0 24 24" width="16" height="16" aria-hidden="true" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round">
        {next === "dark"
          ? <path d="M20 14.5A8 8 0 1 1 9.5 4a6.5 6.5 0 0 0 10.5 10.5z" />
          : <><circle cx="12" cy="12" r="4" /><path d="M12 2v2M12 20v2M4.9 4.9l1.4 1.4M17.7 17.7l1.4 1.4M2 12h2M20 12h2M4.9 19.1l1.4-1.4M17.7 6.3l1.4-1.4" /></>}
      </svg>
      {withLabel ? <span>{label}</span> : null}
    </button>
  );
}
