// @ts-check

// Which tab shows, and which page in it: a tab's own page, or one opened inside it under a ← back.

import { reportFailure } from "../../../core/platform/index.js";

/** @import { Page } from "../types.d.ts" */

/** @import { RouterDeps, Settle } from "./types.d.ts" */

/** @typedef {import("../../../core/kernel/types").At} At */

/** @typedef {import("../../../core/ui/a11y/focus.js").EntryInput} EntryInput */

/** @template T @param {Record<string, T>} record @param {string} key */
const without = (record, key) => Object.fromEntries(Object.entries(record).filter(([k]) => k !== key));

/** @param {RouterDeps} deps */
export function createRouter({ S, model, pages, host, scope, tabs, placeless, reveal, close, changed, refocus }) {
  /** What is on screen now. @type {{ tab: string, page: Page | null, box: HTMLElement | null }} */
  let D = { tab: "", page: null, box: null };

  /** The page a tab shows now: the one opened inside it, or the page the tab is. @param {string} tab @returns {Page | null} */
  function pageOf(tab) {
    const drilled = S.drill[tab];
    if (drilled) return drilled;
    const name = tabs.page(tab);
    return name ? { name, key: S.keys[tab] ?? name } : null;
  }

  /** @param {string} name */
  function keyOf(name) {
    const drilled = Object.values(S.drill).find((page) => page.name === name);
    return drilled?.key ?? S.keys[tabs.of(name) ?? name] ?? name;
  }

  /** The screen catches up with the state; a tab that opens its page its own way (Sub-agents, Shell, GitHub) does. @param {Settle} [how] */
  function settle({ focus = false, input = "keyboard", from, force = false, motion = null } = {}) {
    if (!S.open) return;
    const tab = model.current();
    let page = pageOf(tab);
    if (page && !force && !pages.live.has(page.name) && tabs.open(tab)) {
      if (pages.live.has(page.name)) return;
      page = null;
    }
    const was = D.page, moved = !was || !page || was.name !== page.name;
    if (was && moved && pages.live.has(was.name)) pages.leave(was);
    const fresh = page && !pages.live.has(page.name);
    if (page && (moved || force || fresh || was?.key !== page.key)) pages.enter(page, { focus, from });
    const box = page ? pages.box(page.name) : tabs.body(tab), old = D.box;
    const held = () => !!old && old !== box && old.contains(document.activeElement);
    const lost = held();
    D = { tab, page, box };
    const sliding = motion && old && old !== box ? old : null;
    for (const child of /** @type {HTMLElement[]} */ ([...host.children])) child.hidden = child !== box && child !== sliding;
    const after = () => { if (sliding && D.box !== sliding) sliding.hidden = true; };
    if (sliding && box && motion) pages.slide(motion === "in" ? box : sliding, motion, after);
    changed(tab, page);
    if (focus && page) pages.focus(page, input);
    else if (lost && held()) refocus(tab);
  }

  /** @param {string} id @param {Settle} [how] */
  function select(id, how) {
    model.select(id);
    settle(how);
  }

  /** @param {string} name @param {string} [key] @param {{ focus?: boolean, at?: At, input?: EntryInput }} [options] */
  function show(name, key = name, { focus = false, at: from, input = "keyboard" } = {}) {
    const spec = pages.spec(name);
    if (!spec || placeless()) return false;
    const inside = spec.in && tabs.known(spec.in) ? spec.in : null;
    const tab = inside ?? tabs.of(name) ?? name;
    const fresh = !S.open;
    if (inside) {
      const was = S.drill[tab];
      if (was && was.name !== name) pages.shut(was, D.page === was);
      S.drill = { ...S.drill, [tab]: { name, key: String(key) } };
      if (tabs.tool(tab)) model.open(tab); else model.select(tab);
    } else {
      S.keys = { ...S.keys, [tab]: String(key) };
      if (tabs.tool(tab) || !tabs.known(tab)) model.open(tab); else model.select(tab);
    }
    if (fresh) reveal();
    settle({ focus, input, from, force: true, motion: inside && !fresh ? "in" : null });
    return true;
  }

  /** A page opened inside the tab goes back to the tab; a tool's own page closes its tab. */
  function back() {
    const tab = model.current(), drilled = S.drill[tab];
    if (!drilled) { if (tabs.page(tab) && model.isOpen(tab)) closeTab(tab); return; }
    pages.shut(drilled, true);
    S.drill = without(S.drill, tab);
    settle({ motion: "out" });
  }

  /** A tab closes, a tool's or one of the panel's own, with the pages in it. @param {string} id */
  function closeTab(id) {
    if (!model.has(id)) return;
    const page = pageOf(id);
    const drilled = S.drill[id];
    if (drilled) {
      pages.shut(drilled, D.page === drilled);
      S.drill = without(S.drill, id);
    }
    const own = tabs.page(id);
    if (own && pages.live.has(own)) pages.shut({ name: own, key: S.keys[id] ?? own }, D.page?.name === own);
    if (page && D.page?.name === page.name) D = { ...D, page: null };
    model.close(id);
    settle();
  }

  /** @param {string} name */
  function closePage(name) {
    const inside = Object.entries(S.drill).find(([, page]) => page.name === name)?.[0];
    if (inside && inside === model.current()) { back(); return; }
    if (inside) {
      pages.shut(S.drill[inside], false);
      S.drill = without(S.drill, inside);
      return;
    }
    const tab = tabs.of(name) ?? name;
    if (model.isOpen(tab)) closeTab(tab);
  }

  /** Every page closes; a tab that is a page opens its page again the next time it shows. */
  function dropPages() {
    for (const page of Object.values(S.drill)) pages.shut(page, D.page === page);
    S.drill = {};
    for (const name of [...pages.live]) pages.shut({ name, key: keyOf(name) }, D.page?.name === name);
    D = { ...D, page: null };
  }

  async function requestClose() {
    for (const name of [...pages.live]) {
      try { if ((await pages.spec(name)?.canClose?.(keyOf(name))) === false) return false; }
      catch (error) { reportFailure(error); return false; }
    }
    if (scope.signal.aborted) return false;
    close();
    return true;
  }

  return {
    settle, select, show, back, closeTab, closePage, dropPages, requestClose,
    /** What shows now. */
    get shown() { return D; },
    /** The panel closed: nothing is on screen. */
    blank() { D = { tab: "", page: null, box: null }; },
  };
}
