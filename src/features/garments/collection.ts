// The collection a piece was shown in (ADR 0113), as designer labels write it: SS26, AW25, PF24, RE24.
// Not the season it is worn in (`season`), which the outfit picks use.

// In the order they reach the shops: Resort/Cruise, Spring/Summer, Pre-Fall, Autumn/Winter.
export const COLLECTION_KINDS = ["RE", "SS", "PF", "AW"] as const;
export type CollectionKind = (typeof COLLECTION_KINDS)[number];

// Kept with the whole year ("2026-SS"), so 1998 and 2098 stay apart.
export interface Collection {
  readonly year: number;
  readonly kind: CollectionKind;
}

export const MAX_STYLE_NUMBER_LENGTH = 60;

const WORDS: Record<CollectionKind, string> = {
  PF: "PF|PRE[ -]*FALL|早秋",
  RE: "RE|RESORT|CRUISE|早春度假|早春|度假",
  SS: "S ?/? ?S|SPRING[ /-]*SUMMER|SPRING|SUMMER|春夏",
  AW: "[AF] ?/? ?W|(?:AUTUMN|FALL)[ /-]*WINTER|AUTUMN|FALL|WINTER|秋冬",
};
// "2026", "26", "26/27" and "2026年"; a winter's second year is not kept.
const YEAR = "((?:19|20)\\d{2}|\\d{2})(?: *[/-] *(?:\\d{4}|\\d{2}))? *年?";
const GAP = "[ \\-]*";
const PATTERNS = COLLECTION_KINDS.map((kind) => ({
  kind,
  either: [new RegExp(`^(?:${WORDS[kind]})${GAP}${YEAR}$`), new RegExp(`^${YEAR}${GAP}(?:${WORDS[kind]})$`)],
}));

const OLDEST = 1960;

// What a member typed, in either order and any usual spelling (26ss, FW21, Pre-Fall 2022, 2025/26 秋冬),
// or null when it names no collection.
export function parseCollection(text: string, thisYear = new Date().getFullYear()): Collection | null {
  const tidy = text.normalize("NFKC").toUpperCase().replace(/['’‘.]/g, "").replace(/\s+/g, " ").trim();
  for (const { kind, either } of PATTERNS) {
    for (const pattern of either) {
      const found = pattern.exec(tidy);
      if (!found) continue;
      const written = Number(found[1]);
      const year = found[1].length === 4 ? written : written + (written >= OLDEST % 100 ? 1900 : 2000);
      return year >= OLDEST && year <= thisYear + 2 ? { year, kind } : null;
    }
  }
  return null;
}

export const keptCollection = ({ year, kind }: Collection): string => `${year}-${kind}`;

export function readCollection(kept: string | null | undefined): Collection | null {
  const found = /^(\d{4})-(RE|SS|PF|AW)$/.exec(kept ?? "");
  return found ? { year: Number(found[1]), kind: found[2] as CollectionKind } : null;
}

// Season first, as most of the trade writes it (owner, 2026-12-11).
export const collectionCode = ({ year, kind }: Collection): string => `${kind}${String(year % 100).padStart(2, "0")}`;

// Both orders, so a search for 26SS finds SS26.
export function collectionSearchText(kept: string | null | undefined): string {
  const collection = readCollection(kept);
  if (!collection) return "";
  const code = collectionCode(collection);
  return `${code} ${code.slice(2)}${code.slice(0, 2)} ${collection.year}`;
}

export interface CollectionCount extends Collection {
  readonly kept: string;
  readonly count: number;
  // Whole years between this one and the newer one before it, for the gaps of the timeline.
  readonly yearsApart: number;
}

// The collections among these pieces, newest first.
export function countCollections(pieces: readonly { readonly collection?: string | null }[]): readonly CollectionCount[] {
  const counts = new Map<string, number>();
  for (const { collection } of pieces) {
    if (collection && readCollection(collection)) counts.set(collection, (counts.get(collection) ?? 0) + 1);
  }
  const when = ({ year, kind }: Collection) => year * COLLECTION_KINDS.length + COLLECTION_KINDS.indexOf(kind);
  return [...counts]
    .flatMap(([kept, count]) => { const read = readCollection(kept); return read ? [{ ...read, kept, count }] : []; })
    .sort((a, b) => when(b) - when(a))
    .map((item, index, all) => ({ ...item, yearsApart: index === 0 ? 0 : Math.max(0, all[index - 1].year - item.year - 1) }));
}
