// Keeps a look from staying on after a click (owner, 2026-12-10), for every stylesheet at build time:
//
// - :focus-visible and :focus-within apply only while moving by keyboard or typing in a field. A click
//   leaves the focus on what was clicked, and the browser may still call that "visible".
//   <html data-reveal-input> says which it is (components/reveal-label/reveal-input-modality.tsx).
// - :hover applies only where there is a pointer that hovers. A touch screen keeps the last tapped
//   thing "hovered" until something else is tapped.
//
// Write the plain selectors; this adds the conditions. :where() adds no specificity, so nothing else
// changes order.
const KEYBOARD = ':where(:root:not([data-reveal-input="pointer"]))';
const asksFocus = (selector) => /:focus-(?:visible|within)/.test(selector.replace(/:not\([^()]*\)/g, ""));
const asksHover = (selector) => /:hover/.test(selector.replace(/:not\([^()]*\)/g, ""));
// Already conditional, or the rule that clears a look in pointer mode.
const handled = (selector) => selector.includes("data-reveal-input");

const gate = (selector) => (asksFocus(selector) && !handled(selector)
  ? /^\s*:root(?![\w-])/.test(selector) ? selector : `${KEYBOARD} ${selector.trim()}`
  : selector);

function insideHoverQuery(rule) {
  for (let parent = rule.parent; parent; parent = parent.parent) {
    if (parent.type === "atrule" && parent.name === "media" && /hover/.test(parent.params)) return true;
  }
  return false;
}

const DONE = Symbol("pointer-state");

const plugin = () => ({
  postcssPlugin: "pointer-state",
  Rule(rule, { AtRule }) {
    if (rule[DONE] || (rule.parent?.type === "atrule" && /keyframes$/.test(rule.parent.name))) return;
    rule[DONE] = true;
    if (!/:hover|:focus-/.test(rule.selector)) return;
    // Removing outlines is for every way of working, so those rules stay as they are.
    const onlyClears = rule.nodes.every((node) => node.type === "comment" || (node.type === "decl" && /^outline/.test(node.prop) && /^(0|none)$/.test(node.value)));
    const selectors = onlyClears ? rule.selectors : rule.selectors.map(gate);
    const hovering = insideHoverQuery(rule) ? [] : selectors.filter(asksHover);
    const rest = selectors.filter((selector) => !hovering.includes(selector));
    if (hovering.length) {
      const twin = rule.clone({ selectors: hovering });
      twin[DONE] = true;
      const media = new AtRule({ name: "media", params: "(hover: hover)", source: rule.source });
      media.append(twin);
      rule.after(media);
    }
    if (rest.length) rule.selectors = rest;
    else rule.remove();
  },
});
plugin.postcss = true;
module.exports = plugin;
