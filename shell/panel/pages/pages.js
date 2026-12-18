// @ts-check

// The panel's pages: each has one box, mounted once and kept, shown and hidden as its tab comes and goes.

import { RM } from "../../../core/ui/motion.js";

/** @import { Page, PageSpec } from "../types.d.ts" */

/** @import { PagesDeps } from "./types.d.ts" */

/** @typedef {import("../../../core/kernel/types").At} At */

/** @typedef {import("../../../core/ui/a11y/focus.js").EntryInput} EntryInput */

/** @param {PagesDeps} deps */
export function createPages({ host, scope, places, at, gone }) {
  /** @param {string} name @returns {PageSpec | undefined} */
  const spec = (name) => places.get("panel.page", name);
  /** @type {Map<string, HTMLElement>} */
  const boxes = new Map();
  /** @type {Map<string, (() => void) | undefined>} */
  const mounts = new Map();
  /** @type {Map<string, () => void>} */
  const registered = new Map();
  /** Pages shown since they last closed. @type {Set<string>} */
  const live = new Set();
  let replacing = false;

  /** @param {string} name @param {PageSpec} entry */
  function page(name, entry) {
    replacing = true;
    try { registered.get(name)?.(); } finally { replacing = false; }
    registered.set(name, places.contribute("panel.page", { ...entry, id: name }, "xo.shell"));
  }

  scope.effect(() => places.watch("panel.page", () => {
    if (scope.signal.aborted || replacing) return;
    for (const [name, held] of boxes) {
      if (spec(name)) continue;
      gone(name);
      live.delete(name);
      mounts.get(name)?.();
      mounts.delete(name);
      boxes.delete(name);
      held.remove();
    }
  }));
  scope.effect(() => () => {
    for (const undo of mounts.values()) undo?.();
    for (const held of boxes.values()) held.remove();
    mounts.clear();
    boxes.clear();
    for (const undo of registered.values()) undo();
    registered.clear();
  });

  /** @param {string} name */
  function box(name) {
    let found = boxes.get(name);
    if (!found) {
      found = document.createElement("div");
      found.className = "stg-pg";
      found.dataset.pg = name;
      found.hidden = true;
      host.append(found);
      boxes.set(name, found);
    }
    return found;
  }

  /** @param {Page} entry */
  function title(entry) {
    const named = spec(entry.name)?.title;
    return (typeof named === "function" ? named(entry.key) : named) || entry.name;
  }

  /** The page shows, mounted in its box the first time. @param {Page} entry @param {{ focus: boolean, from?: At }} options */
  function enter(entry, { focus: focused, from = {} }) {
    const found = spec(entry.name);
    if (!found) return;
    const target = box(entry.name);
    target.hidden = false;
    if (!mounts.has(entry.name)) {
      const undo = found.mount?.(target, { ...at(), ...from, key: entry.key });
      mounts.set(entry.name, typeof undo === "function" ? undo : undefined);
    }
    live.add(entry.name);
    found.onShow?.(entry.key, { focus: focused });
  }

  /** The page goes out of sight and stays as it was, to come back. @param {Page} entry */
  const leave = (entry) => spec(entry.name)?.onHide?.(entry.key);

  /** The page closes: what it held goes. @param {Page} entry @param {boolean} shown */
  function shut(entry, shown) {
    const found = spec(entry.name);
    if (shown) found?.onHide?.(entry.key);
    live.delete(entry.name);
    found?.close?.(entry.key);
  }

  /** @type {{ duration: number, easing: string, offset: string } | null} */
  let motion = null;
  /** A page slides in over its tab, and out going back. @param {HTMLElement} target @param {"in" | "out"} way @param {() => void} done */
  function slide(target, way, done) {
    if (RM.matches) { done(); return; }
    target.getAnimations().forEach((animation) => animation.cancel());
    if (!motion) {
      const css = getComputedStyle(document.documentElement);
      motion = { duration: parseFloat(css.getPropertyValue("--d-sheet")) || 240, easing: css.getPropertyValue("--ease").trim() || "ease",
        offset: css.getPropertyValue("--s-3").trim() };
    }
    const from = { opacity: 0, transform: `translateX(${motion.offset})` }, to = { opacity: 1, transform: "none" };
    target.style.zIndex = "1";
    const animation = target.animate(way === "in" ? [from, to] : [to, from], motion);
    animation.finished.then(() => { target.style.zIndex = ""; if (!scope.signal.aborted) done(); }, () => {});
  }

  /** @param {Page} entry @param {EntryInput} input */
  function focus(entry, input) {
    spec(entry.name)?.focusEntry?.(host.closest(".stage")?.querySelector("[data-page-heading]") ?? null, input);
  }

  return { spec, page, box, title, enter, leave, shut, slide, focus, live };
}
