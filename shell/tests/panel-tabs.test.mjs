// The panel's tabs: which tabs the bar shows and in what order, and which page shows in each, opened, drilled into and closed.
import assert from "node:assert/strict";
import { createTabModel } from "../panel/tabs/model.js";
import { createRouter } from "../panel/tabs/router.js";
import { dom } from "../../tests/lib/dom.mjs";

const { document } = await dom('<div id="views"></div><button id="tab-button">Tab</button>');
globalThis.document = document;

/** A fresh panel state. */
const state = (over = {}) => ({ open: true, full: false, returnTo: null, tab: "threads", tools: [], closed: [], drill: {}, keys: {}, ...over });

const TABS = [
  { id: "threads", label: "Threads", icon: "threads", order: 10 },
  { id: "changes", label: "Changes", icon: "diff", order: 20 },
  { id: "files", label: "Files", icon: "folder", order: 40, tool: true, page: "files" },
  { id: "runs", label: "Sub-agents", icon: "agent", order: 80, tool: true, page: "runs" },
  { id: "map", label: "Map", icon: "map", order: 50, tool: true },
];

/** @param {ReturnType<typeof state>} S @param {{ offered?: typeof TABS, looks?: (id: string) => object | null }} [options] */
function modelOf(S, { offered = TABS, looks = () => null } = {}) {
  let saves = 0;
  const model = createTabModel({ S, offered: () => offered, known: (id) => TABS.some((tab) => tab.id === id), page: looks,
    persist: () => { saves++; } });
  return { model, saves: () => saves };
}

// The model: the panel's own tabs, then the tools in the order they opened.
{
  const S = state();
  const { model, saves } = modelOf(S);
  assert.deepEqual(model.bar().map((tab) => tab.id), ["threads", "changes"], "only the panel's own tabs until a tool opens");
  assert.deepEqual(model.menu().map((tab) => tab.id), ["files", "runs", "map"], "+ lists every tool here");
  model.open("map");
  model.open("files");
  assert.deepEqual(model.bar().map((tab) => tab.id), ["threads", "changes", "map", "files"], "tools follow, in the order they opened");
  assert.equal(model.current(), "files", "a tool that opens shows");
  assert.equal(saves(), 2, "each open is kept");
  assert.equal(model.close("files"), "map", "closing the shown tool shows the tab before it");
  assert.ok(model.select("threads"));
  assert.equal(model.select("threads"), false, "selecting the shown tab changes nothing");
  assert.equal(model.close("map"), "threads", "closing a tool that isn't showing leaves the shown tab");
}
// Every tab closes: one of the panel's own leaves the bar, + lists it in its place, and it comes back there.
{
  const S = state({ tab: "changes" });
  const { model, saves } = modelOf(S);
  model.open("map");
  model.select("changes");
  assert.equal(model.close("changes"), "threads", "closing the panel's own tab that shows shows the tab before it");
  assert.deepEqual(S.closed, ["changes"], "and it's kept as closed");
  assert.deepEqual(model.bar().map((tab) => tab.id), ["threads", "map"]);
  assert.deepEqual(model.menu().map((tab) => tab.id), ["changes", "files", "runs", "map"], "+ lists it before the tools, in its order");
  assert.equal(model.isOpen("changes"), false, "+ shows no check on it");
  model.open("changes");
  assert.deepEqual(model.bar().map((tab) => tab.id), ["threads", "changes", "map"], "picked from +, it comes back to its place");
  assert.deepEqual([S.closed, S.tools, model.current()], [[], ["map"], "changes"], "it shows, and isn't opened as a tool");
  assert.equal(model.close("changes"), "threads");
  assert.ok(model.select("changes"), "showing a closed tab (a changed file's chip, the header's Threads) brings it back");
  assert.deepEqual(S.closed, []);
  assert.equal(saves(), 6, "each close and each return is kept");
}
{
  const S = state({ closed: ["threads", "changes"] });
  const { model } = modelOf(S);
  assert.deepEqual(model.bar().map((tab) => tab.id), ["threads"], "where every tab here was closed, the first of the panel's own shows");
  assert.equal(model.close("threads"), null, "it is already closed");
  assert.equal(model.has("threads"), true, "but the bar has it");
}
{
  const S = state({ tab: "runs", tools: ["runs"] });
  const { model } = modelOf(S, { offered: TABS.filter((tab) => tab.id !== "runs") });
  assert.deepEqual(model.bar().map((tab) => tab.id), ["threads", "changes"], "a tool this place doesn't offer leaves the bar");
  assert.equal(model.current(), "threads", "and the first tab shows instead");
}
{
  const S = state({ tab: "notes", tools: ["notes"] });
  const { model } = modelOf(S, { looks: (id) => id === "notes" ? { label: "Notes", icon: "app-badge" } : null });
  assert.deepEqual(model.bar().at(-1), { id: "notes", label: "Notes", icon: "app-badge", tool: true }, "an app's page opens as a tab of its own");
  assert.equal(model.current(), "notes");
}

/** A router over fake pages, with every call it makes kept. */
function routerOf(S, { specs = {}, opens = {}, offered = TABS } = {}) {
  const host = /** @type {HTMLElement} */ (document.querySelector("#views"));
  host.replaceChildren();
  const bodies = new Map(), boxes = new Map(), calls = [], refocused = [];
  /** @param {Map<string, HTMLElement>} into @param {string} id */
  const node = (into, id) => {
    if (!into.has(id)) { const made = document.createElement("div"); made.dataset.id = id; host.append(made); into.set(id, made); }
    return into.get(id);
  };
  const live = new Set();
  const pages = {
    live,
    spec: (name) => specs[name],
    box: (name) => node(boxes, name),
    enter: (page) => { live.add(page.name); calls.push(`enter ${page.name}:${page.key}`); },
    leave: (page) => { calls.push(`leave ${page.name}`); },
    shut: (page) => { live.delete(page.name); calls.push(`shut ${page.name}`); },
    slide: (_box, way, done) => { calls.push(`slide ${way}`); done(); },
    focus: (page) => { calls.push(`focus ${page.name}`); },
  };
  const { model } = modelOf(S, { offered });
  const entry = (id) => offered.find((tab) => tab.id === id);
  let router;
  const tabs = {
    body: (id) => node(bodies, id), page: (id) => entry(id)?.page ?? null, of: (name) => offered.find((tab) => tab.page === name)?.id ?? null,
    known: (id) => !!entry(id), tool: (id) => !!entry(id)?.tool,
    open: (id) => { if (!opens[id]) return false; opens[id](router); return true; },
  };
  router = createRouter({ S, model, pages, host, scope: { signal: new AbortController().signal }, tabs,
    placeless: () => false, reveal: () => { S.open = true; calls.push("reveal"); }, close: () => { S.open = false; calls.push("close"); },
    changed: () => {}, refocus: (tab) => { refocused.push(tab); } });
  return { router, model, calls, refocused, boxes, bodies, host };
}

// A page inside a tab: it drills in under a back, and back goes to the tab.
{
  const S = state();
  const { router, calls, boxes, bodies } = routerOf(S, { specs: { thread: { in: "threads" }, files: {} } });
  router.settle();
  assert.ok(router.show("thread", "t1"));
  assert.deepEqual(S.drill, { threads: { name: "thread", key: "t1" } }, "the thread opens inside Threads");
  assert.equal(S.tab, "threads");
  assert.deepEqual(calls, ["enter thread:t1", "slide in"], "it slides in over its tab");
  assert.equal(boxes.get("thread").hidden, false);
  assert.equal(bodies.get("threads").hidden, true, "the tab's own body is under it");
  router.back();
  assert.deepEqual(S.drill, {}, "back leaves the page");
  assert.deepEqual(calls.slice(2), ["shut thread", "slide out"]);
  assert.equal(bodies.get("threads").hidden, false, "and the tab's body shows again");
  router.back();
  assert.equal(S.tab, "threads", "back on a tab of the panel's own does nothing");
  router.closeTab("threads");
  assert.deepEqual([S.closed, S.tab], [["threads"], "changes"], "its × closes it, and the next tab shows");
}
// A tab of the panel's own that is a page: back leaves it open, and its × closes it with its page.
{
  const S = state();
  const owned = { ...TABS[2], tool: false };
  const { router, model, calls } = routerOf(S, { specs: { files: {} }, offered: [TABS[0], TABS[1], owned] });
  router.show("files", "src");
  assert.deepEqual([S.tab, S.tools], ["files", []], "the page shows in its own tab, not as a tool");
  router.back();
  assert.equal(model.current(), "files", "back on it leaves it open");
  router.closeTab("files");
  assert.deepEqual([S.closed, calls.at(-1)], [["files"], "shut files"], "its × closes the tab and its page");
}
// A page inside a tool that isn't open opens the tool first.
{
  const S = state();
  const { router, model } = routerOf(S, { specs: { run: { in: "runs" }, runs: {} } });
  router.show("run", "r1");
  assert.deepEqual(S.tools, ["runs"], "the tool opens as a tab");
  assert.equal(model.current(), "runs");
  assert.deepEqual(S.drill, { runs: { name: "run", key: "r1" } });
  router.back();
  assert.deepEqual(S.tools, ["runs"], "back from the page leaves the tool's tab open");
  router.back();
  assert.deepEqual(S.tools, [], "back on a tool's own page closes its tab");
  assert.equal(S.tab, "changes", "and the tab before it shows");
}
// A page that is a tab: show opens it with its key; a closed panel opens first.
{
  const S = state({ open: false });
  const { router, calls } = routerOf(S, { specs: { files: {} } });
  router.show("files", "src", { focus: true });
  assert.deepEqual(S.keys, { files: "src" });
  assert.deepEqual(calls, ["reveal", "enter files:src", "focus files"], "the panel opens, then the page enters and takes focus");
  assert.equal(router.show("nowhere"), false, "a page nobody contributes doesn't show");
}
// A tab that opens its page its own way: settle leaves the opening to it.
{
  const S = state({ tab: "runs", tools: ["runs"] });
  const opens = { runs: (router) => router.show("runs", "s1") };
  const { router, calls } = routerOf(S, { specs: { runs: {} }, opens });
  router.settle();
  assert.deepEqual(calls, ["enter runs:s1"], "the tab's hook opens the page, once");
  assert.deepEqual(S.keys, { runs: "s1" });
}
{
  const S = state({ tab: "runs", tools: ["runs"] });
  const { router, calls, bodies } = routerOf(S, { specs: { runs: {} }, opens: { runs: () => {} } });
  router.settle();
  assert.deepEqual(calls, [], "a hook that opens nothing leaves the page closed");
  assert.equal(bodies.get("runs").hidden, false, "and the tab's own body shows");
}
// Focus doesn't drop to the page when what held it goes out of sight.
{
  const S = state({ tab: "files", tools: ["files"] });
  const { router, refocused, boxes } = routerOf(S, { specs: { files: {} } });
  router.settle();
  const inside = document.createElement("button");
  boxes.get("files").append(inside);
  inside.focus();
  router.closeTab("files");
  assert.deepEqual(refocused, ["changes"], "focus goes to the tab that shows now");
  router.show("files", "a");
  document.querySelector("#tab-button").focus();
  router.closeTab("files");
  assert.deepEqual(refocused, ["changes"], "focus outside the page stays where it is");
}
// Every page closes before the panel does, unless one says it can't yet.
{
  const S = state();
  let canClose = false;
  const { router, calls } = routerOf(S, { specs: { files: { canClose: () => canClose } } });
  router.show("files", "a");
  assert.equal(await router.requestClose(), false, "a page that can't close yet keeps the panel open");
  assert.equal(S.open, true);
  canClose = true;
  assert.equal(await router.requestClose(), true);
  assert.equal(calls.at(-1), "close");
}
