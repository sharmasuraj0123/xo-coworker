// Health checks run on request, list the checks that need a look first, fold the fine ones and move a leftover aside.
import assert from "node:assert/strict";
import { createScope } from "../../../core/kernel/scope.js";
import { deferred, dom, settle } from "../../../tests/lib/dom.mjs";
import { mountHealth } from "../health.js";

const leftover = {
  id: "runtime.leftover", key: "runtime.leftover:k1", level: "WARN", subject: "k1", path: "~/state/projects/k1",
  observed: "No project uses this data.", why_it_matters: "", details: {}, problem_key: "leftover:k1",
  title: "Runtime data that no project uses", consequence: "It takes 1.2 MB and is never read.",
  action: { kind: "move_runtime_leftover_aside" },
};
const recent = { ...leftover, key: "runtime.leftover:k2", subject: "k2", problem_key: "leftover:k2", action: undefined };
const report = (runtime = [leftover, recent]) => ({
  schema: 1, checked_at: "2026-12-10T10:41:00Z", duration_ms: 40, level: "ERROR",
  summary: {}, finding_counts: {}, roots: { state: "~/state", projects: "~/projects" },
  checks: [
    { id: "roots", level: "OK", findings: [] },
    { id: "read", level: "OK", findings: [{ ...leftover, id: "read.recent", level: "OK", subject: "a.json", action: undefined }] },
    { id: "runtime", level: runtime.length ? "WARN" : "OK", findings: runtime },
    { id: "relay", level: "ERROR", findings: [], error: "OSError: no route" },
    { id: "disk", level: "FAIL", findings: [{ ...leftover, id: "disk.low_space", level: "FAIL", subject: "state root",
      title: "The disk holding the state folder is nearly full", action: undefined }] },
  ],
  coverage: { complete: true },
});
const fail = (status, code, message) => Response.json({ detail: { code, message } }, { status });

async function setup() {
  const { document } = await dom('<section id="health"></section>');
  const root = document.querySelector("#health");
  const calls = [];
  const next = { report: () => Response.json(report()), move: () => Response.json({ moved: true, key: "k1", to: "~/state/quarantine/k1-1" }) };
  globalThis.fetch = async (url, options) => {
    const { pathname } = new URL(url, "http://local/");
    calls.push([options?.method ?? "GET", pathname, options?.body]);
    if (pathname === "/api/doctor") return next.report();
    if (pathname === "/api/doctor/runtime-leftovers/k1/move-aside") return next.move();
    throw new Error(`Unexpected request ${pathname}`);
  };
  const scope = createScope();
  scope.effect(() => mountHealth(root, scope).dispose);
  /** @param {Element} box */
  const rowsIn = (box) => [...box.children].filter((row) => row.matches("div.set-check")).map((row) => [
    row.querySelector(".set-mark").getAttribute("aria-label"), row.querySelector("b").textContent, row.querySelector(".set-l span").textContent,
  ]);
  const rows = () => rowsIn(root);
  const fold = () => root.querySelector("details");
  async function click(selector) {
    const button = root.querySelector(selector);
    button.focus();
    button.click();
    await settle();
  }
  return { root, calls, next, scope, rows, rowsIn, fold, click, document };
}

{
  const s = await setup();
  assert.deepEqual(s.calls, [], "checks run only on request");
  assert.deepEqual(s.rows(), [["Not checked", "Not checked yet", "Folders, runtimes, disk and leftovers from old runs."]]);
  await s.click('[data-health="run"]');
  assert.deepEqual(s.calls.map(([method, path]) => `${method} ${path}`), ["GET /api/doctor"]);
  const rows = s.rows();
  assert.equal(rows[0][1], "2 of 5 fine, 3 to look at");
  assert.match(rows[0][2], /^Checked \S/);
  assert.deepEqual(rows.slice(1), [
    ["Failing", "Disk", "The disk holding the state folder is nearly full"],
    ["To look at", "Old runtime files", "Runtime data that no project uses · 1 more"],
    ["To look at", "Runtime data that no project uses", "It takes 1.2 MB and is never read."],
    ["Couldn’t run", "Sharing", "This check couldn’t run: OSError: no route"],
  ], "the checks that need a look come first, each leftover under its check");
  assert.equal(s.fold().querySelector("summary").textContent.trim(), "2 more checks are fine");
  assert.equal(s.fold().hasAttribute("open"), false, "the fine checks start folded");
  assert.deepEqual(s.rowsIn(s.fold()), [
    ["Fine", "Folders", "No problems found."],
    ["Fine", "Saved files", "No problems found."],
  ]);
  assert.deepEqual([...s.root.querySelectorAll("[data-move]")].map((b) => b.getAttribute("data-move")), ["k1"],
    "only a leftover that offers the action can be moved");
  assert.match(s.root.textContent, /dated folder instead of deleting/);

  s.fold().setAttribute("open", "");
  s.next.report = () => Response.json(report([recent]));
  await s.click('[data-move="k1"]');
  const [method, path, body] = s.calls[1];
  assert.equal(`${method} ${path}`, "POST /api/doctor/runtime-leftovers/k1/move-aside");
  assert.equal(body, "{}");
  assert.equal(s.calls[2][1], "/api/doctor", "the checks run again after a move");
  assert.equal(s.root.querySelector("[data-move]"), null);
  assert.match(s.root.textContent, /Moved to ~\/state\/quarantine\/k1-1/);
  assert.equal(s.fold().hasAttribute("open"), true, "an open fold stays open when the checks are drawn again");
  assert.ok(s.document.activeElement === s.root.querySelector('[data-health="run"]'), "focus stays on the page");
  s.scope.dispose();
}

{
  const s = await setup();
  await s.click('[data-health="run"]');
  s.next.move = () => fail(409, "doctor_too_recent", "This folder was written to in the last 10 minutes. Try again later.");
  await s.click('[data-move="k1"]');
  assert.match(s.root.querySelector(".set-err").textContent, /last 10 minutes/);
  assert.equal(s.calls.length, 2, "a refused move doesn't run the checks again");
  assert.ok(s.root.querySelector('[data-move="k1"]'));
  s.scope.dispose();
}

{
  const s = await setup();
  const answer = deferred();
  s.next.report = () => answer.promise;
  await s.click('[data-health="run"]');
  assert.equal(s.root.querySelector('[data-health="run"]').getAttribute("aria-busy"), "true");
  await s.click('[data-health="run"]');
  assert.equal(s.calls.length, 1, "a run in progress can't start another");
  answer.resolve(fail(503, "doctor_timeout", "The checks are taking too long."));
  await settle();
  assert.match(s.root.querySelector(".set-err").textContent, /taking too long/);
  assert.equal(s.root.querySelector('[data-health="run"]').getAttribute("aria-disabled"), "false");
  s.scope.dispose();
}
