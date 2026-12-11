"use client";

import { AnimatePresence, motion } from "motion/react";
import { useEffect, useId, useLayoutEffect, useRef, useState, useSyncExternalStore, type KeyboardEvent } from "react";
import { createPortal } from "react-dom";
import styles from "@/components/morph-select/morph-select.module.css";

export interface MorphSelectOption {
  readonly value: string;
  readonly label: string;
  readonly disabled?: boolean;
  // A colour shown in a small square before the label (the Color list).
  readonly swatch?: string;
}

interface MorphSelectProps {
  readonly value: string;
  readonly options: readonly MorphSelectOption[];
  readonly onChange: (value: string) => void;
  // Shown when no option has the value.
  readonly placeholder?: string;
  readonly disabled?: boolean;
  // Needed when no <label> wraps the select.
  readonly ariaLabel?: string;
  readonly ariaDescribedBy?: string;
  // Classes for the closed box; each place styles it like its other fields.
  readonly className?: string;
  // "dark" on dark panels (a piece's record).
  readonly tone?: "light" | "dark";
  readonly singleLine?: boolean;
  // Its form cannot be sent until something is chosen (components/required-field).
  readonly required?: boolean;
}

interface Placement {
  readonly left: number;
  readonly width: number;
  // The panel opens just under the box, or just above it when there is no room below.
  readonly top?: number;
  readonly bottom?: number;
  readonly maxHeight: number;
}

const EASE = [0.22, 1, 0.36, 1] as const;
const noSubscribe = () => () => {};
const PANEL_MAX = 380;
const MIN_WIDTH = 180;
const GAP = 6;
// Below the box is the expected place (owner, 2026-10-24): the panel shortens to the room there and
// goes above only when not even about four options fit.
const MIN_ROOM_BELOW = 200;
// A spring that overshoots a little, so the list pops out of the box and settles (owner, 2026-10-24).
const POP = { type: "spring", stiffness: 520, damping: 19, mass: 0.7 } as const;

// A select whose list pops out of its box (owner, 2026-10-23, 2026-10-24): the panel springs open
// from the box's edge with a slight overshoot, the options follow one after another, and the chosen
// one carries a check. It keeps a native select's manners: arrows, Home/End, Enter/Space, Escape, Tab
// and typing a letter, and listbox semantics.
export function MorphSelect({ value, options, onChange, placeholder = "Choose", disabled, ariaLabel, ariaDescribedBy, className, tone = "light", singleLine = true, required = false }: MorphSelectProps) {
  const id = useId();
  const trigger = useRef<HTMLButtonElement>(null);
  const list = useRef<HTMLUListElement>(null);
  const [placement, setPlacement] = useState<Placement | null>(null);
  // Where the panel goes: <body>, or the <dialog> the box sits in (a piece's record). A modal dialog is
  // drawn above everything else in the page, so a panel left in <body> opened unseen behind it.
  const [host, setHost] = useState<HTMLElement | null>(null);
  const [active, setActive] = useState(-1);
  const open = placement !== null;
  // The panel goes into <body>, which exists only in the browser.
  const inBrowser = useSyncExternalStore(noSubscribe, () => true, () => false);
  const selected = options.find((option) => option.value === value);
  const enabledIndexes = options.flatMap((option, index) => (option.disabled ? [] : [index]));

  function show() {
    const box = trigger.current?.getBoundingClientRect();
    if (!box || disabled) return;
    setHost(trigger.current?.closest("dialog") ?? document.body);
    const below = window.innerHeight - box.bottom - GAP;
    const above = box.top - GAP;
    const growUp = below < Math.min(MIN_ROOM_BELOW, options.length * 40 + 16) && above > below;
    setPlacement({
      left: Math.max(8, Math.min(box.left, window.innerWidth - Math.min(window.innerWidth - 16, Math.max(box.width, singleLine ? 320 : MIN_WIDTH)) - 8)),
      width: Math.min(window.innerWidth - 16, Math.max(box.width, singleLine ? 320 : MIN_WIDTH)),
      ...(growUp ? { bottom: window.innerHeight - box.top + GAP } : { top: box.bottom + GAP }),
      maxHeight: Math.min(PANEL_MAX, (growUp ? above : below) - 8),
    });
    const current = options.findIndex((option) => option.value === value && !option.disabled);
    setActive(current >= 0 ? current : (enabledIndexes[0] ?? -1));
  }

  function hide(refocus: boolean) {
    setPlacement(null);
    if (refocus) trigger.current?.focus();
  }

  function choose(index: number) {
    const option = options[index];
    if (!option || option.disabled) return;
    if (option.value !== value) onChange(option.value);
    hide(true);
  }

  // Focus moves into the list while it is open, so the keys below reach it.
  useLayoutEffect(() => {
    if (open) list.current?.focus({ preventScroll: true });
  }, [open]);

  // The active option stays in view by scrolling the list only (scrollIntoView would also scroll the
  // panel, which clips while it grows).
  useEffect(() => {
    const box = list.current;
    const item = box?.querySelector<HTMLElement>(`[data-index="${active}"]`);
    if (!open || !box || !item) return;
    if (item.offsetTop < box.scrollTop) box.scrollTop = item.offsetTop;
    else if (item.offsetTop + item.offsetHeight > box.scrollTop + box.clientHeight) {
      box.scrollTop = item.offsetTop + item.offsetHeight - box.clientHeight;
    }
  }, [open, active]);

  // A press outside, scrolling the page or resizing closes it (the panel is placed for the box where
  // it was when it opened).
  useEffect(() => {
    if (!open) return;
    function onPointer(event: PointerEvent) {
      const target = event.target as Node;
      if (!list.current?.parentElement?.contains(target) && !trigger.current?.contains(target)) hide(false);
    }
    function onScroll(event: Event) {
      // Only what the box itself moves with: a text field beside it also scrolls, as its own words do.
      if ((event.target as Node).contains(trigger.current)) hide(false);
    }
    const onResize = () => hide(false);
    document.addEventListener("pointerdown", onPointer);
    window.addEventListener("scroll", onScroll, true);
    window.addEventListener("resize", onResize);
    return () => {
      document.removeEventListener("pointerdown", onPointer);
      window.removeEventListener("scroll", onScroll, true);
      window.removeEventListener("resize", onResize);
    };
  }, [open]);

  function step(from: number, direction: 1 | -1) {
    const position = enabledIndexes.indexOf(from);
    if (position < 0) return enabledIndexes[direction === 1 ? 0 : enabledIndexes.length - 1] ?? -1;
    return enabledIndexes[Math.min(Math.max(position + direction, 0), enabledIndexes.length - 1)];
  }

  function onListKey(event: KeyboardEvent<HTMLUListElement>) {
    const keys: Record<string, () => void> = {
      ArrowDown: () => setActive((index) => step(index, 1)),
      ArrowUp: () => setActive((index) => step(index, -1)),
      Home: () => setActive(enabledIndexes[0] ?? -1),
      End: () => setActive(enabledIndexes[enabledIndexes.length - 1] ?? -1),
      Enter: () => choose(active),
      " ": () => choose(active),
      Escape: () => hide(true),
    };
    if (event.key === "Tab") {
      hide(true);
      return;
    }
    const action = keys[event.key];
    if (action) {
      event.preventDefault();
      action();
      return;
    }
    // A letter goes to the next option that starts with it.
    if (event.key.length === 1 && /\S/.test(event.key)) {
      const letter = event.key.toLowerCase();
      const order = [...enabledIndexes.filter((index) => index > active), ...enabledIndexes.filter((index) => index <= active)];
      const match = order.find((index) => options[index].label.toLowerCase().startsWith(letter));
      if (match !== undefined) setActive(match);
    }
  }

  const listId = `${id}-list`;
  return (
    <>
      <button
        ref={trigger}
        type="button"
        className={`${styles.trigger} ${className ?? ""}`}
        data-placeholder={selected ? undefined : true}
        data-required={required ? (value ? "filled" : "empty") : undefined}
        aria-haspopup="listbox"
        aria-expanded={open}
        aria-controls={open ? listId : undefined}
        aria-label={ariaLabel}
        aria-describedby={ariaDescribedBy}
        disabled={disabled}
        onClick={() => (open ? hide(false) : show())}
        onKeyDown={(event) => {
          if (["ArrowDown", "ArrowUp"].includes(event.key)) {
            event.preventDefault();
            show();
          }
        }}
      >
        <span className={styles.value}>
          {selected?.swatch ? <Swatch color={selected.swatch} /> : null}
          <span className={styles.valueText}>{selected?.label ?? placeholder}</span>
        </span>
        <Chevron />
      </button>
      {!inBrowser || !host ? null : createPortal(
        <AnimatePresence>
          {placement ? (
            <motion.div
              key="panel"
              className={styles.panel}
              data-tone={tone}
              data-single-line={singleLine || undefined}
              data-up={placement.bottom !== undefined || undefined}
              style={{
                left: placement.left,
                width: placement.width,
                top: placement.top,
                bottom: placement.bottom,
                maxHeight: placement.maxHeight,
                transformOrigin: placement.bottom !== undefined ? "50% 100%" : "50% 0%",
              }}
              initial={{ opacity: 0, scaleX: 0.94, scaleY: 0.7, y: placement.bottom !== undefined ? 8 : -8 }}
              animate={{ opacity: 1, scaleX: 1, scaleY: 1, y: 0, transition: { ...POP, opacity: { duration: 0.12 } } }}
              exit={{ opacity: 0, scaleX: 0.97, scaleY: 0.92, y: placement.bottom !== undefined ? 4 : -4, transition: { duration: 0.14, ease: EASE } }}
            >
              <ul
                ref={list}
                id={listId}
                role="listbox"
                tabIndex={-1}
                aria-label={ariaLabel}
                aria-activedescendant={active >= 0 ? `${id}-option-${active}` : undefined}
                className={styles.list}
                onKeyDown={onListKey}
              >
                {options.map((option, index) => (
                  <motion.li
                    key={option.value}
                    id={`${id}-option-${index}`}
                    data-index={index}
                    role="option"
                    aria-selected={option.value === value}
                    aria-disabled={option.disabled || undefined}
                    data-active={index === active || undefined}
                    className={styles.option}
                    initial={{ opacity: 0, y: placement.bottom !== undefined ? 6 : -6 }}
                    animate={{ opacity: 1, y: 0 }}
                    transition={{ ...POP, delay: 0.03 + Math.min(index, 8) * 0.025 }}
                    onPointerMove={() => !option.disabled && setActive(index)}
                    onClick={() => choose(index)}
                  >
                    <span className={styles.optionLabel} title={singleLine ? option.label : undefined}>
                      {option.swatch ? <Swatch color={option.swatch} /> : null}
                      <span className={styles.optionText}>{option.label}</span>
                    </span>
                    {option.value === value ? <Check /> : null}
                  </motion.li>
                ))}
              </ul>
            </motion.div>
          ) : null}
        </AnimatePresence>,
        host,
      )}
    </>
  );
}

function Swatch({ color }: { readonly color: string }) {
  // A conic gradient stands for "several colours"; anything else is a plain fill.
  return <span className={styles.swatch} style={{ background: color }} aria-hidden="true" data-swatch />;
}

function Chevron() {
  return (
    <svg className={styles.chevron} viewBox="0 0 12 12" width="12" height="12" aria-hidden="true">
      <path d="M2.5 4.5 6 8l3.5-3.5" fill="none" stroke="currentColor" strokeWidth="1.4" strokeLinecap="round" strokeLinejoin="round" />
    </svg>
  );
}

function Check() {
  return (
    <svg viewBox="0 0 16 16" width="13" height="13" aria-hidden="true">
      <path d="M3 8.5l3.2 3L13 4.5" fill="none" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round" strokeLinejoin="round" />
    </svg>
  );
}
