// The profile's sections (ADR 0031). Kept outside the client menu component: a value exported from
// a "use client" module reaches server code only as a client reference, not as this array.
export type ProfileSection = "overview" | "settings" | "guide" | "members";

// Friends and suggested looks moved to /friends (ADR 0046).
export const PROFILE_SECTIONS: readonly { readonly id: ProfileSection; readonly label: string }[] = [
  { id: "overview", label: "Overview" },
  { id: "settings", label: "Settings" },
  { id: "guide", label: "Guide" },
];

// Shown only to administrators (ADR 0097), after the others.
export const MEMBERS_SECTION = { id: "members", label: "Members" } as const satisfies { readonly id: ProfileSection; readonly label: string };
