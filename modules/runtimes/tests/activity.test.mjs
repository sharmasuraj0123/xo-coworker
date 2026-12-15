// Settings › Runtimes › Activity collection: the switch and the choice save only their own field, and each runtime's folder says what's read.
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { createScope } from "../../../core/kernel/scope.js";
import { createActivity } from "../activity.js";
import { dom, settle } from "../../../tests/lib/dom.mjs";

const config = JSON.parse(readFileSync(new URL("../../../core/platform/tests/fixtures/runtime-config.json", import.meta.url), "utf8"));
let passed = 0;
const t = async (name, fn) => {
  try { await fn(); passed++; console.log("  ok  " + name); } catch (e) { console.error("  FAIL " + name + "\n" + e.stack); process.exitCode = 1; }
};

/** The section in a page of its own, its server answering from `routes` ("METHOD path" → body, a Response, or a function of the body). */
async function section(routes) {
  const { document } = await dom(`<div id="live"></div>`);
  const live = document.getElementById("live");
  const sent = [], notices = [];
  globalThis.fetch = async (url, init = {}) => {
    const key = `${init.method || "GET"} ${new URL(String(url), "http://local/").pathname.replace(/^\/api/, "")}`;
    const body = init.body ? JSON.parse(String(init.body)) : null;
    sent.push([key, body]);
    const reply = routes[key];
    if (reply === undefined) return Response.json({ detail: "Not Found" }, { status: 404 });
    const value = typeof reply === "function" ? reply(body) : reply;
    return value instanceof Response ? value : Response.json(value);
  };
  const scope = createScope();
  const activity = createActivity({ scope, announce: (text) => notices.push(text), changed: () => { live.innerHTML = activity.html(); } });
  live.innerHTML = activity.html();
  await activity.open();
  await settle();
  /** Each row as "name | line". */
  const rows = () => [...live.querySelectorAll(".set-row")]
    .map((r) => [...r.querySelectorAll(".set-l > b, .set-l > span")].map((n) => n.textContent.trim()).join(" | "));
  const click = async (selector) => { activity.click(live.querySelector(selector)); await settle(); };
  return { live, rows, click, sent, notices, scope };
}

/** @param {Record<string, unknown>} change */
const savedWith = (change, applied = config.applied) => {
  const configured = { ...config.configured, ...change };
  const waiting = JSON.stringify(configured) !== JSON.stringify(applied);
  return { ok: true, saved: configured, status: { ...config, configured, applied, restart_reasons: waiting ? ["runtime"] : [] } };
};

await t("each runtime's folder says whether it's read, how many sessions it holds and where it is", async () => {
  const p = await section({ "GET /runtime-config": config });
  assert.deepEqual(p.rows(), [
    "Collect automatically | Checks for new activity every 2 seconds.",
    "Collect from | Every runtime, or only the one new chats use.",
    "Antigravity | No session folder found · /home/sample/.gemini/antigravity",
    "Claude Code | Collecting · 412 sessions · /home/sample/.claude",
    "Codex | Collecting · 96 sessions · /home/sample/.codex",
  ]);
  assert.equal(p.live.querySelector("[data-act-on]").getAttribute("aria-checked"), "true");
  assert.equal(p.live.querySelector('[data-act-mode="all"]').getAttribute("aria-checked"), "true");
  assert.equal(p.live.querySelector(".switch[data-rt]"), null, "no runtime has a switch of its own");
  p.scope.dispose();
});

await t("a runtime the server doesn't read says Not read, and a capped count says at least", async () => {
  const agents = config.agents.map((a) => (a.name === "codex" ? { ...a, watched: false, session_files: 10000 } : a));
  const p = await section({ "GET /runtime-config": { ...config, agents } });
  assert.equal(p.rows().at(-1), "Codex | Not read · At least 10,000 sessions · /home/sample/.codex");
  p.scope.dispose();
});

await t("a runtime that isn't installed, has no folder and isn't read is left out", async () => {
  const absent = { name: "hermes", active: false, watched: false, binary: "hermes", binary_available: false,
    home: { container_path: "/home/sample/.hermes", host_path: "", exists: false, readable: false, writable: false }, session_files: 0 };
  const unknown = { ...absent, name: "grokbot", binary: "", binary_available: null };
  const p = await section({ "GET /runtime-config": { ...config, agents: [...config.agents, absent, unknown] } });
  assert.deepEqual(p.rows().slice(2).map((r) => r.split(" | ")[0]), ["Antigravity", "Claude Code", "Codex"]);
  p.scope.dispose();
});

await t("turning collection off sends what's saved with only that changed, then waits for a restart", async () => {
  const p = await section({ "GET /runtime-config": config, "PUT /runtime-config": (body) => savedWith(body) });
  await p.click("[data-act-on]");
  assert.deepEqual(p.sent.at(-1), ["PUT /runtime-config", { ...config.configured, watcher_enabled: false }]);
  assert.equal(p.live.querySelector("[data-act-on]").getAttribute("aria-checked"), "false");
  assert.match(p.rows()[2], /^Waiting for a restart \| The server collects this way once it restarts\.$/);
  assert.equal(p.live.querySelector("[data-set-open]").getAttribute("data-set-open"), "updates");
  assert.deepEqual(p.notices, ["Activity collection stops when the server restarts."]);
  p.scope.dispose();
});

await t("Collect from saves the source mode alone, and picking the one in use sends nothing", async () => {
  const p = await section({ "GET /runtime-config": config, "PUT /runtime-config": (body) => savedWith(body) });
  await p.click('[data-act-mode="all"]');
  assert.ok(!p.sent.some(([key]) => key.startsWith("PUT")));
  await p.click('[data-act-mode="active"]');
  assert.deepEqual(p.sent.at(-1), ["PUT /runtime-config", { ...config.configured, watcher_source_mode: "active" }]);
  assert.equal(p.live.querySelector('[data-act-mode="active"]').getAttribute("aria-checked"), "true");
  p.scope.dispose();
});

await t("a refused save shows the server's reason and keeps the setting as it was", async () => {
  const p = await section({ "GET /runtime-config": config,
    "PUT /runtime-config": Response.json({ detail: "watcher_source_mode must be 'active' or 'all'" }, { status: 400 }) });
  await p.click('[data-act-mode="active"]');
  assert.equal(p.live.querySelector(".rt-ferr").textContent, "watcher_source_mode must be 'active' or 'all'");
  assert.equal(p.live.querySelector('[data-act-mode="all"]').getAttribute("aria-checked"), "true");
  p.scope.dispose();
});

await t("a click outside the section isn't its", async () => {
  const p = await section({ "GET /runtime-config": config });
  const { document } = await dom(`<button data-rt-act="menu"></button>`);
  assert.equal(createActivity({ scope: p.scope, announce() {}, changed() {} }).click(document.querySelector("button")), false);
  p.scope.dispose();
});

console.log(`${passed} passed`);
