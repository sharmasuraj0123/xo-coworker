// Settings only checks on request, confirms the selected branches and follows a run across restarts.
import assert from "node:assert/strict";
import { createScope } from "../../../core/kernel/scope.js";
import { deferred, dom, settle } from "../../../tests/lib/dom.mjs";
import { mountUpdates } from "../updates.js";

const base = "/api/coworker/updates/";
const main = { space_branch: "main", coworker_branch: "main" };
const repo = (branch, latest, changed_files = 0) => ({
  branch, latest, changed_files, update_available: latest !== null && changed_files > 0, branches: ["main", "release/test"],
});
const progress = (phase, message, run_id = "run-1") => ({ phase, message, run_id, at: null });
const error = (status, code) => Response.json({ detail: { code, message: code } }, { status });

async function setup({ running = false, available = true } = {}) {
  const { document } = await dom('<meta name="xo-ui-version" content="old"><div id="updates"></div>');
  const example = document.createElement("dialog");
  const proto = Object.getPrototypeOf(example);
  proto.showModal = function () { this.setAttribute("open", ""); this.querySelector("[autofocus]").focus(); };
  proto.close = function () { this.removeAttribute("open"); };
  const root = document.querySelector("#updates");
  const calls = [], timers = new Map();
  let serial = 0, reloads = 0, version = "old";
  const next = {
    status: null,
    active: null,
    apply: () => Response.json({ run_id: "run-1" }, { status: 202 }),
    run: () => Response.json(progress("prepare", "Building the update")),
  };
  globalThis.fetch = async (url, options) => {
    const { pathname, searchParams } = new URL(url, "http://local/");
    calls.push([pathname, options?.method, options?.body, Object.fromEntries(searchParams)]);
    if (pathname === base + "status") {
      if (next.status) return next.status();
      return Response.json({ space: repo(searchParams.get("space_branch"), "abcdef123456", available ? 2 : 0),
        coworker: repo(searchParams.get("coworker_branch"), "111111111111"), update_available: available, running });
    }
    if (pathname === "/api/chat/active") return next.active ? next.active() : Response.json({ turns: [
      { turn_id: "turn-1", chat_id: "chat-1", session_id: "session-1" },
      { turn_id: "turn-2", chat_id: "chat-2", session_id: "session-2" },
    ] });
    if (pathname === base + "apply") return next.apply();
    if (pathname === base + "runs/latest") return next.run();
    if (pathname === "/") return new Response(null, { headers: { "X-XO-UI-Version": version } });
    throw new Error(`Unexpected request ${pathname}`);
  };
  const scope = createScope({ timers: {
    setTimeout(fn, ms) { assert.equal(ms, 2000); timers.set(++serial, fn); return serial; },
    clearTimeout(id) { timers.delete(id); },
  } });
  scope.effect(() => mountUpdates(root, scope, () => reloads++).dispose);
  const by = (name) => document.querySelector(`[data-update="${name}"]`);
  async function click(name) {
    const button = by(name);
    button.focus();
    button.click();
    await settle();
  }
  async function tick() {
    assert.equal(timers.size, 1);
    const fn = timers.values().next().value;
    fn();
    await settle();
  }
  return {
    by, calls, next, timers, scope, click, tick, root, setVersion: (v) => { version = v; }, reloads: () => reloads,
    async choose(name, branch) {
      const pick = by(name);
      pick.value = branch;
      pick.dispatchEvent(new Event("change", { bubbles: true }));
      await settle();
    },
  };
}

{
  const s = await setup();
  assert.deepEqual(s.calls, []);
  await s.click("check");
  assert.deepEqual(s.calls[0][3], main);
  assert.match(s.root.textContent, /2 files differ from main \(abcdef1\)/);
  assert.match(s.root.textContent, /Up to date with main/);
  assert.deepEqual([...s.by("space").querySelectorAll("option")].map((o) => o.value), ["main", "release/test"]);
  await s.choose("space", "release/test");
  assert.equal(s.calls.length, 1);
  assert.equal(s.by("apply").getAttribute("aria-disabled"), "true");
  await s.click("check");
  assert.equal(s.calls[1][3].space_branch, "release/test");
  assert.match(s.root.textContent, /2 files differ from release\/test \(abcdef1\)/);
  await s.click("apply");
  assert.match(document.querySelector("dialog[open]").textContent, /2 running agent turns/);
  assert.match(document.querySelector("dialog[open]").textContent, /release\/test/);
  let escaped = false;
  document.body.addEventListener("keydown", () => { escaped = true; });
  s.by("cancel").dispatchEvent(new Event("keydown", { bubbles: true }));
  assert.equal(escaped, false, "the native dialog keeps Settings shortcuts from handling its keys");
  await s.click("cancel");
  assert.equal(s.calls.filter(([path]) => path === base + "apply").length, 0);
  await s.click("apply");
  await s.click("confirm");
  assert.deepEqual(JSON.parse(s.calls.find(([path]) => path === base + "apply")[2]), { ...main, space_branch: "release/test" });
  assert.match(s.root.textContent, /Building the update/);
  s.next.run = () => Response.json(progress("ok", "An earlier run", "old-run"));
  await s.tick();
  assert.equal(s.reloads(), 0, "a different run cannot finish this one");
  s.next.run = () => error(404, "no_update_runs");
  await s.tick();
  assert.match(s.root.textContent, /Restarting/);
  s.setVersion("new");
  await s.tick();
  assert.equal(s.reloads(), 1);
  assert.equal(s.timers.size, 0);
  s.scope.dispose();
}

{
  const s = await setup({ running: true });
  s.next.run = () => error(503, "upstream_unreachable");
  await s.click("check");
  assert.match(s.root.textContent, /Restarting/);
  s.next.run = () => Response.json(progress("failed", "The backend could not start"));
  await s.tick();
  assert.match(s.root.textContent, /The backend could not start/);
  assert.equal(s.reloads(), 0);
  assert.equal(s.timers.size, 0);
  s.scope.dispose();
}

{
  const s = await setup();
  const response = deferred();
  s.next.status = () => response.promise;
  await s.click("check");
  assert.equal(s.by("check").getAttribute("aria-busy"), "true");
  assert.equal(s.by("check").querySelector(".spin").hidden, false);
  await s.click("check");
  assert.equal(s.calls.length, 1, "a pending check cannot start another request");
  response.resolve(Response.json({ space: repo("main", null), coworker: repo("main", "111111111111", 1),
    update_available: true, running: false }));
  await settle();
  assert.equal(s.by("check").getAttribute("aria-busy"), "false");
  assert.equal(s.by("check").querySelector(".spin").hidden, true);
  assert.match(s.root.textContent, /No such branch/);
  assert.match(s.root.textContent, /1 file differs from main \(1111111\)/);
  assert.equal(s.by("apply").getAttribute("aria-disabled"), "true", "both branches must exist");
  assert.equal(s.timers.size, 0, "checking does not start polling");
  s.scope.dispose();
}

{
  const s = await setup({ available: false });
  s.next.status = () => error(502, "github_unreachable");
  await s.click("check");
  assert.match(s.root.textContent, /Can.t reach GitHub/);
  s.next.status = null;
  await s.click("check");
  assert.match(s.root.textContent, /up to date/);
  assert.equal(s.by("apply").getAttribute("aria-disabled"), "true");
  assert.equal(s.timers.size, 0);
  s.scope.dispose();
}

{
  const s = await setup();
  await s.click("check");
  await s.click("apply");
  s.next.apply = () => error(409, "update_running");
  s.next.run = () => Response.json(progress("ok", "Updated"));
  await s.click("confirm");
  assert.equal(s.reloads(), 1, "a backend-only update can finish with the same UI version");
  assert.equal(s.timers.size, 0);
  s.scope.dispose();
}

console.log("Settings update flow passed.");
