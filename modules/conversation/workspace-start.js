// @ts-check
import { requireHtml } from "../../core/platform/dom.js";
import { toLatest } from "./follow.js";

/** @import { Lifetime } from "../../core/kernel/types" */

/** A fresh load on the Workspace shows its start until a look back, send or leave. @param {Lifetime} scope @param {() => void} render */
export function createWorkspaceStart(scope, render) {
  /** @type {boolean | null} */
  let on = null;
  const app = requireHtml("#app"), scroller = requireHtml("#scroller"), say = requireHtml("#say", "textarea");
  const dock = requireHtml("#dock"), column = requireHtml("#column");
  const end = () => {
    if (!on) return;
    const from = dock.getBoundingClientRect().top;
    on = false;
    render();
    scope.frame(() => {
      toLatest();
      dock.style.setProperty("--ws-from", `${Math.round(from - dock.getBoundingClientRect().top)}px`);
      dock.classList.add("ws-land");
      column.classList.add("ws-reveal");
    });
  };
  scope.listen(dock, "animationend", (e) => { if (e.target === dock) dock.classList.remove("ws-land"); });
  scope.listen(column, "animationend", (e) => { if (e.target === column) column.classList.remove("ws-reveal"); });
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
