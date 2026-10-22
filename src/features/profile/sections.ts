// The profile's sections (ADR 0031). Kept outside the client menu component: a value exported from
// a "use client" module reaches server code only as a client reference, not as this array.
export type ProfileSection = "overview" | "details" | "friends" | "suggestions" | "privacy" | "guide" | "account";

export const PROFILE_SECTIONS: readonly { readonly id: ProfileSection; readonly label: string }[] = [
  { id: "overview", label: "Overview" },
  { id: "details", label: "Profile" },
  { id: "friends", label: "Friends" },
  { id: "suggestions", label: "Suggestions" },
  { id: "privacy", label: "Privacy" },
  { id: "guide", label: "Guide" },
  { id: "account", label: "Account" },
];
