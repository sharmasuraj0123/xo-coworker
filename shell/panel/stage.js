// @ts-check

// The right panel: a row of tabs (Threads, Changes, Artifacts, and the tools + opens) over the tab that shows.

import { $ } from "../../core/platform/dom.js";
import { createScope } from "../../core/kernel/scope.js";
import { erase, read, write } from "../../core/platform/storage.js";
import { ICON } from "../../core/ui/icons/names.js";
import { LOADING_SPINNER } from "../../core/ui/icons/icon.js";
import { redraw } from "../../core/ui/redraw.js";
import { createBar } from "./bar/bar.js";
import { createBodies } from "./tabs/bodies.js";
import { createCatalog } from "./tabs/catalog.js";
import { createTabModel } from "./tabs/model.js";
import { createRouter } from "./tabs/router.js";
import { bindFrames } from "./tabs/frames.js";
import { createPages } from "./pages/pages.js";
import { pageBarHtml } from "./pages/page-bar.js";
import { createWidth } from "./layout/width.js";
import { createCover } from "./layout/cover.js";
import { createPresence } from "./layout/presence.js";
import { bindStageKeys } from "./keys.js";
import { part } from "./dom.js";

/** @import { Page, PanelTab, StageDeps, StageParts, StagePlaces, StageState } from "./types.d.ts" */

/** @import { LayoutScope as Scope } from "./layout/types.d.ts" */

const KEY = "xo-stage";
const TABS_KEY = "xo-stage-tabs-1";
const FRAMES_KEY = "xo-stage-frames-4"; // the stacked frames' folds, read once for Threads' folded groups

/** What the panel keeps between visits: whether it was open, the tab it showed, the tabs open and closed, and Threads' folded groups. */
function restore() {
  const open = read(KEY, (value) => Boolean(JSON.parse(value)?.open), false);
  /** @type {{ tab?: unknown, tools?: unknown, closed?: unknown, groups?: Record<string, boolean> }} */
  const kept = read(TABS_KEY, JSON.parse, null) ?? {};
  const old = kept.groups ? null : read(FRAMES_KEY, (value) => JSON.parse(value)?.agents?.groups ?? null, null);
  if (!kept.groups) erase(FRAMES_KEY);
  const ids = (/** @type {unknown} */ list) => Array.isArray(list) ? list.filter((id) => typeof id === "string") : [];
  const groups = kept.groups ?? old ?? { done: true };
  const tab = typeof kept.tab === "string" ? kept.tab : "threads";
  return { open, tab, tools: ids(kept.tools), closed: ids(kept.closed), groups, moved: !kept.groups };
}

/** The panel's frame: the grip, the tab row, the page's row (← back, its title and actions), and the tab's body. */
function frame() {
  const el = document.createElement("aside");
  Object.assign(el, { className: "stage", id: "stage", hidden: true, tabIndex: -1 });
  el.setAttribute("aria-label", "Panel");
  const grip = `<div class="stg-grip" role="separator" aria-orientation="vertical" aria-label="Resize the panel" tabindex="0"></div>`;
  const pageBar = `<div class="stg-pb" hidden><div class="stg-pt"></div><span class="stg-pa"></span></div>`;
  const wait = `<div class="stg-wait" role="status" hidden>${LOADING_SPINNER}<span class="sr-only">Loading…</span></div>`;
  el.innerHTML = `${grip}<header class="stg-bar"></header>${pageBar}${wait}<div class="stg-views" id="stg-body" role="tabpanel"></div>`;
  part(el, ".stg-grip").title = "Drag to resize · double-click for the default";
  return { el, views: part(el, ".stg-views"), pageBar: part(el, ".stg-pb"), pageRow: part(el, ".stg-pt"), slot: part(el, ".stg-pa"),
    wait: part(el, ".stg-wait") };
}

/** Threads, and Shell where shells are on. @param {StagePlaces} places @param {Scope} scope @param {PanelTab | null} shell */
function ownTabs(places, scope, shell) {
  scope.effect(() => places.contribute("panel.tab", { id: "threads", label: "Threads", icon: "threads", order: 10 }, "xo.shell"));
  if (shell) scope.effect(() => places.contribute("panel.tab", shell, "xo.shell"));
}

/** @param {StageDeps} deps */
export function createStage(deps) {
  const { view, at, places, go, announce, onChange, viewer, frames = () => ["agents", "changes", "map"], place = () => true,
    chats = null, shell = null, owns = () => false, ready = () => true } = deps;
  const kept = restore();
  const scope = createScope();
  /** @type {StageState} */
  const S = { open: false, full: false, returnTo: null, resume: kept.open, tab: kept.tab, tools: kept.tools, closed: kept.closed, drill: {},
    keys: {} };
  let groups = kept.groups;
  function persist() {
    write(KEY, JSON.stringify({ open: S.open || !!S.resume }));
    write(TABS_KEY, JSON.stringify({ tab: S.tab, tools: S.tools, closed: S.closed, groups }));
  }
  const { el, views, pageBar, pageRow, slot, wait } = frame();
  /** @type {(v: string) => string} */
  let nameOf = () => "";
  const chatsAt = (v = view()) => !!chats?.is(v);
  const fold = (/** @type {string} */ group) => { groups = { ...groups, [group]: !groups[group] }; persist(); };
  const bodies = createBodies({ views, scope, deps, folds: () => groups, fold, map: () => binding.map });
  const binding = bindFrames({
    places, scope, mapControls: deps.mapControls, fallback: () => el, host: bodies.host, refresh: () => router.settle(),
    options: { view, onChange: () => onChange?.(), openFile: ({ project, worktree }, path, from) => viewer.open({
      path, name: path.split("/").pop(), project, rel: worktree ? `.xo/worktrees/${worktree}/${path}` : path, show: "changes" }, from) },
  });
  const pages = createPages({ host: views, scope, places, at, gone: (name) => router.closePage(name) });
  const catalog = createCatalog({ places, at, chats: () => chatsAt(), frames, framed: binding.has, pages });
  const model = createTabModel({ S, offered: catalog.offered, known: catalog.known, page: catalog.looks, persist });
  const where = () => S.drill.threads?.name === "thread" ? `t:${S.drill.threads.key}` : view();
  ownTabs(places, scope, shell ? { id: "shell", label: "Shell", icon: "terminal", order: 60, tool: true, page: "shell",
    open: () => { router.show("shell", where()); } } : null);
  if (shell) pages.page("shell", {
    title: (key) => `Shell · ${key.startsWith("t:") ? pages.title({ name: "thread", key: key.slice(2) }) : nameOf(key)}`,
    mount: () => {}, onShow: (key) => shell(true, pages.box("shell"), key), onHide: () => shell(false),
  });
  let said = "", drawn = "";
  /** @param {string} tab @param {Page | null} page */
  function changed(tab, page) {
    if (page) el.dataset.stgPage = page.name; else delete el.dataset.stgPage;
    views.setAttribute("aria-labelledby", `stg-tab-${tab}`);
    bodies.map.shown(S.open && tab === "map" && !page ? view() : null);
    paint();
    const now = `${tab}|${page?.name}|${page?.key}`;
    if (now !== said) { said = now; onChange?.(); }
  }
  const router = createRouter({ S, model, pages, host: views, scope, placeless: () => !place(view()), changed,
    tabs: { body: bodies.of, page: catalog.page, of: catalog.of, known: catalog.known, tool: catalog.tool, open: catalog.open },
    reveal: () => presence.open({ focus: false, settle: false }), close: () => presence.close(), refocus: (tab) => bar.focus(tab) });
  const cover = createCover(el, S, scope);
  const presence = createPresence({ el, S, scope, cover, persist, announce, changed: () => onChange?.(),
    shown: ({ settle }) => { width.apply(); if (settle) router.settle(); else paint(); },
    closing: () => { bar.menu.close(); router.dropPages(); router.blank(); bodies.map.shown(null); } });
  const bar = createBar({ el, scope, actions: {
    select(id, focus) { router.select(id); if (focus) bar.focus(id); },
    top(id) { if (S.drill[id]) router.back(); },
    close(id) {
      // the last tab closes the panel and stays, so the panel opens on it next time
      if (model.bar().length < 2) { void router.requestClose(); return; }
      const had = el.contains(document.activeElement);
      router.closeTab(id);
      if (had) bar.focus(router.shown.tab);
    },
    tool: pick,
  } });
  /** A tool from +: its tab shows, opened its own way, as its page, or as its frame. @param {string} id */
  function pick(id) {
    const page = catalog.page(id);
    if (model.isOpen(id)) router.select(id);
    else if (!catalog.open(id)) {
      if (page) router.show(page, S.keys[id] ?? page);
      else { model.open(id); router.settle(); }
    }
    bar.focus(id);
  }
  function paint() {
    if (!S.open) return;
    const v = view(), { tab, page } = router.shown, threads = bodies.threads;
    const tabs = model.bar().map((one) => one.id === "threads" ? { ...one, ...threads.looks(v), needs: threads.needs(v) } : one);
    bar.paint({ tabs, selected: tab || model.current(), tools: chatsAt(v) ? [] : model.menu(), open: model.isOpen, full: S.full });
    const inside = page && S.drill[tab] === page ? tabs.find((one) => one.id === tab)?.label ?? null : null;
    const html = page ? pageBarHtml({ page, spec: pages.spec(page.name), title: pages.title(page), inside }) : "";
    pageBar.hidden = !html;
    if (html !== drawn) { redraw(pageRow, html); drawn = html; }
    wait.hidden = ready();
    if (!page && ready()) bodies.paint(tab, v, binding);
  }
  /** ← back, by the page's own step first (a sub-agent back to the list). */
  function back() {
    const page = router.shown.page, had = el.contains(document.activeElement);
    if (page && pages.spec(page.name)?.up?.(page.key) === true) return;
    router.back();
    if (had && !el.contains(document.activeElement)) bar.focus(router.shown.tab);
  }
  scope.listen(el, "click", (event) => {
    const target = event.target instanceof Element ? event.target : null;
    const hit = (/** @type {string} */ selector) => /** @type {HTMLElement | null} */ (target?.closest(selector) ?? null);
    const page = router.shown.page, act = hit("[data-stg-act]"), row = hit("[data-change]");
    if (hit("[data-stg-close]")) router.requestClose();
    else if (hit("[data-stg-full]")) { presence.full(!S.full); paint(); }
    else if (hit("[data-stg-back]")) back();
    else if (act && page) pages.spec(page.name)?.act?.(act.dataset.stgAct ?? "", act);
    else if (hit("[data-follow]")) { binding.changes?.toggleFollow(); paint(); }
    else if (row) {
      const path = row.dataset.change ?? "";
      viewer.open({ path, name: path.split("/").pop(), project: row.dataset.changeProject, rel: path }, row);
    }
    else if (hit("[data-go]")) openFromPanel(hit("[data-go]")?.dataset.go ?? "", event);
  });
  bindStageKeys({ el, scope, owns, find: () => !router.shown.page && router.shown.tab === "threads" && bodies.threads.find(), steps: [
    () => bar.menu.close({ focus: true }),
    () => { const page = router.shown.page; return !!page && pages.spec(page.name)?.escape?.(page.key) === true; },
    () => { if (!S.drill[router.shown.tab]) return false; back(); return true; },
    () => { if (!S.full) return false; presence.full(false); paint(); return true; },
    () => { router.requestClose(); return true; },
  ] });
  /** @type {HTMLElement} */ ($("#main")).appendChild(el);
  const width = createWidth({ el, S, coverSync: cover }, scope);
  if (kept.moved) persist();
  /** @param {string} destination @param {Event} [event] */
  function openFromPanel(destination, event) { if (destination) go(destination, event, router.show); }
  /** Every render: the panel follows the view; it closes where it has no place and comes back where it has. */
  function sync() {
    // before XO connects: a panel that was open is there at once, its spinner where its tab will be
    if (!ready()) { if (S.resume && place(view())) { S.resume = false; presence.open({ focus: false, settle: false }); } return; }
    if (!place(view())) { if (S.open) { S.resume = true; presence.close({ restore: false, quiet: true }); } }
    else if (S.resume) { S.resume = false; presence.open({ focus: false }); }
    if (!S.open) return;
    cover();
    width.apply();
    router.settle();
  }
  return facade({ S, el, slot, scope, view, place, frames, router, model, presence, pages, bar, bodies, binding, back, paint, sync,
    openFromPanel, names: (fn) => { nameOf = fn; } });
}

/** What the rest of the app calls on the panel. @param {StageParts} parts */
function facade({ S, el, slot, scope, view, place, frames, router, model, presence, pages, bar, bodies, binding, back, paint, sync,
  openFromPanel, names }) {
  /** The panel open on a tab of its own, after whatever it showed. @param {string} tab */
  function showTab(tab) {
    model.select(tab);
    if (S.open) router.settle(); else presence.open({ focus: false });
  }
  return {
    openFromPanel, sync, disposeLayout: scope.dispose,
    get isOpen() { return S.open; },
    open: () => presence.open(), close: presence.close, toggle: presence.toggle,
    /** The header's Threads: the panel open on its Threads list, its first thread focused, its tab glowing once. */
    threads() {
      const drilled = S.drill.threads;
      model.select("threads");
      if (drilled) router.closePage(drilled.name);
      showTab("threads");
      bodies.threads.top();
      bodies.threads.first()?.focus({ preventScroll: true });
      bar.flash("threads");
    },
    get isShell() { return router.shown.page?.name === "shell"; },
    shellOff: () => router.closeTab("shell"),
    page: pages.page, show: router.show, back, closePage: router.closePage, requestClose: router.requestClose,
    dropPages() { router.dropPages(); router.settle(); },
    /** The main view is about to change: the pages opened for the place it leaves close. */
    leave() { bar.menu.close(); router.dropPages(); },
    get slot() { return slot; },
    get pageShown() { const page = router.shown.page; return page ? { ...page } : null; },
    repaint: () => paint(),
    /** The shape changed: the tabs it keeps, at once. */
    reshape: () => router.settle(),
    /** A changed file's chip: the panel opens (if closed) on that file's diff; false when it can't. @param {string} path */
    showChange(path) {
      if (!frames().includes("changes") || !binding.changes?.head() || !binding.changes.select(path)) return false;
      showTab("changes");
      return true;
    },
    /** You sent the agent a message: following resumes. @param {string} v */
    resumeFollow(v) { binding.changes?.resume(v); },
    /** The file chosen in the panel's Changes for a view, while Changes shows. @param {string} v */
    chosen(v) { return S.open && router.shown.tab === "changes" ? binding.changes?.chosen(v) ?? null : null; },
    /** The app's theme switched: drawn diffs follow. */
    theme: binding.theme,
    /** The place's name, for a page's title (app.js knows the names). @param {(v: string) => string} fn */
    set names(fn) { names(fn); },
    /** Is this element inside the panel (so the app's Esc leaves it alone)? @param {Node | null} node */
    owns: (node) => !!(node && el.contains(node)),
    /** The one header button: opens the panel, or closes it. No dot: nothing blinks here. */
    button(v = view()) {
      if (!place(v)) return "";
      return `<button type="button" class="stg-btn${S.open ? " is-on" : ""}" data-stage-toggle aria-pressed="${S.open}" ` +
        `aria-controls="stage" aria-label="Panel: threads, changes and artifacts" title="Threads, Changes and Artifacts">` +
        `${ICON.panel}</button>`;
    },
  };
}
