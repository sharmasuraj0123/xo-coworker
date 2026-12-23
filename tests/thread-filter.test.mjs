import assert from "node:assert/strict";
import { createThreadGroups } from "../modules/threads/groups.js";
import { same } from "./lib/dom.mjs";
import { declarationsFor, valuesFor } from "./lib/css-snapshot.mjs";
import { threadStage } from "./lib/thread-stage.mjs";

const stopped = { id: "stopped", project: "p", state: "done", title: "Former design", summary: "kept a record", lastAt: 0 };
const row = { id: "thread", project: "p", state: "working", title: "Design proposal", summary: "the panel and rail", branch: "xo/thread-305201", lastAt: 1 };
const threads = [row, stopped];
const { panelThreads } = createThreadGroups({
  world: { state: { threads } }, D: { needItems: () => [] }, MAP: { agents: () => [{ go: "t:thread", doing: "Running checks", since: null }] },
  convProject: () => "p", askShort: () => "", threadMark: () => "Runtime mark", isBusy: (t) => t.id === "thread", isHeld: () => false,
});
const panel = await threadStage(panelThreads);
const { stage, press } = panel;
const search = stage.querySelector("[data-tg-q]"), filter = search.closest(".tg-q");
const rows = () => [...stage.querySelectorAll(".tg-box [data-go]")].map((button) => button.dataset.go);
function type(value) {
  search.value = value;
  search.dispatchEvent(new panel.window.Event("input", { bubbles: true }));
}
assert.equal(filter.hidden, false, "the Threads tab shows its filter over its list");
assert.equal(search.getAttribute("aria-keyshortcuts"), "/");
assert.equal(press(stage.querySelector('[data-go="t:thread"]'), "/"), true, "/ in the panel goes to the filter");
same(panel.document.activeElement, search);
for (const q of ["design checks", "305201", "rail panel"]) { type(q); assert.deepEqual(rows(), ["t:thread"], q); }
type("record");
assert.deepEqual(rows(), ["t:stopped"], "search includes folded rows");
type("no such thread");
assert.deepEqual(rows(), []);
stage.querySelector("[data-tg-clear]").click();
assert.equal(search.value, "");
type("checks");
assert.equal(press(search, "ArrowDown"), true);
same(panel.document.activeElement, stage.querySelector('[data-go="t:thread"]'));
assert.equal(press(panel.document.activeElement, "/"), true);
same(panel.document.activeElement, search);
assert.equal(press(search, "Escape"), true);
assert.equal(search.value, "", "Esc clears the filter's words first");
assert.equal(panel.panel.isOpen, true, "clearing the words leaves the panel open");
assert.equal(press(search, "Escape"), true);
assert.equal(panel.panel.isOpen, false, "Esc on an empty filter closes the panel");

const threadList = '.stage .stg-v[data-v="threads"]';
assert.ok(valuesFor(threadList, "scroll-snap-type").includes("y mandatory"), "the Threads list snaps to its rows");
assert.ok(valuesFor(".stage .tg-q", "scroll-snap-align").includes("start"));
const searchPadding = declarationsFor(threadList + ":has(>.tg-q:not([hidden]))", "scroll-padding-top");
assert.ok(searchPadding.some(({ value }) => value === "calc(var(--pe) + var(--h-ctl) + var(--s-2))"), "a row snaps under the sticky filter, not behind it");
