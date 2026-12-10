"use client";

import { useEffect } from "react";
import { clearFlag, flagFields, isUnfilled, requireFilled } from "@/components/required-field/required-field";

type Control = HTMLInputElement | HTMLTextAreaElement;
const isControl = (target: EventTarget | null): target is Control =>
  target instanceof HTMLInputElement || target instanceof HTMLTextAreaElement;

// Mounted once for the whole site (owner, 2026-12-10): any form with a `required` field says which one
// is empty with the red box and the shake, in place of the browser's own bubble. A form only marks its
// fields `required` and leaves its submit button pressable.
export function RequiredFieldFeedback() {
  useEffect(() => {
    // The browser found a field it will not send. It says so once per field, before any submit event.
    function invalid(event: Event) {
      const field = event.target;
      if (!isControl(field) || !field.form) return;
      const first = [...field.form.elements].find((element) => isControl(element) && !element.validity.valid);
      const empty = isUnfilled(field);
      // A wrong format (an address without @) keeps the browser's bubble, which says what is wrong.
      if (field !== first || empty) event.preventDefault();
      if (field !== first) return;
      if (empty) requireFilled(field.form);
      else flagFields([field]);
    }
    // The browser is content, but spaces alone or an unchosen list is still empty. On window, so it is
    // heard before React's own listeners and the form's handler never runs.
    function submit(event: Event) {
      if (!(event.target instanceof HTMLFormElement) || requireFilled(event.target)) return;
      event.preventDefault();
      event.stopPropagation();
    }
    function input(event: Event) {
      if (isControl(event.target) && !isUnfilled(event.target)) clearFlag(event.target);
    }
    window.addEventListener("invalid", invalid, true);
    window.addEventListener("submit", submit, true);
    window.addEventListener("input", input, true);
    return () => {
      window.removeEventListener("invalid", invalid, true);
      window.removeEventListener("submit", submit, true);
      window.removeEventListener("input", input, true);
    };
  }, []);
  return null;
}
