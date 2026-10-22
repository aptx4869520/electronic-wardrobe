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
  return <svg {...PROPS}><path d="M3.5 12.5L12 4M6 4h6v6" /></svg>;
}

// Swaps one thing for another.
export function SwapIcon() {
  return (
    <svg {...PROPS} width={14} viewBox="0 0 20 16">
      <path d="M2 5h16M15 2l3 3-3 3M18 11H2M5 8l-3 3 3 3" />
    </svg>
  );
}

// Puts clothes on (try-on).
export function HangerIcon() {
  // A little larger than the others: at 11 px the hook disappears and it reads as a triangle.
  return (
    <svg {...PROPS} width={17} height={14} viewBox="0 0 20 16">
      <path d="M8.4 4.2a1.6 1.6 0 1 1 2.4 1.4c-.5.3-.8.7-.8 1.2v.7M10 7.5l7.6 5a.8.8 0 0 1-.4 1.5H2.8a.8.8 0 0 1-.4-1.5z" />
    </svg>
  );
}

export function CalendarIcon() {
  return <svg {...PROPS}><rect x="2.5" y="3.5" width="11" height="10" rx="2" /><path d="M2.5 7h11M5.5 2v3M10.5 2v3" /></svg>;
}

export function LinkIcon() {
  return <svg {...PROPS}><path d="M6.5 9.5l3-3M7 4.5l1-1a2.8 2.8 0 0 1 4 4l-1 1M9 11.5l-1 1a2.8 2.8 0 0 1-4-4l1-1" /></svg>;
}
