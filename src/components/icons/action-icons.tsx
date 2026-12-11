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

// A body's measurements (the mannequin's sliders).
export function BodyIcon() {
  return (
    <svg {...PROPS}>
      <circle cx="8" cy="3" r="1.6" />
      <path d="M5 14l1-5.5L4 6.5h8l-2 2L11 14M6.5 10.5h3" />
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

// Saved to the Wishlist; filled once saved.
export function HeartIcon({ filled = false }: { readonly filled?: boolean }) {
  return (
    <svg {...PROPS} width={13} height={13} style={{ flex: "none", opacity: filled ? 1 : 0.7 }}>
      <path
        d="M8 13.5S2.5 10.3 2.5 6.3A2.9 2.9 0 0 1 8 5a2.9 2.9 0 0 1 5.5 1.3c0 4-5.5 7.2-5.5 7.2z"
        fill={filled ? "currentColor" : "none"}
      />
    </svg>
  );
}

// Keeps something (a look saved).
export function BookmarkIcon() {
  return <svg {...PROPS} width={14} height={14}><path d="M4.5 2.5h7a.5.5 0 0 1 .5.5v10.5l-4-2.8-4 2.8V3a.5.5 0 0 1 .5-.5z" /></svg>;
}

// Sends something to someone.
export function SendIcon() {
  return <svg {...PROPS} width={14} height={14}><path d="M13.5 2.5L7 9M13.5 2.5l-4 11-2.5-4.5L2.5 6.5z" /></svg>;
}

// Starts over (clears what was chosen).
export function ResetIcon() {
  return <svg {...PROPS} width={14} height={14}><path d="M3 3.5v3.5h3.5M3.4 7A5 5 0 1 1 4.5 11.5" /></svg>;
}

// Deletes something for good.
// The archive (owner, 2026-11-26): a box with a lid.
export function ArchiveIcon() {
  return (
    <svg {...PROPS} width={14} height={14}>
      <path d="M2 3.5h12v2.5H2zM3 6v6.5a1 1 0 0 0 1 1h8a1 1 0 0 0 1-1V6M6.5 8.5h3" />
    </svg>
  );
}

export function TrashIcon() {
  return (
    <svg {...PROPS} width={14} height={14}>
      <path d="M2.5 4.5h11M6 4.5V3a1 1 0 0 1 1-1h2a1 1 0 0 1 1 1v1.5M4 4.5l.7 8.6a1 1 0 0 0 1 .9h4.6a1 1 0 0 0 1-.9l.7-8.6M6.7 7v4.5M9.3 7v4.5" />
    </svg>
  );
}

// Done (a link copied).
export function CheckIcon() {
  return <svg {...PROPS} width={14} height={14}><path d="M3 8.5l3.2 3L13 4.5" /></svg>;
}

export function CalendarIcon() {
  return <svg {...PROPS}><rect x="2.5" y="3.5" width="11" height="10" rx="2" /><path d="M2.5 7h11M5.5 2v3M10.5 2v3" /></svg>;
}

export function LinkIcon() {
  return <svg {...PROPS}><path d="M6.5 9.5l3-3M7 4.5l1-1a2.8 2.8 0 0 1 4 4l-1 1M9 11.5l-1 1a2.8 2.8 0 0 1-4-4l1-1" /></svg>;
}

// Changes something (the profile).
export function PencilIcon() {
  return <svg {...PROPS} width={14} height={14}><path d="M10.5 2.8l2.7 2.7-7.6 7.6-3.3.6.6-3.3zM9 4.3l2.7 2.7" /></svg>;
}

// Goes back to the page before.
export function BackIcon() {
  return <svg {...PROPS} width={14} height={14}><path d="M13 8H3M7 4L3 8l4 4" /></svg>;
}

// Leaves (signing out): a door with an arrow going out of it.
export function LeaveIcon() {
  return <svg {...PROPS} width={14} height={14}><path d="M9.5 3H4a1 1 0 0 0-1 1v8a1 1 0 0 0 1 1h5.5M7 8h6.5M11 5.5L13.5 8 11 10.5" /></svg>;
}

// A key lying flat, ring on the left and the blade to the right with its teeth hanging down ("o-"):
// change the password (Settings → Account; owner, 2026-11-22, turned 2026-11-23).
export function KeyIcon() {
  return (
    <svg {...PROPS} width={14} height={14}>
      <circle cx="4.5" cy="8" r="3" />
      <path d="M7.5 8h7M11.5 8v2.5M13.8 8v2" />
    </svg>
  );
}

// Shows a QR code (an invite to scan).
export function QrIcon() {
  return (
    <svg {...PROPS} width={14} height={14}>
      <rect x="2.5" y="2.5" width="4" height="4" rx="0.8" />
      <rect x="9.5" y="2.5" width="4" height="4" rx="0.8" />
      <rect x="2.5" y="9.5" width="4" height="4" rx="0.8" />
      <path d="M9.5 9.5h1.5v1.5M13.5 9.5v1.5M9.5 13.5h1.5M12.5 12.5h1v1" />
    </svg>
  );
}


// Copies something (a friend code): one sheet over another.
export function CopyIcon() {
  return <svg {...PROPS} width={14} height={14}><rect x="5.5" y="5.5" width="8" height="8" rx="1.5" /><path d="M10.5 3.5v-.5a1 1 0 0 0-1-1H3.5a1 1 0 0 0-1 1v6a1 1 0 0 0 1 1h.5" /></svg>;
}

// Cuts a picture out of its background.
export function ScissorsIcon() {
  return <svg {...PROPS} width={14} height={14}><circle cx="4" cy="4.2" r="1.8" /><circle cx="4" cy="11.8" r="1.8" /><path d="M5.5 5.3L13.5 12M5.5 10.7L13.5 4" /></svg>;
}

// Friends: two people.
export function FriendsIcon() {
  return <svg {...PROPS} width={16} height={16}><circle cx="6" cy="5.5" r="2.4" /><path d="M1.8 13.2a4.2 4.2 0 0 1 8.4 0M10.6 3.3a2.4 2.4 0 0 1 0 4.4M11.8 9.4a4.2 4.2 0 0 1 2.4 3.8" /></svg>;
}

// Adds a friend: a person with a plus beside them.
export function AddFriendIcon() {
  return <svg {...PROPS} width={14} height={14}><circle cx="6.5" cy="5.5" r="2.5" /><path d="M2 13.5a4.5 4.5 0 0 1 9 0M13 5v4M11 7h4" /></svg>;
}

// Goes on to the next page (Back's other half).
export function ForwardIcon() {
  return <svg {...PROPS} width={14} height={14}><path d="M3 8h10M9 4l4 4-4 4" /></svg>;
}

// Closes what is open (a piece's record).
export function CloseIcon() {
  return <svg {...PROPS} width={14} height={14}><path d="M4 4l8 8M12 4l-8 8" /></svg>;
}

// Opens the rarer controls of a row (a friend's sharing, Remove, Block).
export function MoreIcon() {
  return (
    <svg {...PROPS} width={14} height={14}>
      <circle cx="3.5" cy="8" r="0.6" fill="currentColor" />
      <circle cx="8" cy="8" r="0.6" fill="currentColor" />
      <circle cx="12.5" cy="8" r="0.6" fill="currentColor" />
    </svg>
  );
}

// Collapses an expanded panel.
export function CollapseIcon() {
  return <svg {...PROPS} width={14} height={14}><path d="M8 13V3M4 7l4-4 4 4" /></svg>;
}

export function PhotoUploadIcon() {
  return <svg {...PROPS} width={16} height={16}><path d="M8 11V2M4.5 5.5 8 2l3.5 3.5M2.5 10v3.5h11V10" /></svg>;
}
export function PhotoPasteIcon() {
  return <svg {...PROPS} width={16} height={16}><rect x="4" y="2" width="8" height="3" rx="1" /><path d="M4 3.5H2.5v11h11v-11H12" /></svg>;
}
export function PhotoGalleryIcon() {
  return <svg {...PROPS} width={16} height={16}><rect x="4.5" y="2.5" width="9" height="9" rx="1" /><path d="M2.5 5v8.5H11M5 10l3-3 2 2 1-1 2.5 2" /></svg>;
}
export function DownloadIcon() {
  return <svg {...PROPS} width={16} height={16}><path d="M8 2v9M4.5 7.5 8 11l3.5-3.5M2.5 11v2.5h11V11" /></svg>;
}

// Adds something (a wish): a plain plus.
export function PlusIcon() {
  return <svg {...PROPS} width={14} height={14}><path d="M8 3v10M3 8h10" /></svg>;
}

// No limit (points): two equal loops, drawn rather than typed, as fonts draw ∞ with uneven ones. The box
// ends at the line itself, so it can be lined up with text.
export function InfinityIcon({ width }: { readonly width: number }) {
  return (
    <svg viewBox="3.5 2.5 41 19" width={width} height={(width * 19) / 41} aria-hidden="true" fill="none" stroke="currentColor" strokeWidth="3" strokeLinecap="round">
      <path d="M24 12c-4.2-5.4-7.6-8-11-8a8 8 0 0 0 0 16c3.4 0 6.8-2.6 11-8zm0 0c4.2 5.4 7.6 8 11 8a8 8 0 0 0 0-16c-3.4 0-6.8 2.6-11 8z" />
    </svg>
  );
}

// How to photograph a piece.
export function CameraIcon() {
  return <svg {...PROPS} width={15} height={15} strokeWidth={1.4}><path d="M2 5.2h2.700l1.100-1.700h4.400l1.100 1.700H14v7.600H2z" /><circle cx="8" cy="8.900" r="2.200" /></svg>;
}

// Opens what is folded below; its owner turns it.
export function ChevronIcon() {
  return <svg {...PROPS}><path d="M3.5 6L8 10.5L12.5 6" /></svg>;
}

// A wish's extras: a picture, a price tag, a few words.
export function PictureIcon() {
  return <svg {...PROPS} width={18} height={18} strokeWidth={1.2}><path d="M2.500 3h11v10h-11zM2.500 11l3.200-3.200 2.600 2.600 1.700-1.700 3.500 3.300M10.500 6v.010" /></svg>;
}

export function TagIcon() {
  return <svg {...PROPS} width={15} height={15} strokeWidth={1.4}><path d="M8.500 2.500h5v5l-6 6-5-5zM11 5v.010" /></svg>;
}

export function NoteIcon() {
  return <svg {...PROPS} width={15} height={15} strokeWidth={1.4}><path d="M3 4h10M3 8h10M3 12h6" /></svg>;
}
