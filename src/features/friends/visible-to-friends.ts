import type { Garment } from "@/features/garments/types";
import type { Outfit } from "@/features/outfits/types";

// What friends may see of a wardrobe (ADR 0030): every piece not kept back, and only the looks
// made entirely of such pieces (a look's try-on picture would show a hidden piece).
export function visibleToFriends(garments: readonly Garment[], looks: readonly Outfit[]) {
  const shown = garments.filter((garment) => !garment.hiddenFromFriends);
  const shownIds = new Set(shown.map((garment) => garment.id));
  return {
    garments: shown,
    looks: looks.filter((look) => look.garmentIds.length > 0 && look.garmentIds.every((id) => shownIds.has(id))),
  };
}
