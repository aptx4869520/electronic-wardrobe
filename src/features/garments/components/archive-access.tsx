"use client";

import { createContext, useContext, type ReactNode } from "react";

// Whether the member may use the archive (Plus and Pro, owner 2026-11-26), told once by the closet page
// so the piece record can offer "Archive" without the flag passing through every component between.
const ArchiveAccessContext = createContext(false);

export function ArchiveAccess({ allowed, children }: { readonly allowed: boolean; readonly children: ReactNode }) {
  return <ArchiveAccessContext.Provider value={allowed}>{children}</ArchiveAccessContext.Provider>;
}

export const useArchiveAllowed = () => useContext(ArchiveAccessContext);
