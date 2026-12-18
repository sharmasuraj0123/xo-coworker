// @ts-check
import { requireHtml } from "../../core/platform/dom.js";
/** @typedef {{ dock: HTMLElement, host: HTMLElement, heraldRoom(): void }} DockLayout */

/** @param {import("../../core/kernel/types").Lifetime} scope @param {DockLayout} layout */
export function watchDock(scope, { dock, host, heraldRoom }) {
  const bar = dock.querySelector(".cbar");
  const ro = new ResizeObserver(() => {
    host.style.setProperty("--dock-h", `${dock.offsetHeight}px`);
    if (!bar) return;
    const on = bar.getBoundingClientRect().top - dock.getBoundingClientRect().top > 0.5;
    if (dock.classList.contains("is-stacked") !== on) dock.classList.toggle("is-stacked", on);
    heraldRoom();
  });
  scope.observe(ro);
  ro.observe(dock);
}
/** The Workspace's start puts the composer under its heading; every other time it follows the messages. @param {boolean} top */
export function dockAtTop(top) {
  const dock = requireHtml("#dock"), column = requireHtml("#column");
  if (top === (dock.previousElementSibling === column)) return;
  const active = document.activeElement;
  const had = active instanceof HTMLElement && dock.contains(active) ? active : null;
  if (top) column.after(dock); else requireHtml("#drop-veil").after(dock);
  dock.classList.toggle("is-top", top);
  had?.focus({ preventScroll: true });
}
