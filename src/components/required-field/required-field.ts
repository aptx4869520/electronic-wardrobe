// What counts as "not filled in", and how the page says so: the box turns red and shakes, and the
// first one takes the focus. The look is in globals.css ("Required fields"); docs/UI_TUNING.md lists
// the values.

// The size of the shake, in pixels, and its length. The form moves a little with the box.
const SHAKE = { box: 7, form: 3, ms: 420 } as const;

export interface FieldState {
  readonly required: boolean;
  readonly disabled: boolean;
  readonly type: string;
  readonly value: string;
  readonly checked?: boolean;
  // -1 when the field sets none.
  readonly minLength?: number;
}

// Spaces alone are not an answer, except in a password, which is kept as typed. A password's shortest
// length is left to the browser, which says how long it must be.
export function isUnfilled({ required, disabled, type, value, checked, minLength = -1 }: FieldState): boolean {
  if (!required || disabled) return false;
  if (type === "checkbox" || type === "radio") return !checked;
  if (type === "password") return value === "";
  return value.trim().length < Math.max(1, minLength);
}

type Control = HTMLInputElement | HTMLTextAreaElement;

// Every required field in here that is still empty, in page order. A MorphSelect is a button, so it
// marks itself with data-required.
function unfilled(within: ParentNode): HTMLElement[] {
  return [...within.querySelectorAll<HTMLElement>('input:required, textarea:required, button[data-required="empty"]:not(:disabled)')]
    .filter((field) => field instanceof HTMLButtonElement || isUnfilled(field as Control & { checked?: boolean }));
}

// A tick box is too small to glow, so its whole line does.
const boxOf = (field: HTMLElement) =>
  (field instanceof HTMLInputElement && field.type === "checkbox" ? field.closest("label") : null) ?? field;

function shake(element: Element, distance: number) {
  element.animate(
    { translate: [0, -1, 0.85, -0.6, 0.4, -0.2, 0].map((part) => `${part * distance}px`) },
    { duration: SHAKE.ms, easing: "ease-out" },
  );
}

// Turns these fields red, shakes them and goes to the first.
export function flagFields(fields: readonly HTMLElement[]) {
  const first = fields[0];
  if (!first) return;
  for (const field of fields) {
    boxOf(field).dataset.missing = "";
    if (!(field instanceof HTMLButtonElement)) field.setAttribute("aria-invalid", "true");
    shake(boxOf(field), SHAKE.box);
  }
  const form = first.closest("form");
  if (form) shake(form, SHAKE.form);
  first.focus({ preventScroll: true });
  const { top, bottom } = first.getBoundingClientRect();
  // Clear of the header above and the phone's tab bar below.
  if (top < 90 || bottom > window.innerHeight - 90) first.scrollIntoView({ block: "center", behavior: "smooth" });
}

export function clearFlag(field: HTMLElement) {
  const box = boxOf(field);
  if (box.dataset.missing === undefined) return;
  delete box.dataset.missing;
  field.removeAttribute("aria-invalid");
}

// For a button that is not a form's submit: false, with the fields flagged, while something is empty.
export function requireFilled(within: ParentNode | null | undefined): boolean {
  const fields = within ? unfilled(within) : [];
  flagFields(fields);
  return fields.length === 0;
}
