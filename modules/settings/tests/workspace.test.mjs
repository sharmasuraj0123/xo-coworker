// Settings › Workspace: who this Space is, then its folders, saved only when one changed and moved to by a restart.
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { createScope } from "../../../core/kernel/scope.js";
import { SETTINGS } from "../../../shell/overlays.js";
import { createWorkspace } from "../workspace.js";
import { dom, settle } from "../../../tests/lib/dom.mjs";

const fixture = (name) => JSON.parse(readFileSync(new URL(`../../../core/platform/tests/fixtures/${name}.json`, import.meta.url), "utf8"));
const setup = fixture("space-setup");
const config = fixture("runtime-config");
const instance = "1765353120000000000";
let passed = 0;
const t = async (name, fn) => {
  try { await fn(); passed++; console.log("  ok  " + name); } catch (e) { console.error("  FAIL " + name + "\n" + e.stack); process.exitCode = 1; }
};

/** The page, its server answering from `routes` ("METHOD path" → body, a Response, or a function of the request body). */
async function page(routes) {
  const { document, window } = await dom(SETTINGS);
  const timers = new Map();
  let timerId = 0;
  const scope = createScope({ timers: {
    setInterval, clearInterval,
    setTimeout(callback) { timers.set(++timerId, callback); return timerId; },
    clearTimeout(id) { timers.delete(id); },
  } });
  const sent = [];
  globalThis.fetch = async (url, init = {}) => {
    const path = new URL(String(url), "http://local/").pathname.replace(/^\/api/, "");
    const key = `${init.method || "GET"} ${path}`;
    const body = init.body ? JSON.parse(String(init.body)) : null;
    sent.push([key, body]);
    const reply = routes[key];
    if (reply === undefined) return Response.json({ detail: "Not Found" }, { status: 404 });
    const value = typeof reply === "function" ? reply(body) : reply;
    return value instanceof Response ? value : Response.json(value);
  };
  const notices = [];
  const workspace = createWorkspace({ announce: (text) => notices.push(text), scope });
  workspace.open();
  await settle();
  const live = document.querySelector('[data-page="workspace"] .set-live');
  /** Each row as "label | line | its buttons". */
  const rows = () => [...live.querySelectorAll(".set-row")]
    .map((r) => [...r.querySelectorAll(".set-l > b, .set-l > span, button")].map((n) => n.textContent.trim()).join(" | "));
  const save = () => live.querySelector('[data-ws="save"]');
  const type = async (key, value) => {
    const input = live.querySelector(`[data-ws-root="${key}"]`);
    input.value = value;
    input.dispatchEvent(new window.Event("input", { bubbles: true }));
    await settle();
  };
  const click = async (el) => { el.click(); await settle(); };
  const tick = async () => {
    const [id, callback] = timers.entries().next().value;
    timers.delete(id);
    callback();
    await settle();
  };
  return { document, live, rows, save, type, click, tick, timers, sent, notices, scope };
}

const base = {
  "GET /space/setup/status": setup,
  "GET /runtime-config": config,
  "GET /space/server/status": { status: "on", instance_id: instance, restart_mode: "managed" },
};
const moved = (change_required) => ({ ...config, roots: { ...config.roots, change_required,
  configured: { ...config.roots.configured, xo_projects_root: "/home/sample/work" } } });

await t("This Space: its id with Copy ID, its owner, the XO account, and the GitHub login it's verified with", async () => {
  const p = await page(base);
  const [id, owner, xo, gh] = p.rows();
  assert.equal(id, "Space ID | spc_sample01 · others paste it to share a project with you | Copy ID");
  assert.equal(owner, "Owner | Sample Owner");
  assert.equal(xo, "XO account | Signed in. Usage is reported to your XO account.");
  assert.equal(gh, "GitHub | @sample-user · from the saved connection in Connectors | Open Connectors");
  assert.equal(p.live.querySelector("[data-set-open]").getAttribute("data-set-open"), "accounts");
  const clips = [];
  globalThis.isSecureContext = true;
  Object.defineProperty(globalThis.navigator, "clipboard", { configurable: true, value: { writeText: async (text) => { clips.push(text); } } });
  await p.click(p.live.querySelector('[data-ws="copy"]'));
  assert.deepEqual(clips, ["spc_sample01"]);
  assert.deepEqual(p.notices, ["Space ID copied."]);
  p.scope.dispose();
});

await t("a Space not set up, signed out of XO and without GitHub says so, and shows no GitHub row", async () => {
  const p = await page({ ...base, "GET /space/setup/status": { checked_at: setup.checked_at,
    space: { status: "not_configured", id: null, label: null, owner: null },
    xo: { status: "rejected", user_id: null }, github: { status: "not_configured", username: null, source: null } } });
  const shown = p.rows();
  assert.deepEqual(shown.slice(0, 3), ["Space ID | Not set up yet.", "Owner | Not set.", "XO account | XO no longer accepts this Space’s sign-in."]);
  assert.equal(p.live.querySelector('[data-ws="copy"]'), null);
  assert.ok(!shown.some((r) => r.startsWith("GitHub")));
  p.scope.dispose();
});

await t("the folders are editable, and Save and restart waits until one changes", async () => {
  const p = await page(base);
  assert.equal(p.live.querySelector('[data-ws-root="xo_projects_root"]').value, "/home/sample");
  assert.equal(p.live.querySelector('[data-ws-root="quirq_state_root"]').value, "/home/sample/.quirq");
  assert.match(p.rows().at(-1), /^Nothing to save \|/);
  assert.equal(p.save().textContent, "Save and restart");
  assert.ok(p.save().hasAttribute("disabled"));
  await p.type("xo_projects_root", "/home/sample/work");
  assert.match(p.rows().at(-1), /^Save folders/);
  assert.ok(!p.save().hasAttribute("disabled"));
  await p.type("xo_projects_root", "/home/sample ");
  assert.ok(p.save().hasAttribute("disabled"), "typing it back as it was leaves nothing to save");
  assert.ok(!p.sent.some(([key]) => key.startsWith("PUT")));
  p.scope.dispose();
});

await t("Save and restart saves both folders, restarts, and waits for the new server", async () => {
  let current = config, running = instance;
  const p = await page({ ...base,
    "GET /space/server/status": () => ({ status: "on", instance_id: running, restart_mode: "managed" }),
    "GET /runtime-config": () => current,
    "PUT /runtime-config/roots": () => { current = moved(true); return { ok: true, saved: current.roots.configured, status: current }; },
    "POST /runtime-config/restart": { ok: true, restarting: true, mode: "managed", instance_id: instance },
  });
  await p.type("xo_projects_root", "/home/sample/work");
  await p.click(p.save());
  const put = p.sent.find(([key]) => key === "PUT /runtime-config/roots");
  assert.deepEqual(put[1], { xo_projects_root: "/home/sample/work", quirq_state_root: "/home/sample/.quirq" });
  assert.ok(p.sent.some(([key]) => key === "POST /runtime-config/restart"));
  assert.equal(p.save().textContent, "Restarting…");
  assert.equal(p.save().getAttribute("aria-busy"), "true");
  await p.tick();
  assert.equal(p.save().textContent, "Restarting…", "the same instance is still the old server");
  current = { ...moved(false), roots: { ...moved(false).roots, applied: moved(false).roots.configured } };
  running = "1765360000000000000";
  await p.tick();
  assert.match(p.rows().at(-1), /^Nothing to save \|/);
  assert.equal(p.live.querySelector('[data-ws-root="xo_projects_root"]').value, "/home/sample/work");
  assert.deepEqual(p.notices, ["The server restarted with the saved folders."]);
  assert.equal(p.timers.size, 0);
  p.scope.dispose();
});

await t("a folder the server refuses shows its reason, and nothing restarts", async () => {
  const p = await page({ ...base,
    "PUT /runtime-config/roots": Response.json({ detail: "XO root must be an absolute host path" }, { status: 400 }) });
  await p.type("xo_projects_root", "work");
  await p.click(p.save());
  assert.equal(p.live.querySelector(".set-err").textContent, "XO root must be an absolute host path");
  assert.ok(!p.sent.some(([key]) => key === "POST /runtime-config/restart"));
  assert.equal(p.save().textContent, "Save and restart");
  p.scope.dispose();
});

await t("saved folders still waiting for a restart offer Restart", async () => {
  const p = await page({ ...base, "GET /runtime-config": moved(true),
    "POST /runtime-config/restart": { ok: true, restarting: true, mode: "managed", instance_id: instance } });
  assert.match(p.rows().at(-1), /^Waiting for a restart/);
  assert.match(p.rows()[4], /In use until the server restarts: \/home\/sample\./);
  assert.equal(p.save().textContent, "Restart");
  await p.click(p.save());
  assert.ok(!p.sent.some(([key]) => key.startsWith("PUT")));
  assert.ok(p.sent.some(([key]) => key === "POST /runtime-config/restart"));
  p.scope.dispose();
});

await t("in an installer-managed container Save only saves, and says how to move to the folders", async () => {
  const container = { ...config, managed_container: true };
  const p = await page({ ...base, "GET /runtime-config": container,
    "PUT /runtime-config/roots": () => ({ ok: true, saved: {}, status: { ...moved(true), managed_container: true } }) });
  await p.type("xo_projects_root", "/home/sample/work");
  assert.equal(p.save().textContent, "Save");
  await p.click(p.save());
  assert.ok(!p.sent.some(([key]) => key === "POST /runtime-config/restart"));
  assert.match(p.live.querySelector('[data-key="ws:save"] .set-note').textContent, /Run the installer again.*install\.sh/);
  assert.deepEqual(p.notices, ["Folders saved."]);
  p.scope.dispose();
});

console.log(`${passed} passed`);
