// @ts-check

// The panel's width: its share of the window, the grip that drags it, and when it lays over the conversation.

import { PHONE } from "../../../core/platform/viewport.js";
import { erase, read, write } from "../../../core/platform/storage.js";
import { createScope } from "../../../core/kernel/scope.js";

/** @import { WidthOptions } from "./types.d.ts" */

/** @param {WidthOptions} deps @param {ReturnType<typeof import("../../../core/kernel/scope.js").createScope>} scope */
export function createWidth({ el, S, coverSync }, scope) {
  // READ: the conversation's narrowest readable width; a drag stops there, and only a window too narrow lays the panel over it
  const W_KEY = "xo-stage-w2", W_SHARE = 0.4, W_MIN = 320, READ = 560;
  let sideWv = /** @type {number | null} */ (null); // the sidebar's width, read again on its resize: no layout forced mid-update
  const sideW = () => {
    if (sideWv != null) return sideWv;
    const side = document.querySelector(".side");
    sideWv = side && getComputedStyle(side).position !== "fixed" ? side.getBoundingClientRect().width : 0;
    return sideWv;
  };
  const side = document.querySelector(".side");
  if (typeof ResizeObserver === "function" && side) {
    const observer = new ResizeObserver(() => { sideWv = null; apply(); });
    scope.observe(observer);
    observer.observe(side);
  }
  /** @param {number} w */
  const clampW = (w) => Math.round(Math.max(W_MIN, Math.min(innerWidth - sideW() - READ, w)));
  const wDef = () => (innerWidth - sideW()) * W_SHARE;
  let wSaved = read(W_KEY, (value) => Number(value) || 0, 0);
  function apply() {
    if (scope.signal.aborted) return;
    const v = clampW(wSaved || wDef());
    document.documentElement.style.setProperty("--sw", `${v}px`);
    document.body.classList.toggle("stage-over", !PHONE?.matches && innerWidth - sideW() - v < READ);
  }
  /** @param {number} w */
  const setW = (w, save = false) => {
    wSaved = w ? clampW(w) : 0;
    if (save) write(W_KEY, String(wSaved));
    apply();
    return wSaved;
  };
  apply();
  const resize = () => {
    sideWv = null;
    apply();
    coverSync();
  };
  scope.listen(window, "resize", resize);
  if (PHONE) scope.listen(PHONE, "change", resize);
  const grip = /** @type {HTMLElement} */ (el.querySelector(".stg-grip"));
  let stopDrag = () => {};
  scope.listen(grip, "pointerdown", (press) => {
    const e = /** @type {PointerEvent} */ (press);
    if (e.button !== 0 || S.full) return;
    e.preventDefault();
    stopDrag();
    const { pointerId } = e;
    const right = el.getBoundingClientRect().right;
    grip.setPointerCapture(pointerId);
    const drag = createScope();
    stopDrag = scope.effect(() => drag.dispose);
    document.body.classList.add("stage-sizing");
    drag.effect(() => () => {
      document.body.classList.remove("stage-sizing");
      if (grip.hasPointerCapture(pointerId)) grip.releasePointerCapture(pointerId);
    });
    drag.listen(grip, "pointermove", (event) => {
      const move = /** @type {PointerEvent} */ (event);
      if (move.pointerId === pointerId) setW(right - move.clientX);
    });
    /** @param {Event} event */
    const finish = (event) => {
      if ((/** @type {PointerEvent} */ (event)).pointerId !== pointerId) return;
      stopDrag();
      setW(wSaved || clampW(wDef()), true);
    };
    drag.listen(grip, "pointerup", finish);
    drag.listen(grip, "pointercancel", finish);
    drag.listen(grip, "lostpointercapture", finish);
  });
  scope.listen(grip, "dblclick", () => { erase(W_KEY); setW(0); });
  scope.listen(grip, "keydown", (event) => {
    const e = /** @type {KeyboardEvent} */ (event);
    if (e.key !== "ArrowLeft" && e.key !== "ArrowRight") return;
    e.preventDefault();
    setW((wSaved || clampW(wDef())) + (e.key === "ArrowLeft" ? 16 : -16), true);
  });
  return { apply };
}
