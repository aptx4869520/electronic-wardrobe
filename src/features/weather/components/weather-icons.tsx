"use client";

import { useId } from "react";
import type { SkyKind } from "@/features/weather/forecast";
import type { Daypart } from "@/features/weather/hourly-forecast";

// Weather pictures with some depth (owner, 2026-11-23): soft gradients lit from the top left, a glow
// on the sun and a shadow under the clouds. Gradient ids are made per use, so several can share a page.

function Sun({ id, cx, cy, r }: { readonly id: string; readonly cx: number; readonly cy: number; readonly r: number }) {
  return (
    <>
      <defs>
        <radialGradient id={`${id}-sun`} cx="35%" cy="30%" r="75%">
          <stop offset="0" stopColor="#fff6c4" />
          <stop offset="0.45" stopColor="#ffc93c" />
          <stop offset="1" stopColor="#f08a12" />
        </radialGradient>
        <radialGradient id={`${id}-glow`} cx="50%" cy="50%" r="50%">
          <stop offset="0.55" stopColor="#ffc93c" stopOpacity="0.45" />
          <stop offset="1" stopColor="#ffc93c" stopOpacity="0" />
        </radialGradient>
      </defs>
      <circle cx={cx} cy={cy} r={r * 1.75} fill={`url(#${id}-glow)`} />
      <circle cx={cx} cy={cy} r={r} fill={`url(#${id}-sun)`} />
    </>
  );
}

function Cloud({ id, dx = 0, dy = 0, scale = 1, dark = false }: { readonly id: string; readonly dx?: number; readonly dy?: number; readonly scale?: number; readonly dark?: boolean }) {
  return (
    <g transform={`translate(${dx} ${dy}) scale(${scale})`}>
      <defs>
        <linearGradient id={`${id}-cloud`} x1="0" y1="0" x2="0" y2="1">
          <stop offset="0" stopColor={dark ? "#c9ced8" : "#ffffff"} />
          <stop offset="1" stopColor={dark ? "#8a93a3" : "#d4dae4"} />
        </linearGradient>
      </defs>
      <ellipse cx="17" cy="27.5" rx="11" ry="1.6" fill="#000" opacity="0.12" />
      <path d="M9.5 26a6 6 0 0 1-.6-11.97A8 8 0 0 1 24.3 12a5.5 5.5 0 0 1 1.2 10.9V26z" fill={`url(#${id}-cloud)`} />
      <path d="M9.5 26a6 6 0 0 1-.6-11.97A8 8 0 0 1 24.3 12a5.5 5.5 0 0 1 1.2 10.9V26z" fill="none"
        stroke={dark ? "#6f7888" : "#b7c0cd"} strokeOpacity="0.55" strokeWidth="0.6" />
    </g>
  );
}

function Drops({ id }: { readonly id: string }) {
  return (
    <>
      <defs>
        <linearGradient id={`${id}-drop`} x1="0" y1="0" x2="0" y2="1">
          <stop offset="0" stopColor="#8fd0ff" />
          <stop offset="1" stopColor="#1f7fd6" />
        </linearGradient>
      </defs>
      {[[11, 28], [17, 30], [23, 28]].map(([x, y]) => (
        <path key={x} d={`M${x} ${y}c-1.2 1.8-1.8 2.8-1.8 3.6a1.8 1.8 0 0 0 3.6 0c0-.8-.6-1.8-1.8-3.6z`} fill={`url(#${id}-drop)`} />
      ))}
    </>
  );
}

function Bolt({ id }: { readonly id: string }) {
  return (
    <>
      <defs>
        <linearGradient id={`${id}-bolt`} x1="0" y1="0" x2="0" y2="1">
          <stop offset="0" stopColor="#ffe680" />
          <stop offset="1" stopColor="#f5a300" />
        </linearGradient>
      </defs>
      <path d="M18.5 24l-4 6.5h3.2l-1.6 5.5 5.6-7.6h-3.3l2.3-4.4z" fill={`url(#${id}-bolt)`} stroke="#d18500" strokeWidth="0.5" strokeLinejoin="round" />
    </>
  );
}

// The sky, in a 36 × 36 box drawn at `size`.
export function SkyIcon({ kind, size = 26 }: { readonly kind: SkyKind; readonly size?: number }) {
  const id = useId().replace(/:/g, "");
  return (
    <svg viewBox="0 0 36 36" width={size} height={size} aria-hidden="true">
      {kind === "sun" ? <Sun id={id} cx={18} cy={18} r={8.5} /> : null}
      {kind === "partly" ? (<><Sun id={id} cx={23} cy={12} r={6.5} /><Cloud id={id} dx={1} dy={5} scale={0.95} /></>) : null}
      {kind === "cloud" ? (<><Cloud id={`${id}b`} dx={8} dy={-4} scale={0.7} dark /><Cloud id={id} dx={0} dy={3} /></>) : null}
      {kind === "rain" ? (<><Cloud id={id} dx={0} dy={-3} dark /><Drops id={id} /></>) : null}
      {kind === "storm" ? (<><Cloud id={id} dx={0} dy={-4} dark /><Bolt id={id} /></>) : null}
    </svg>
  );
}

// Small pictures for the parts: the range, the rain and what to wear.
export function ThermometerIcon() {
  const id = useId().replace(/:/g, "");
  return (
    <svg viewBox="0 0 16 16" width="14" height="14" aria-hidden="true">
      <defs>
        <linearGradient id={`${id}-t`} x1="0" y1="0" x2="1" y2="1">
          <stop offset="0" stopColor="#ff9a7a" />
          <stop offset="1" stopColor="#d9412b" />
        </linearGradient>
      </defs>
      <rect x="6.2" y="1.5" width="3.6" height="9" rx="1.8" fill="#f1f1f1" stroke="#c9c4ba" strokeWidth="0.7" />
      <rect x="7.3" y="5" width="1.4" height="6" rx="0.7" fill={`url(#${id}-t)`} />
      <circle cx="8" cy="12" r="2.6" fill={`url(#${id}-t)`} />
      <circle cx="7.2" cy="11.3" r="0.7" fill="#fff" opacity="0.7" />
    </svg>
  );
}

// The chance of rain: a small cloud with falling lines, so it does not read as humidity (owner,
// 2026-11-23; a lone drop did).
export function DropIcon() {
  const id = useId().replace(/:/g, "");
  return (
    <svg viewBox="0 0 16 16" width="15" height="15" aria-hidden="true">
      <defs>
        <linearGradient id={`${id}-c`} x1="0" y1="0" x2="0" y2="1">
          <stop offset="0" stopColor="#ffffff" />
          <stop offset="1" stopColor="#c3cad6" />
        </linearGradient>
      </defs>
      <path d="M4.6 9.6a2.6 2.6 0 0 1-.3-5.2A3.5 3.5 0 0 1 11 3.6a2.4 2.4 0 0 1 .5 4.8v1.2z" fill={`url(#${id}-c)`} stroke="#8f99aa" strokeWidth="0.7" strokeLinejoin="round" />
      <path d="M5.4 11.2l-.9 2.4M8.2 11.2l-.9 2.4M11 11.2l-.9 2.4" stroke="#2b86dc" strokeWidth="1.2" strokeLinecap="round" />
    </svg>
  );
}

export function HangerIcon() {
  return (
    <svg viewBox="0 0 16 16" width="14" height="14" fill="none" stroke="currentColor" strokeWidth="1.3" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
      <path d="M6.6 4.6a1.5 1.5 0 1 1 2.2 1.3c-.5.3-.8.6-.8 1.2v.5" />
      <path d="M8 7.6l5.6 3.6a.8.8 0 0 1-.4 1.4H2.8a.8.8 0 0 1-.4-1.4z" />
    </svg>
  );
}

// The part of the day beside its clothing advice (owner, 2026-12-11): a sunrise, the sun, the moon.
export function DaypartIcon({ part }: { readonly part: Daypart }) {
  const id = useId().replace(/:/g, "");
  if (part === "midday") return <svg viewBox="0 0 24 24" width="24" height="24" aria-hidden="true"><Sun id={id} cx={12} cy={12} r={6} /></svg>;
  return (
    <svg viewBox="0 0 24 24" width="24" height="24" aria-hidden="true">
      <defs>
        <linearGradient id={`${id}-p`} x1="0" y1="0" x2={part === "evening" ? "1" : "0"} y2="1">
          <stop offset="0" stopColor={part === "evening" ? "#d5dcf5" : "#ffd06a"} />
          <stop offset="1" stopColor={part === "evening" ? "#6f7fb5" : "#ee8350"} />
        </linearGradient>
      </defs>
      {part === "evening" ? (
        <><path d="M20.5 15.5A8.5 8.5 0 1 1 11 3.8a7 7 0 0 0 9.5 11.7z" fill={`url(#${id}-p)`} /><circle cx="18.5" cy="5.5" r="1" fill="#aab6de" /></>
      ) : (
        <><path d="M5.5 17a6.5 6.5 0 0 1 13 0z" fill={`url(#${id}-p)`} /><path d="M2.5 17h19M6 20.5h12M12 4v3M4.5 8l2 2M19.5 8l-2 2" fill="none" stroke="#e58b4c" strokeWidth="1.5" strokeLinecap="round" /></>
      )}
    </svg>
  );
}
