// @ts-check

// The + menu: the panel's own tabs that were closed, and the tools this place offers; a tool open as a tab shows a check.

import { esc } from "../../../core/platform/index.js";
import { ICON } from "../../../core/ui/icons/names.js";
import { xi } from "../../../core/ui/icons/icon.js";
import { redraw } from "../../../core/ui/redraw.js";
import { focusOpened, menuKeys } from "../../../core/ui/a11y/keynav.js";

/** @import { TabView } from "../types.d.ts" */

/** @import { MenuDeps } from "./types.d.ts" */

/** @param {MenuDeps} deps */
export function createToolMenu({ button, list, scope, pick }) {
  const isOpen = () => !list.hidden, tip = button.title;

  /** Under +, from its left edge, kept inside the bar's right padding. */
  function place() {
    const bar = list.offsetParent;
    if (!(bar instanceof HTMLElement)) return;
    const edge = parseFloat(getComputedStyle(bar).getPropertyValue("padding-right")) || 0;
    const room = bar.clientWidth - edge - list.offsetWidth;
    list.style.left = `${Math.max(0, Math.min(button.offsetLeft, room))}px`;
  }

  /** @param {TabView[]} tools @param {(id: string) => boolean} opened */
  function paint(tools, opened) {
    redraw(list, tools.map((tool) => {
      const on = opened(tool.id);
      return `<button type="button" role="menuitem" class="stg-mi${on ? " is-on" : ""}" data-tool="${esc(tool.id)}" tabindex="-1">` +
        `${xi(tool.icon)}<span>${esc(tool.label)}</span>${on ? `<i class="stg-mk" aria-label="open">${ICON.check}</i>` : ""}</button>`;
    }).join(""));
  }

  /** @param {{ focus?: boolean }} [options] */
  function close({ focus = false } = {}) {
    if (!isOpen()) return false;
    list.hidden = true;
    button.setAttribute("aria-expanded", "false");
    button.title = tip;
    if (focus) button.focus({ preventScroll: true });
    return true;
  }

  /** @param {MouseEvent | KeyboardEvent} [event] */
  function open(event) {
    list.hidden = false;
    button.setAttribute("aria-expanded", "true");
    button.removeAttribute("title");
    place();
    focusOpened(list, event && "detail" in event ? event : undefined);
  }

  scope.listen(button, "click", (event) => { if (isOpen()) close(); else open(/** @type {MouseEvent} */ (event)); });
  scope.listen(list, "click", (event) => {
    const id = event.target instanceof Element ? event.target.closest("[data-tool]")?.getAttribute("data-tool") : null;
    if (!id) return;
    close();
    pick(id);
  });
  scope.listen(document, "pointerdown", (event) => {
    if (isOpen() && event.target instanceof Node && !list.contains(event.target) && !button.contains(event.target)) close();
  });
  scope.effect(() => menuKeys(list, { close: (_menu, key) => close({ focus: key === "Escape" }) }));

  return { paint, close, get isOpen() { return isOpen(); } };
}
