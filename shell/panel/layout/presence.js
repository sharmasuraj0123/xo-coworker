// @ts-check

// The panel opening and closing, and full size: what it covers, where focus goes back to, and what it says.

import { usable } from "../../../core/ui/a11y/focus.js";

/** @import { PresenceDeps } from "./types.d.ts" */

/** The toggle drawn now, wherever the header put it. */
const toggle = () => [...document.querySelectorAll("[data-stage-toggle]")].filter((node) => node instanceof HTMLElement).find(usable);

/** @param {PresenceDeps} deps */
export function createPresence({ el, S, scope, cover, persist, announce, shown, closing, changed }) {
  function open({ focus = true, settle = true } = {}) {
    if (!S.open) {
      S.open = true;
      S.returnTo = /** @type {HTMLElement | null} */ (document.activeElement);
      el.hidden = false;
      // its entrance starts in the next frame, not by forcing a layout in the middle of the switch that brought it
      el.classList.remove("is-in");
      scope.frame(() => { if (S.open) el.classList.add("is-in"); });
      document.body.classList.add("stage-open");
    }
    shown({ settle });
    cover();
    persist();
    if (focus) el.focus({ preventScroll: true });
    changed();
  }

  function close({ restore = true, quiet = false } = {}) {
    closing();
    if (!S.open) return;
    S.open = false;
    if (S.full) full(false);
    el.hidden = true;
    cover(); // what it covered is in reach again before focus goes back to it
    document.body.classList.remove("stage-open");
    persist();
    // back to what opened it, or, if that was redrawn meanwhile, to the toggle on screen now: never to the page
    const back = [S.returnTo].find(usable) ?? toggle();
    S.returnTo = null;
    if (restore && back) back.focus({ preventScroll: true });
    // the head is redrawn after this (its toggle with it): once it has been, focus is on the toggle drawn now
    if (restore) scope.frame(() => scope.frame(() => {
      const active = document.activeElement;
      if (!active || active === document.body || !active.isConnected) toggle()?.focus({ preventScroll: true });
    }));
    if (!quiet) announce("Panel closed.");
    changed();
  }

  /** @param {boolean} on */
  function full(on) {
    S.full = on;
    document.body.classList.toggle("stage-full", on);
    cover();
  }

  return { open, close, full, toggle: () => { if (S.open) close(); else open(); } };
}
