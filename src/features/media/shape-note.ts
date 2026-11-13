// A member's shape note for a packshot (ADR 0075): a short plain description of what is unusual
// about a piece, such as an asymmetric hem, added to the packshot's instructions. Shared by the
// browser (its field's limit) and the server (which cleans it again).
export const SHAPE_NOTE_MAX_LENGTH = 300;

// Plain text on one line, within the limit; null when there is nothing to add.
export function cleanShapeNote(value: unknown): string | null {
  if (typeof value !== "string") return null;
  // Control characters and line breaks become spaces, so a note stays one sentence in the prompt.
  const text = value.replace(/[\u0000-\u001f\u007f]+/g, " ").replace(/\s+/g, " ").trim();
  return text ? text.slice(0, SHAPE_NOTE_MAX_LENGTH) : null;
}
