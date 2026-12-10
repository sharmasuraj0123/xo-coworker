// @ts-check

import assert from "node:assert/strict";
import { createAutomationsStore, UNDO_MS } from "../store.js";
import { commandJob, fakeApi, fakeTimers, job } from "./fakes.mjs";

const settle = () => new Promise((resolve) => setTimeout(resolve, 0));
let passed = 0;
/** @param {string} name @param {() => Promise<void>} fn */
const t = async (name, fn) => {
  try { await fn(); passed++; console.log("  ok  " + name); } catch (e) { console.error("  FAIL " + name + "\n" + e); process.exitCode = 1; }
};

/** @param {Record<string, unknown>[]} jobs */
async function setup(jobs = [job(), job({ id: "j2", name: "Nightly" })]) {
  const fake = fakeApi(jobs), timers = fakeTimers(), errors = /** @type {unknown[]} */ ([]);
  const store = createAutomationsStore({ api: fake.api, report: (e) => { errors.push(e); }, timeout: timers.timeout, now: () => 1000 });
  await store.refresh();
  return { store, timers, errors, ...fake };
}

await t("a delete waits for its undo to run out, and an undo keeps it", async () => {
  const { store, timers, calls } = await setup();
  store.removeLater("j1");
  assert.equal(store.state.deleting.get("j1"), 1000 + UNDO_MS);
  assert.equal(timers.size, 1);
  store.undoRemove("j1");
  assert.equal(timers.size, 0, "the undo cancels the timer");
  assert.equal(store.state.deleting.size, 0);
  timers.fire();
  await settle();
  assert.ok(!calls.some((c) => c.name === "deleteSchedule"), "nothing was deleted");
  assert.equal(store.state.list.length, 2);
});

await t("once the undo runs out the job is deleted for real and leaves the list", async () => {
  const { store, timers, calls } = await setup();
  store.removeLater("j1");
  timers.fire();
  await settle();
  assert.deepEqual(calls.filter((c) => c.name === "deleteSchedule").map((c) => c.args[0]), ["j1"]);
  assert.deepEqual(store.state.list.map((a) => a.id), ["j2"]);
  assert.equal(store.state.deleting.size, 0);
});

await t("a delete that fails keeps the automation and reports why", async () => {
  const { store, timers, errors, failDeletes } = await setup();
  failDeletes();
  store.removeLater("j1");
  timers.fire();
  await settle();
  assert.deepEqual(store.state.list.map((a) => a.id), ["j1", "j2"]);
  assert.equal(store.state.deleting.size, 0, "it shows again");
  assert.equal(errors.length, 1);
});

await t("closing the app deletes what was waiting for its undo", async () => {
  const { store, timers, calls } = await setup();
  store.removeLater("j2");
  store.dispose();
  await settle();
  assert.equal(timers.size, 0);
  assert.deepEqual(calls.filter((c) => c.name === "deleteSchedule").map((c) => c.args[0]), ["j2"]);
});

await t("turning one off sends its whole definition back, only enabled changed", async () => {
  const { store, calls } = await setup();
  const a = store.find("j1");
  assert.ok(a);
  await store.setOn(a, false);
  const put = calls.find((c) => c.name === "updateSchedule");
  assert.deepEqual(put?.args, ["j1", { kind: "agent", name: "Morning check", description: "Checks", chat: "chat_a", prompt: "Look",
    agent: "claude", model: "opus", effort: "high", every_seconds: 86400, first_run_at: "2026-11-20T09:00:00+00:00", enabled: false,
    persona: null, icon: null }]);
  assert.equal(store.find("j1")?.on, false);
  assert.equal(store.find("j1")?.offReason, "Turned off by you");
});

await t("turning one off or on keeps how it tells you and what a failure does", async () => {
  const { store, calls } = await setup([job({ notify: "always", on_failure: "silent" })]);
  for (const on of [false, true]) {
    const a = store.find("j1");
    assert.ok(a);
    await store.setOn(a, on);
    const put = /** @type {Record<string, unknown>} */ (calls.filter((c) => c.name === "updateSchedule").at(-1)?.args[1]);
    assert.deepEqual([put.enabled, put.notify, put.on_failure], [on, "always", "silent"]);
  }
});

await t("a calendar job keeps its rule, without an interval or a start, and the list asks for a fortnight", async () => {
  const rule = { days: "weekdays", time: "09:00", tz: "Asia/Kolkata" };
  const { store, calls } = await setup([job({ every_seconds: null, first_run_at: null, schedule: rule, persona: { name: "triage", level: "project" },
    icon: "sunrise" })]);
  assert.deepEqual(calls.find((c) => c.name === "schedules")?.args, [14]);
  const a = store.find("j1");
  assert.ok(a);
  await store.setOn(a, false);
  const body = /** @type {Record<string, unknown>} */ (calls.find((c) => c.name === "updateSchedule")?.args[1]);
  assert.deepEqual([body.schedule, body.every_seconds, body.first_run_at], [rule, null, null]);
  assert.deepEqual([body.persona, body.icon], [{ name: "triage", level: "project" }, "sunrise"], "its agent and icon stay");
});

await t("run now shows it running from XO Space's answer", async () => {
  const { store } = await setup();
  const a = store.find("j2");
  assert.ok(a);
  await store.runNow(a);
  assert.equal(store.find("j2")?.running, true);
});

await t("while XO Space turns one off, its switch already shows off, and back if it can't", async () => {
  const { store, api } = await setup();
  const a = store.find("j2");
  assert.ok(a);
  const { promise, reject } = Promise.withResolvers();
  Object.assign(api, { updateSchedule: () => promise });
  const turning = store.setOn(a, false);
  assert.equal(store.state.turning.get("j2"), false, "it shows where it's going");
  reject(new Error("down"));
  await turning.catch(() => {});
  assert.equal(store.state.turning.has("j2"), false, "and where it is once XO Space has answered");
  assert.equal(store.find("j2")?.on, true);
});

await t("a list that can't be read says so, and keeps what it had", async () => {
  const { store, api, errors } = await setup();
  Object.assign(api, { schedules: async () => { throw new Error("down"); } });
  await store.refresh();
  assert.equal(store.state.failed, true);
  assert.equal(store.state.list.length, 2);
  assert.equal(errors.length, 1);
});

await t("turning a command job off sends its own definition back, its command as XO Space keeps it", async () => {
  const command = { argv: ["tar", "-czf", "/tmp/b.tgz", "data"], timeout: 300, cwd: "/srv", env: { MODE: "fast" } };
  const { store, calls } = await setup([commandJob({ project_id: "alpha", command })]);
  const a = store.find("c1");
  assert.ok(a);
  await store.setOn(a, false);
  assert.deepEqual(calls.find((c) => c.name === "updateSchedule")?.args, ["c1", { name: "Back up", description: null, project_id: "alpha",
    command, every_seconds: 86400, first_run_at: "2026-11-20T16:00:00+00:00", enabled: false }]);
  assert.equal(store.find("c1")?.on, false);
});

await t("a command run by hand is read again until it has finished, so its result shows", async () => {
  const jobs = [commandJob()];
  const { store, timers, calls } = await setup(jobs);
  const a = store.find("c1");
  assert.ok(a);
  await store.runNow(a);
  assert.equal(store.find("c1")?.running, true);
  assert.equal(timers.size, 1);
  jobs[0] = commandJob({ running: true });
  timers.fire();
  await settle();
  assert.equal(timers.size, 1, "still running: it looks again");
  jobs[0] = commandJob({ last_result: { started_at: "2026-11-26T08:00:00Z", finished_at: "2026-11-26T08:00:01Z", trigger: "manual",
    status: "failed", returncode: 2, duration_seconds: 1, output_tail: "boom" } });
  timers.fire();
  await settle();
  assert.equal(timers.size, 0, "done: it stops looking");
  assert.equal(calls.filter((c) => c.name === "schedule").length, 2);
  assert.deepEqual([store.find("c1")?.running, store.find("c1")?.last?.exit], [false, 2]);
});

await t("an agent run by hand isn't polled, and closing the app stops a command's polling", async () => {
  const { store, timers } = await setup([job(), commandJob()]);
  const agent = store.find("j1"), command = store.find("c1");
  assert.ok(agent && command);
  await store.runNow(agent);
  assert.equal(timers.size, 0);
  await store.runNow(command);
  assert.equal(timers.size, 1);
  store.dispose();
  assert.equal(timers.size, 0);
});

console.log(`\n${passed} passed`);
