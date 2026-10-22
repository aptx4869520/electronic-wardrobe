// Small line icons that follow an action's label (calendar day panel, Model look actions). They
// take the text colour and stay a little lighter than the label, so the word leads.
const PROPS = {
  width: 11,
  height: 11,
  viewBox: "0 0 16 16",
  fill: "none",
  stroke: "currentColor",
  strokeWidth: 1.6,
  strokeLinecap: "round",
  strokeLinejoin: "round",
  "aria-hidden": true,
  style: { flex: "none", opacity: 0.7 },
} as const;

// Goes to another page.
export function OpenIcon() {
  return <svg {...PROPS}><path d="M5 11l6-6M6 5h5v5" /></svg>;
}

// Swaps one thing for another.
export function SwapIcon() {
  return <svg {...PROPS}><path d="M3 5.5h9.5M10 3l2.5 2.5L10 8M13 10.5H3.5M6 8l-2.5 2.5L6 13" /></svg>;
}

export function CalendarIcon() {
  return <svg {...PROPS}><rect x="2.5" y="3.5" width="11" height="10" rx="2" /><path d="M2.5 7h11M5.5 2v3M10.5 2v3" /></svg>;
}

export function LinkIcon() {
  return <svg {...PROPS}><path d="M6.5 9.5l3-3M7 4.5l1-1a2.8 2.8 0 0 1 4 4l-1 1M9 11.5l-1 1a2.8 2.8 0 0 1-4-4l1-1" /></svg>;
}
