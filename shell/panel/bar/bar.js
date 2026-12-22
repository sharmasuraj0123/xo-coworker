// @ts-check

// The panel's header row: its tabs, each with a ×, then + (the tools and the closed tabs), Full size and Close.

import { esc } from "../../../core/platform/index.js";
import { ICON } from "../../../core/ui/icons/names.js";
import { xi } from "../../../core/ui/icons/icon.js";
import { redraw } from "../../../core/ui/redraw.js";
import { part } from "../dom.js";
import { createToolMenu } from "./menu.js";

/** @import { TabView } from "../types.d.ts" */

/** @import { BarDeps, BarState } from "./types.d.ts" */

/** @param {TabView} tab @param {boolean} on */
function tabHtml(tab, on) {
  const close = `<button type="button" class="stg-tx" data-tab-close="${esc(tab.id)}" tabindex="-1" aria-label="Close ${esc(tab.label)}" ` +
    `title="Close ${esc(tab.label)}">${ICON.close}</button>`;
  const dot = tab.needs ? '<i class="stg-dot" aria-hidden="true"></i>' : "";
  const label = `${esc(tab.label)}${tab.needs ? ", something needs you" : ""}`;
  return `<span class="stg-tw${on ? " is-on" : ""}" data-tw="${esc(tab.id)}">` +
    `<button type="button" role="tab" class="stg-tab" id="stg-tab-${esc(tab.id)}" data-tab="${esc(tab.id)}" aria-controls="stg-body" ` +
    `aria-selected="${on}" tabindex="${on ? 0 : -1}" aria-label="${label}" title="${esc(tab.label)}">` +
    `<span class="stg-ti">${xi(tab.icon)}${dot}</span><span class="stg-tl">${esc(tab.label)}</span></button>${close}</span>`;
}

/** @param {import("../../../core/kernel/types").Lifetime} life @param {HTMLElement} bar @param {() => void} then */
function onResize(life, bar, then) {
  if (typeof ResizeObserver !== "function") return;
  const sized = new ResizeObserver(() => then());
  life.observe(sized);
  sized.observe(bar);
}

/** Scroll the tabs so this one shows whole, clear of a fade. @param {HTMLElement} strip @param {HTMLElement | null | undefined} tab */
function reveal(strip, tab) {
  if (!tab) return;
  const fade = parseFloat(getComputedStyle(strip).getPropertyValue("--stg-fade")) || 0;
  const start = tab.offsetLeft - fade, end = tab.offsetLeft + tab.offsetWidth + fade, room = strip.clientWidth;
  if (start < strip.scrollLeft) strip.scrollLeft = Math.max(0, start);
  else if (end > strip.scrollLeft + room) strip.scrollLeft = Math.min(strip.scrollWidth - room, end - room);
}

/** An edge with more tabs past it fades, to say the row scrolls. @param {HTMLElement} strip */
function edges(strip) {
  strip.classList.toggle("is-more-start", strip.scrollLeft > 1);
  strip.classList.toggle("is-more-end", strip.scrollWidth - strip.clientWidth - strip.scrollLeft > 1);
}

/** @param {BarDeps} deps */
export function createBar({ el, scope, actions }) {
  const bar = part(el, ".stg-bar");
  bar.innerHTML = `<div class="stg-tabs" role="tablist" aria-label="Panel"></div><div class="stg-acts"><span class="stg-add">` +
    `<button type="button" class="stg-ic" data-stg-add aria-haspopup="menu" aria-expanded="false" aria-controls="stg-menu" ` +
    `aria-label="Open a tool" title="Open a tool">${ICON.plus}</button>` +
    `<div class="stg-menu" id="stg-menu" role="menu" aria-label="Tools" hidden></div></span>` +
    `<button type="button" class="stg-ic" data-stg-full></button>` +
    `<button type="button" class="stg-ic" data-stg-close aria-label="Close the panel" title="Close (Esc)">${ICON.close}</button></div>`;
  const strip = part(bar, ".stg-tabs"), add = part(bar, "[data-stg-add]"), full = part(bar, "[data-stg-full]");
  const menu = createToolMenu({ button: add, list: part(bar, ".stg-menu"), scope, pick: actions.tool });
  let last = /** @type {BarState | null} */ (null);

  /** @param {BarState} state */
  function paint(state) {
    const moved = last?.selected !== state.selected;
    last = state;
    if (redraw(strip, state.tabs.map((tab) => tabHtml(tab, tab.id === state.selected)).join("")) || moved) show();
    add.hidden = !state.tools.length;
    menu.paint(state.tools, state.open);
    redraw(full, state.full ? ICON.unfull : ICON.full);
    const words = state.full ? "Back beside the conversation" : "Full size";
    full.setAttribute("aria-label", words);
    full.title = words;
  }

  const tabButton = (/** @type {string} */ id) => /** @type {HTMLElement | null} */ (strip.querySelector(`[data-tab="${CSS.escape(id)}"]`));

  /** Every tab keeps its icon and name; short of room the row scrolls sideways, and the tab that shows stays in view. */
  function show() {
    if (last) reveal(strip, /** @type {HTMLElement | null | undefined} */ (tabButton(last.selected)?.closest(".stg-tw")));
    edges(strip);
  }
  onResize(scope, bar, show);
  scope.listen(strip, "scroll", () => edges(strip), { passive: true });
  scope.listen(strip, "wheel", (event) => {
    const e = /** @type {WheelEvent} */ (event);
    if (e.ctrlKey || Math.abs(e.deltaY) <= Math.abs(e.deltaX) || strip.scrollWidth <= strip.clientWidth) return;
    e.preventDefault();
    strip.scrollLeft += e.deltaY;
    edges(strip);
  }, { passive: false });

  scope.listen(bar, "click", (event) => {
    const target = event.target instanceof Element ? event.target : null;
    const closing = target?.closest("[data-tab-close]")?.getAttribute("data-tab-close");
    if (closing) { actions.close(closing); return; }
    const id = target?.closest("[data-tab]")?.getAttribute("data-tab");
    if (id && id === last?.selected) actions.top(id);
    else if (id) actions.select(id, false);
  });
  scope.listen(bar, "auxclick", (event) => {
    const press = /** @type {MouseEvent} */ (event);
    const tab = press.button === 1 && press.target instanceof Element ? press.target.closest(".stg-tw") : null;
    const id = tab?.getAttribute("data-tw");
    if (id) { press.preventDefault(); actions.close(id); }
  });
  scope.listen(strip, "keydown", (event) => {
    const e = /** @type {KeyboardEvent} */ (event);
    const tab = e.target instanceof Element ? e.target.closest("[data-tab]") : null;
    if (!tab || !last || e.altKey || e.ctrlKey || e.metaKey) return;
    const ids = last.tabs.map((candidate) => candidate.id), at = ids.indexOf(tab.getAttribute("data-tab") ?? "");
    if ((e.key === "Delete" || e.key === "Backspace") && at >= 0) {
      e.preventDefault();
      actions.close(ids[at]);
      return;
    }
    const step = { ArrowRight: at + 1, ArrowLeft: at - 1, Home: 0, End: ids.length - 1 }[e.key];
    if (step === undefined) return;
    e.preventDefault();
    e.stopPropagation();
    actions.select(ids[(step + ids.length) % ids.length], true);
  });

  return {
    paint,
    /** @param {string} id */
    focus(id) { tabButton(id)?.focus({ preventScroll: true }); },
    /** Flash a tab once, to say "here". @param {string} id */
    flash(id) {
      const tab = tabButton(id)?.closest(".stg-tw");
      if (!tab) return;
      tab.classList.remove("is-flash");
      scope.frame(() => tab.classList.add("is-flash"));
    },
    menu,
  };
}
