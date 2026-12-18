// @ts-check
import { requireHtml } from "../../core/platform/dom.js";
import { toLatest } from "./follow.js";

/** @import { Lifetime } from "../../core/kernel/types" */

/** A fresh load on the Workspace shows its start until a look back, send or leave. @param {Lifetime} scope @param {() => void} render */
export function createWorkspaceStart(scope, render) {
  /** @type {boolean | null} */
  let on = null;
  const app = requireHtml("#app"), scroller = requireHtml("#scroller"), say = requireHtml("#say", "textarea");
  const end = () => {
    if (!on) return;
    on = false;
    render();
    scope.frame(() => toLatest());
  };
  let y = 0, typed = false;
  scope.listen(scroller, "wheel", (e) => { if (e instanceof WheelEvent && e.deltaY < 0) end(); }, { passive: true });
  const touchY = (/** @type {Event} */ e) => (globalThis.TouchEvent && e instanceof TouchEvent ? e.touches[0]?.clientY ?? y : y);
  scope.listen(scroller, "touchstart", (e) => { y = touchY(e); }, { passive: true });
  scope.listen(scroller, "touchmove", (e) => { if (touchY(e) - y > 24) end(); }, { passive: true });
  scope.listen(scroller, "click", (e) => { if (e.target instanceof Element && e.target.closest("[data-ws-older]")) end(); });
  const sending = () => {
    typed = !!say.value.trim();
    scope.frame(() => { if (typed && !say.value.trim()) end(); });
  };
  const sends = (/** @type {Event} */ e) => e instanceof KeyboardEvent && e.key === "Enter" && !e.shiftKey && !e.isComposing;
  scope.listen(say, "keydown", (e) => { if (sends(e)) sending(); }, true);
  scope.listen(requireHtml("#composer"), "submit", sending, true);
  return {
    /** @param {string} view */
    layout(view) {
      if (on === null) on = view === "ws";
      else if (view !== "ws") on = false;
      const start = !!on && view === "ws";
      if (app.hasAttribute("data-ws-start") !== start) app.toggleAttribute("data-ws-start", start);
      return start;
    },
    isOn: () => !!on,
  };
}
