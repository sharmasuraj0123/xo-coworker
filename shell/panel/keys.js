// @ts-check

// The panel's keys: / goes to the Threads filter, and Esc steps back one thing at a time.

/** @import { StageKeysDeps } from "./types.d.ts" */

/** Esc takes the first of its steps that applies; a tool's tab stays open (its × closes it). @param {StageKeysDeps} deps */
export function bindStageKeys({ el, scope, owns, find, steps }) {
  scope.listen(el, "keydown", (event) => {
    const e = /** @type {KeyboardEvent} */ (event);
    if (owns(e) || !(e.target instanceof Element)) return;
    const typing = e.target.closest("input, textarea, [contenteditable]");
    if (e.key === "/" && !e.metaKey && !e.ctrlKey && !e.altKey && !typing) {
      if (find()) { e.preventDefault(); e.stopPropagation(); }
      return;
    }
    if (e.key !== "Escape") return;
    // a field with words in it clears them first, by its own Esc
    if (e.target.localName === "input" && "value" in e.target && e.target.value) return;
    e.preventDefault();
    e.stopPropagation();
    for (const step of steps) if (step() === true) return;
  }, true);
}
