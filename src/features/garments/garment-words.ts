import type { Collection } from "@/features/garments/collection";
import type { Messages } from "@/i18n/messages/en";

// A garment's category, kind, season and style as the page's language names them (owner, 2026-11-23:
// the Chinese site is Chinese throughout). What is stored stays the English key; the English names in
// constants.ts remain for parsing typed input and for the AI's prompts.
export function garmentWords(words: Messages["garment"]) {
  return {
    category: (category: string) => (words.categories as Record<string, string>)[category] ?? category,
    // Sleeveless is stored once but named for what it is: a vest among outerwear, a tank top among tops.
    kind: (category: string, kind: string) => kind === "sleeveless" && category === "outerwear" ? words.vest
      : kind === "sleeveless" && category === "tops" ? words.tankTop
      : words.kinds[kind] ?? kind,
    // Outerwear with no kind is a coat (owner, 2026-11-19); null elsewhere.
    noKind: (category: string) => (category === "outerwear" ? words.coat : null),
    season: (season: string) => (words.seasons as Record<string, string>)[season] ?? season,
    // "2026 春夏", "Spring/Summer 2026" (ADR 0113).
    collection: ({ year, kind }: Collection) => words.collection(year, words.collectionKinds[kind]),
    // A known style's name, or the member's own word as written.
    style: (style: string) => words.styles[style] ?? style,
  };
}

export type GarmentWords = ReturnType<typeof garmentWords>;
