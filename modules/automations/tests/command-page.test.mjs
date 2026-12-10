// @ts-check

import assert from "node:assert/strict";
import { dom, settle } from "../../../tests/lib/dom.mjs";
import { commandJob, fakeApi, fakePersonaApi, fakeTimers, job } from "./fakes.mjs";

const { window, document } = await dom(`<section id="auto"></section>`);
const { createAutomationsStore } = await import("../store.js");
const { createAutomationsPage } = await import("../page.js");
const { createSide } = await import("../side.js");
const { createAgentSide } = await import("../agent-side.js");
const { createAgentList } = await import("../agent-list.js");
const { createPersonasStore } = await import("../personas.js");

const now = () => Date.parse("2026-11-26T08:00:00Z");
const ran = (/** @type {string} */ at, /** @type {Record<string, unknown>} */ over) => ({ ts: at, type: "job.run", job_id: "c1", started_at: at,
  finished_at: at, trigger: "schedule", status: "ok", returncode: 0, duration_seconds: 4.2, output_tail: "", ...over });
const jobs = [job(), commandJob({ project_id: "alpha", last_result: ran("2026-11-25T16:00:00Z", { output_tail: "12 files" }) })];
const fake = fakeApi(jobs, { c1: [ran("2026-11-25T16:00:00Z", { output_tail: "12 files" }),
  ran("2026-11-24T16:00:00Z", { status: "failed", returncode: 2, duration_seconds: 0.4, output_tail: "tar: data: No such file" })] });
const timers = fakeTimers();
const store = createAutomationsStore({ api: fake.api, report() {}, timeout: timers.timeout, now });
const projects = () => [{ chat: "chat_a", name: "Alpha", id: "alpha" }];
/** @type {string[]} */
const said = [];
const deps = { projectName: () => "Alpha", projects, here: () => projects()[0], failed() {}, now,
  announce: (/** @type {string} */ w) => { said.push(w); } };
const personas = createPersonasStore({ api: fakePersonaApi({}).api, report() {} });
const page = createAutomationsPage({ ...deps, store,
  side: (hooks) => createSide({ ...deps, ...hooks, store, where: "page", openThread() {} }),
  agentSide: (hooks) => createAgentSide({ ...deps, ...hooks, personas, find: personas.find, openThread() {}, openFile() {}, where: "page",
    project: () => "" }),
  agentList: (hooks) => createAgentList({ ...deps, personas, ...hooks }) });
const host = /** @type {HTMLElement} */ (document.getElementById("auto"));
page.mount(host);
page.render();
await settle();

let passed = 0;
/** @param {string} name @param {() => Promise<void> | void} fn */
const t = async (name, fn) => {
  try { await fn(); passed++; console.log("  ok  " + name); } catch (e) { console.error("  FAIL " + name + "\n" + e); process.exitCode = 1; }
};
/** @param {string} selector */
const click = async (selector) => {
  const el = host.querySelector(selector);
  assert.ok(el, `nothing matches ${selector}`);
  el.dispatchEvent(new window.Event("click", { bubbles: true }));
  await settle();
};
const aside = () => /** @type {HTMLElement} */ (host.querySelector(".au-side"));
const submit = async () => {
  aside().querySelector("form[data-au-form]")?.dispatchEvent(new window.Event("submit", { bubbles: true, cancelable: true }));
  await settle();
};
/** @param {string} name @param {string} value */
const type = (name, value) => {
  const el = aside().querySelector(`[name="${name}"]`);
  assert.ok(el instanceof window.HTMLInputElement || el instanceof window.HTMLTextAreaElement, name);
  el.value = value;
};

await t("New › A command opens its form beside the list; it says what's wrong before sending, then saves and shows it", async () => {
  await click('[data-au-act="new"]');
  await click('[data-au-act="new-command"]');
  assert.equal(aside().hidden, false);
  assert.ok(aside().querySelector('form[data-au-form] textarea[name="line"].au-code'), "the command, in monospace");
  assert.ok(aside().querySelector('input[name="cwd"]'), "its working folder");
  await submit();
  assert.equal(aside().querySelector(".au-problem")?.textContent, "Write the command to run.");
  type("line", "npm audit | tee out.txt");
  await submit();
  assert.match(aside().querySelector(".au-problem")?.textContent ?? "", /without a shell, so \| can't be used/);
  assert.ok(!fake.calls.some((c) => c.name === "createSchedule"), "nothing is sent while something's wrong");
  type("line", "npm audit");
  type("name", "Audit");
  await click('.au-side [data-au-act="cmd-on"]');
  assert.equal(aside().querySelector('[data-au-act="cmd-on"]')?.getAttribute("aria-checked"), "false", "it can be saved off");
  await submit();
  const body = /** @type {Record<string, unknown>} */ (fake.calls.find((c) => c.name === "createSchedule")?.args[0]);
  assert.deepEqual([body.kind, body.name, body.command, body.every_seconds, body.enabled],
    ["command", "Audit", { command: "npm audit", timeout: 300 }, 86400, false]);
  assert.equal(aside().querySelector("#au-det-h")?.textContent, "Audit", "it shows what was made");
  assert.ok(said.includes("Audit saved"));
  page.escape();
});

await t("a command job's detail: its command in monospace, then its runs with their result, time and output", async () => {
  await click('[data-au-act="open"][data-au-id="c1"]');
  const side = aside();
  assert.equal(side.querySelector("pre.au-cmd")?.textContent, "tar -czf /tmp/backup.tgz data");
  assert.deepEqual([...side.querySelectorAll(".au-kv li b")].map((b) => b.textContent), ["XO Space's own folder", "5 min", "Alpha"]);
  assert.deepEqual([...side.querySelectorAll(".au-acts .btn")].map((b) => b.textContent), ["Run now", "Edit", "Delete"]);
  assert.deepEqual([...side.querySelectorAll(".au-runs .au-run b")].map((b) => b.textContent), ["Done", "Failed · exit 2"]);
  assert.match(side.querySelector(".au-runs li:first-child time")?.textContent ?? "", / · 4 s$/, "how long it took");
  assert.equal(side.querySelector("pre.au-out")?.textContent, "12 files", "the newest run's output shows");
  await click('.au-side .au-runs li:nth-child(2) [data-au-act="output"]');
  assert.deepEqual([...side.querySelectorAll("pre.au-out")].map((p) => p.textContent), ["tar: data: No such file"], "another run's, picked");
  await click('.au-side .au-runs li:nth-child(2) [data-au-act="output"]');
  assert.equal(side.querySelector("pre.au-out"), null, "and folded away again");
});

await t("Run now starts it, shows it running, and reads its runs again once it has finished", async () => {
  await click('.au-side .au-acts [data-au-act="run"]');
  assert.ok(fake.calls.some((c) => c.name === "runSchedule" && c.args[0] === "c1"));
  assert.equal(aside().querySelector('.au-acts [data-au-act="run"]')?.textContent, "Running…");
  const reads = fake.calls.filter((c) => c.name === "scheduleRuns").length;
  jobs[1] = commandJob({ project_id: "alpha", last_result: ran("2026-11-26T08:00:00Z", { trigger: "manual" }) });
  timers.fire();
  await settle();
  assert.equal(aside().querySelector('.au-acts [data-au-act="run"]')?.textContent, "Run now");
  assert.equal(fake.calls.filter((c) => c.name === "scheduleRuns").length, reads + 1, "its new run is read");
});

await t("Edit opens its form with what it has, and Save sends it back as XO Space keeps it", async () => {
  await click('.au-side .au-acts [data-au-act="edit"]');
  assert.equal(/** @type {HTMLTextAreaElement} */ (aside().querySelector('[name="line"]')).value, "tar -czf /tmp/backup.tgz data");
  type("cwd", "/srv/space");
  await submit();
  const put = fake.calls.findLast((c) => c.name === "updateSchedule");
  assert.ok(put);
  const [id, body] = /** @type {[string, Record<string, unknown>]} */ (put.args);
  assert.equal(id, "c1");
  assert.deepEqual(body.command, { argv: ["tar", "-czf", "/tmp/backup.tgz", "data"], timeout: 300, cwd: "/srv/space" });
  assert.equal(body.project_id, "alpha", "its project stays");
  assert.equal(aside().querySelector("#au-det-h")?.textContent, "Back up");
});

await t("Delete asks first; Keep it keeps it, Delete leaves an Undo in the list", async () => {
  await click('.au-side .au-acts [data-au-act="delete"]');
  assert.ok(aside().querySelector(".au-confirm"), "it asks");
  assert.match(aside().querySelector(".au-confirm .wt-q")?.textContent ?? "", /^Delete "Back up"\? It stops running, and you can undo/);
  await click('.au-side [data-au-act="keep"]');
  assert.equal(aside().querySelector(".au-confirm"), null);
  await click('.au-side .au-acts [data-au-act="delete"]');
  await click('.au-side [data-au-act="delete-now"]');
  assert.equal(aside().hidden, true, "it closes");
  assert.ok(host.querySelector('.au-gone [data-au-act="undo"][data-au-id="c1"]'));
  assert.ok(!fake.calls.some((c) => c.name === "deleteSchedule"), "deleted only once the undo has run out");
});

page.dispose();
console.log(`\n${passed} passed`);
