// @ts-check
import assert from "node:assert/strict";
import { test } from "node:test";
import { createThreadGroups } from "../groups.js";

const needs = [{ t: { id: "ask" }, admitted: true, group: "now" }];
const threads = [
  { id: "mine", project: "workspace", state: "done" },
  { id: "run", project: "app", state: "working", busy: true },
  { id: "ask", project: "site", state: "working" },
  { id: "idle", project: "app", state: "working" },
  { id: "over", project: "site", state: "done" },
  { id: "here", project: "app", state: "working", busy: true },
].map((thread, i) => ({ ...thread, title: thread.id, lastAt: Date.UTC(2026, 11, 21, i) }));
const { panelThreads } = createThreadGroups({
  world: { state: { threads } }, D: { needItems: () => needs },
  MAP: { agents: () => [{ go: "t:run", doing: "Running a command", since: 1 }, { go: "t:here", doing: "Editing", since: 2 }] },
  convProject: (v) => (v === "ws" ? "workspace" : v.startsWith("p:") ? v.slice(2) : null),
  PROJ: (id) => ({ app: "App", site: "Site" })[id] ?? id,
  askShort: () => "Approve the deploy", threadMark: () => "", isBusy: (t) => !!t.busy, isHeld: () => false,
});
/** @param {string} v */
const rows = (v) => panelThreads(v).map(({ k, rows: list }) => [k, list.map((r) => `${r.go} ${r.sub}`)]);

test("the Workspace chat lists every project's running threads, each named by its project, beside its own", () => {
  assert.deepEqual(rows("ws"), [
    ["needs", ["t:ask Site · Approve the deploy"]],
    ["working", ["t:here App · Editing", "t:run App · Running a command"]],
    ["done", ["t:mine Done"]],
  ]);
});

test("a project's chat still lists only its own threads, waiting and done included", () => {
  assert.deepEqual(rows("p:app"), [
    ["working", ["t:here Editing", "t:run Running a command"]],
    ["waiting", ["t:idle Waiting"]],
  ]);
});
