"use client";

import { createContext, useCallback, useContext, useMemo, useState, type ReactNode } from "react";
import { setPieceSaved } from "@/features/wishlist/actions/wishlist";

interface SavedPieces {
  readonly isSaved: (garmentId: string) => boolean;
  readonly toggle: (garmentId: string) => Promise<string | null>;
}

const SavedPiecesContext = createContext<SavedPieces | null>(null);

// Around a friend's closet (ADR 0045): which of their pieces the member saved, changed in place.
export function SavedPiecesProvider({ initial, children }: { readonly initial: readonly string[]; readonly children: ReactNode }) {
  const [saved, setSaved] = useState(() => new Set(initial));
  const isSaved = useCallback((garmentId: string) => saved.has(garmentId), [saved]);
  const toggle = useCallback(async (garmentId: string) => {
    const next = !saved.has(garmentId);
    const flip = (on: boolean) => setSaved((current) => {
      const updated = new Set(current);
      if (on) updated.add(garmentId);
      else updated.delete(garmentId);
      return updated;
    });
    flip(next);
    const result = await setPieceSaved({ garmentId, saved: next });
    if (result.ok) return null;
    flip(!next);
    return result.message;
  }, [saved]);
  const value = useMemo(() => ({ isSaved, toggle }), [isSaved, toggle]);
  return <SavedPiecesContext.Provider value={value}>{children}</SavedPiecesContext.Provider>;
}

// Null outside a friend's closet: there is nothing to save there.
export function useSavedPieces(): SavedPieces | null {
  return useContext(SavedPiecesContext);
}
