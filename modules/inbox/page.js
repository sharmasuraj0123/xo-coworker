// @ts-check

// The Inbox page: Open and Done, a source filter, and each row's action and Done.

import { redraw } from "../../core/ui/redraw.js";
import { radioKeys } from "../../core/ui/a11y/keynav.js";
import { markable } from "./model.js";
import { pageHtml } from "./view.js";

/** @import { Filter, PageDeps } from "./types" */

/** @import { InboxStore } from "./store-types" */


/** @param {PageDeps} deps */
export function createInboxPage(deps) {
  const now = deps.now ?? Date.now;
  /** @type {"open" | "done"} */
  let view = "open";
  /** @type {Filter} */
  let filter = "all";
  /** @type {HTMLElement | null} */
  let box = null;
  /** @type {(() => void)[]} */
  const undo = [];

  function paint() {
    if (!box) return;
    const { state } = deps.store;
    const open = deps.store.entries("open");
    const loaded = view === "open" ? state.open : state.done;
    redraw(box, pageHtml({ view, filter, entries: loaded ? deps.store.entries(view) : null, failed: state.failed, checking: state.checking,
      busy: state.busy, openCount: open.length, now: now() }));
  }

  /** @param {string} id */
  const entryOf = (id) => deps.store.entries(view).find((e) => e.id === id) ?? null;

  /** @param {Event} event */
  function onClick(event) {
    const target = event.target instanceof Element ? event.target.closest("[data-ib], [data-ib-view], [data-ib-src]") : null;
    if (!target) return;
    const nextView = target.getAttribute("data-ib-view"), nextFilter = target.getAttribute("data-ib-src");
    if (nextView === "open" || nextView === "done") { view = nextView; deps.store.fresh(view === "done"); paint(); return; }
    if (nextFilter) { filter = /** @type {Filter} */ (nextFilter); paint(); return; }
    const what = target.getAttribute("data-ib");
    if (what === "refresh") { void deps.store.check(view === "done"); return; }
    if (what === "all") { void deps.store.doneAll(markable(deps.store.entries("open"), filter)); return; }
    const id = target.closest("[data-ib-id]")?.getAttribute("data-ib-id") ?? "";
    const entry = entryOf(id), action = entry?.action;
    if (!entry) return;
    if (what === "done") void deps.store.done(id);
    else if (what === "remove") void deps.store.remove(id);
    else if (what === "apply" && action?.kind === "apply") void deps.store.apply(id, action.project);
    else if (what === "check") void deps.store.recheck(id);
    else if (what === "add") deps.addProject();
    else if (what === "runs" && action?.kind === "runs") deps.openJob(action.job);
    else if (what === "thread" && action?.kind === "thread") {
      deps.startThread(action.project, action.ask);
      void deps.store.done(id);
    }
  }

  return {
    /** @param {HTMLElement} host */
    mount(host) {
      box = host;
      host.addEventListener("click", onClick);
      undo.push(() => host.removeEventListener("click", onClick), radioKeys(host), deps.store.watch(paint));
      return () => { for (const off of undo.splice(0)) off(); box = null; };
    },
    render() {
      deps.store.fresh(view === "done");
      paint();
    },
  };
}
