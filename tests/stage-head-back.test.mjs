import assert from "node:assert/strict";
import { dom, same } from "./lib/dom.mjs";

const { document, window } = await dom('<button id="outside">Outside the panel</button><div id="main"></div>');
globalThis.innerWidth = 1440;
const storage = new Map();
globalThis.localStorage = {
  getItem: (key) => storage.get(key) ?? null, setItem: (key, value) => storage.set(key, value), removeItem: (key) => storage.delete(key),
};
globalThis.matchMedia = () => Object.assign(document.createElement("span"), { matches: true });
globalThis.cancelAnimationFrame = clearTimeout;
window.HTMLElement.prototype.getAnimations = () => [];

const { createKernel } = await import("../core/kernel/index.js");
const { definePlaces } = await import("../shell/places.js");
const { createStage } = await import("../shell/panel/stage.js");

const { places } = createKernel({ warn() {}, log() {} });
definePlaces({ places });
const map = { agents: () => [], mode: "graph", setMode() {}, show() {}, hide() {} };
places.contribute("panel.frame", { id: "map", title: "Map", mount() {} }, "test");
places.contribute("panel.frame", {
  id: "changes", title: "Changes",
  mount: () => ({ paint: () => false, head: () => null, wide: false }),
}, "test");
places.contribute("panel.tab", { id: "files", label: "Files", icon: "folder", order: 40, tool: true, page: "files" }, "test");
places.contribute("panel.tab", { id: "runs", label: "Sub-agents", icon: "agent", order: 80, tool: true, page: "runs" }, "test");

let view = "p:one";
let shellView;
let filesClosed = 0;
let runsBack = 0;
let runsInside = true;
let threadControl;
let runsControl;
let threadTitle = "Thread";
const outside = document.getElementById("outside");
const panel = createStage({
  mapControls: () => map, files: { changes: () => [] }, viewer: {}, view: () => view,
  place: (id) => id.startsWith("p:"), go() {}, announce() {},
  at: () => ({ view }), places, shell: (on, host, where) => { if (on) shellView = where; },
});
panel.page("thread", {
  in: "threads", title: (key) => `${threadTitle} ${key}`,
  mount(host) { threadControl = document.createElement("button"); host.append(threadControl); },
  onShow(key, { focus }) { if (focus) threadControl.focus(); },
});
panel.page("files", { title: () => "Files", mount() {}, close: () => { filesClosed++; } });
panel.page("runs", {
  title: "Runs", backTo: () => runsInside ? "Sub-agents" : "",
  mount(host) { runsControl = document.createElement("button"); host.append(runsControl); },
  close() { outside.focus(); },
  up: () => { if (!runsInside) return false; runsBack++; return true; },
  escape: () => { runsBack++; return true; },
});
const title = () => document.querySelector(".stg-pt .stg-name")?.textContent ?? "";
const back = () => document.querySelector("[data-stg-back]");
const tab = (id) => document.querySelector(`.stg-tab[data-tab="${id}"]`);
const stage = document.querySelector("#stage");
const press = (target, key) => {
  const event = new window.Event("keydown", { bubbles: true, cancelable: true });
  event.key = key;
  target.dispatchEvent(event);
};

panel.open();
assert.equal(title(), "", "a tab's own body has no page row");
const width = () => document.documentElement.style.getPropertyValue("--sw");
assert.equal(width(), "576px");
press(stage.querySelector(".stg-grip"), "ArrowLeft");
assert.equal(width(), "592px");
assert.equal(storage.get("xo-stage-w2"), "592");

panel.show("thread", "one");
assert.equal(title(), "Thread one", "a thread opens inside Threads, under its page row");
assert.equal(stage.dataset.stgPage, "thread");
assert.equal(width(), "592px");
assert.equal(back().getAttribute("aria-label"), "Back to Threads");
assert.equal(back().title, "Back to Threads (Esc)");
panel.show("thread", "two");
assert.equal(title(), "Thread two");

panel.show("runs", "two");
assert.equal(title(), "Runs", "a page that is a tool's tab shows in that tab");
assert.equal(tab("runs")?.getAttribute("aria-selected"), "true");
assert.equal(back().getAttribute("aria-label"), "Back to Sub-agents");
back().click();
press(stage, "Escape");
assert.equal(runsBack, 2, "the page takes ← back and Esc for its own step first");
assert.equal(title(), "Runs");

panel.closePage("runs");
assert.equal(tab("runs"), null, "closing the page closes its tab");
assert.equal(title(), "Thread two", "the tab before it shows, with the thread still open inside");

panel.show("runs", "two");
runsInside = false;
panel.repaint();
assert.equal(back(), null, "no page row while the page has nowhere to go back to");
runsControl.focus();
panel.back();
assert.equal(tab("runs"), null, "← back out of a tool's own page closes its tab");
same(document.activeElement, tab("threads"), "focus that leaves the panel on ← back lands on the tab that shows");

stage.querySelector("[data-stg-add]").click();
stage.querySelector('.stg-mi[data-tool="shell"]').click();
assert.equal(shellView, "t:two", "Shell opens on the thread open in Threads");
assert.equal(tab("shell")?.getAttribute("aria-selected"), "true");
tab("threads").click();
assert.equal(title(), "Thread two");

threadTitle = "Renamed";
const backButton = back();
backButton.focus();
panel.repaint();
assert.equal(title(), "Renamed two", "the page row follows the page's title");
assert.equal(back().getAttribute("aria-label"), "Back to Threads");
same(document.activeElement, backButton, "repainting keeps focus on ← back");
back().click();
assert.equal(title(), "", "← back leaves the thread for the Threads list");
assert.equal(stage.dataset.stgPage, undefined);

panel.show("files", "one");
assert.equal(tab("files")?.getAttribute("aria-selected"), "true");
assert.equal(filesClosed, 0);
assert.equal(width(), "592px");
panel.leave();
assert.equal(filesClosed, 1, "leaving the place closes its pages");

panel.show("thread", "three");
view = "home";
panel.sync();
assert.equal(stage.hidden, true);
assert.equal(panel.button("home"), "");
assert.equal(panel.show("files"), false);
view = "p:two";
panel.sync();
assert.equal(stage.hidden, false);
assert.equal(width(), "592px");
assert.equal(title(), "");
assert.equal(back(), null);

panel.disposeLayout();
assert.equal(places.get("panel.page", "shell"), undefined);
assert.equal(stage.querySelectorAll(".stg-pg").length, 0, "retiring the Stage unmounts its pages");
console.log("stage page row and Back follow the visible page");
