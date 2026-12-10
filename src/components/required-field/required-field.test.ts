import { describe, expect, it } from "vitest";
import { isUnfilled, type FieldState } from "@/components/required-field/required-field";

const field = (part: Partial<FieldState>): FieldState => ({ required: true, disabled: false, type: "text", value: "", ...part });

describe("isUnfilled", () => {
  it("asks only for required fields that can be filled in", () => {
    expect(isUnfilled(field({}))).toBe(true);
    expect(isUnfilled(field({ required: false }))).toBe(false);
    expect(isUnfilled(field({ disabled: true }))).toBe(false);
    expect(isUnfilled(field({ value: "Coat" }))).toBe(false);
  });

  it("does not take spaces for an answer, except in a password", () => {
    expect(isUnfilled(field({ value: "   " }))).toBe(true);
    expect(isUnfilled(field({ type: "password", value: "   " }))).toBe(false);
  });

  it("counts a text shorter than its shortest length, and leaves a password's to the browser", () => {
    expect(isUnfilled(field({ type: "textarea", value: " ab ", minLength: 3 }))).toBe(true);
    expect(isUnfilled(field({ type: "textarea", value: "abc", minLength: 3 }))).toBe(false);
    expect(isUnfilled(field({ type: "password", value: "abc", minLength: 8 }))).toBe(false);
  });

  it("asks for a tick, not a value", () => {
    expect(isUnfilled(field({ type: "checkbox", value: "on", checked: false }))).toBe(true);
    expect(isUnfilled(field({ type: "checkbox", value: "on", checked: true }))).toBe(false);
  });
});
