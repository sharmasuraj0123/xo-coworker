// @ts-check

// While the panel covers the app (full size, or a phone), what it covers is inert and focus stays in the panel.

import { PHONE } from "../../../core/platform/viewport.js";

/** @import { LayoutScope, LayoutState } from "./types.d.ts" */

/** @param {HTMLElement} panel @param {LayoutState} state @param {LayoutScope} scope */
export function createCover(panel, state, scope) {
  /** @type {Set<HTMLElement>} */
  const marked = new Set();
  /** @param {HTMLElement} node */
  function release(node) {
    node.inert = false;
    delete node.dataset.stageInert;
    marked.delete(node);
  }
  scope.effect(() => () => {
    for (const node of marked) release(node);
    document.body.classList.remove("stage-covers");
  });

  return function syncCover() {
    if (scope.signal.aborted) return;
    const covers = state.open && !panel.hidden && (state.full || PHONE?.matches === true);
    const herald = document.getElementById("herald");
    /** @type {Set<HTMLElement>} */
    const wanted = new Set();
    /** @param {Element} root */
    function walk(root) {
      for (const child of root.children) {
        if (child === panel || child === herald || child.classList.contains("toast-wrap")) continue;
        if (herald && child.contains(herald)) walk(child);
        else if (child instanceof HTMLElement) wanted.add(child);
      }
    }
    if (covers && panel.parentElement) walk(panel.parentElement);
    for (const node of marked) if (!wanted.has(node)) release(node);
    for (const node of wanted) {
      if (node.inert) continue;
      node.inert = true;
      node.dataset.stageInert = "";
      marked.add(node);
    }
    document.body.classList.toggle("stage-covers", covers);
    const active = document.activeElement;
    const outside = active && !panel.contains(active) && !herald?.contains(active) && !active.closest(".toast-wrap");
    if (covers && (active === document.body || (outside && (active.closest("[inert]") || !active.isConnected)))) {
      panel.focus({ preventScroll: true });
    }
  };
}
