"use client";

import { forwardRef, useEffect, useImperativeHandle, useRef, type InputHTMLAttributes } from "react";
import styles from "@/components/price-input/price-input.module.css";

// Steps for the arrows and the wheel: NT$100, or NT$1,000 with Shift held.
const STEP = 100;
const BIG_STEP = 1_000;

interface PriceInputProps extends Omit<InputHTMLAttributes<HTMLInputElement>, "value" | "onChange" | "type"> {
  // Whole dollars as typed ("" for none).
  readonly value: string;
  readonly onChange: (next: string) => void;
  readonly max: number;
  readonly tone?: "light" | "dark";
}

// A whole-dollar field (owner, 2026-10-24): digits only, two small arrows instead of the browser's
// spinner, and the wheel steps the price while the field has focus (so scrolling the page past it
// never changes a price by accident).
export const PriceInput = forwardRef<HTMLInputElement, PriceInputProps>(function PriceInput(
  { value, onChange, max, tone = "light", className, disabled, ...rest },
  ref,
) {
  const input = useRef<HTMLInputElement>(null);
  useImperativeHandle(ref, () => input.current as HTMLInputElement);
  // The latest value and limit, for the wheel listener, which is added once.
  const latest = useRef({ value, max, onChange, disabled });
  useEffect(() => {
    latest.current = { value, max, onChange, disabled };
  });

  const stepBy = (amount: number) => {
    const { value: current, max: limit, onChange: change, disabled: off } = latest.current;
    if (off) return;
    const next = Math.min(limit, Math.max(0, (Number(current) || 0) + amount));
    change(String(next));
  };

  // React's onWheel is passive and cannot stop the page scrolling, so the listener is added here.
  useEffect(() => {
    const field = input.current;
    if (!field) return;
    function onWheel(event: WheelEvent) {
      if (document.activeElement !== field || event.deltaY === 0) return;
      event.preventDefault();
      const size = event.shiftKey ? BIG_STEP : STEP;
      const { value: current, max: limit, onChange: change, disabled: off } = latest.current;
      if (off) return;
      change(String(Math.min(limit, Math.max(0, (Number(current) || 0) + (event.deltaY < 0 ? size : -size)))));
    }
    field.addEventListener("wheel", onWheel, { passive: false });
    return () => field.removeEventListener("wheel", onWheel);
  }, []);

  return (
    <span className={`${styles.price} ${className ?? ""}`} data-tone={tone} data-disabled={disabled || undefined}>
      <input
        {...rest}
        ref={input}
        type="text"
        inputMode="numeric"
        autoComplete="off"
        value={value}
        disabled={disabled}
        onChange={(event) => {
          const digits = event.target.value.replace(/\D/g, "").replace(/^0+(?=\d)/, "");
          onChange(digits && Number(digits) > max ? String(max) : digits);
        }}
        onKeyDown={(event) => {
          if (event.key === "ArrowUp" || event.key === "ArrowDown") {
            event.preventDefault();
            const size = event.shiftKey ? BIG_STEP : STEP;
            stepBy(event.key === "ArrowUp" ? size : -size);
          }
          rest.onKeyDown?.(event);
        }}
      />
      <span className={styles.steps}>
        {/* Pointer only: the field's own arrow keys do the same, so these stay out of the tab order. */}
        <button type="button" tabIndex={-1} aria-hidden="true" disabled={disabled} onMouseDown={(event) => event.preventDefault()} onClick={(event) => stepBy(event.shiftKey ? BIG_STEP : STEP)}>
          <svg viewBox="0 0 10 6" width="9" height="6"><path d="M1 5l4-4 4 4" fill="none" stroke="currentColor" strokeWidth="1.4" strokeLinecap="round" strokeLinejoin="round" /></svg>
        </button>
        <button type="button" tabIndex={-1} aria-hidden="true" disabled={disabled} onMouseDown={(event) => event.preventDefault()} onClick={(event) => stepBy(-(event.shiftKey ? BIG_STEP : STEP))}>
          <svg viewBox="0 0 10 6" width="9" height="6"><path d="M1 1l4 4 4-4" fill="none" stroke="currentColor" strokeWidth="1.4" strokeLinecap="round" strokeLinejoin="round" /></svg>
        </button>
      </span>
    </span>
  );
});
