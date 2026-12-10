import postcss from "postcss";
import { describe, expect, it } from "vitest";
import pointerState from "./pointer-state.cjs";

const build = (css: string) => postcss([pointerState()]).process(css, { from: undefined }).css.replace(/\s+/g, " ").replace(/\{(?=\S)/g, "{ ");
const KEYBOARD = ':where(:root:not([data-reveal-input="pointer"]))';

describe("pointer-state", () => {
  it("keeps focus looks out of the way after a click", () => {
    expect(build(".a:focus-visible { color: red }")).toBe(`${KEYBOARD} .a:focus-visible { color: red }`);
    expect(build(".a:focus-within .b { opacity: 1 }")).toContain(`${KEYBOARD} .a:focus-within .b`);
  });

  it("leaves removing an outline to every way of working", () => {
    expect(build(".a:focus-visible { outline: none }")).toBe(".a:focus-visible { outline: none }");
  });

  it("applies hover only where a pointer hovers, once", () => {
    expect(build(".a:hover { color: red }")).toContain("@media (hover: hover)");
    expect(build("@media (hover: hover) { .a:hover { color: red } }").match(/@media/g)).toHaveLength(1);
    expect(build(".a:not(:hover) { color: red }")).not.toContain("@media");
  });

  it("splits a list, keeping a state set by the page", () => {
    const css = build(".a:hover, .a[data-open] { opacity: 1 }");
    expect(css).toContain(".a[data-open] { opacity: 1 }");
    expect(css).toContain("@media (hover: hover) { .a:hover { opacity: 1 } }");
  });
});
