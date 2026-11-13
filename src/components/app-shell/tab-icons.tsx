// Line icons for the phone's bottom tab bar (ADR 0071): one per main page, drawn on a 24 grid in the
// text colour so the current page reads by colour alone.
const PROPS = {
  width: 22,
  height: 22,
  viewBox: "0 0 24 24",
  fill: "none",
  stroke: "currentColor",
  strokeWidth: 1.5,
  strokeLinecap: "round",
  strokeLinejoin: "round",
  "aria-hidden": true,
} as const;

// Closet: a hanger.
export function ClosetTabIcon() {
  return <svg {...PROPS}><path d="M12 7.5a2 2 0 1 1 2-2M12 7.5v1.6L3.6 15.4a1.2 1.2 0 0 0 .7 2.1h15.4a1.2 1.2 0 0 0 .7-2.1L12 9.1" /></svg>;
}

// Compose: pieces laid together into a look.
export function ComposeTabIcon() {
  return <svg {...PROPS}><rect x="4" y="4" width="9" height="11" rx="2" /><rect x="11" y="9" width="9" height="11" rx="2" /></svg>;
}

// Model: a standing figure.
export function ModelTabIcon() {
  return <svg {...PROPS}><circle cx="12" cy="4.8" r="2" /><path d="M8.5 21l1.2-8.2L8 9.2h8l-1.7 3.6 1.2 8.2M10 16h4" /></svg>;
}

// Photos: a portrait in a frame.
export function PhotosTabIcon() {
  return <svg {...PROPS}><rect x="5" y="3" width="14" height="18" rx="2.5" /><circle cx="12" cy="9.5" r="2.2" /><path d="M8.2 17.5c.8-2 2.2-3 3.8-3s3 1 3.8 3" /></svg>;
}

// Calendar: a month page.
export function CalendarTabIcon() {
  return <svg {...PROPS}><rect x="4" y="5" width="16" height="15" rx="2.5" /><path d="M4 10h16M8.5 3v4M15.5 3v4" /></svg>;
}
