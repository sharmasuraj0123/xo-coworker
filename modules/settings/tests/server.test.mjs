// Settings › Server reads the status when shown, restarts only after a confirmation, and waits for a new instance.
import assert from "node:assert/strict";
import { createScope } from "../../../core/kernel/scope.js";
import { dom, settle } from "../../../tests/lib/dom.mjs";
import { mountServer } from "../server.js";

const started = "1765353120000000000";
const status = (instance_id = started, restart_mode = "managed") => ({
  status: "on", instance_id, restart_mode, pid: 7, space_dir: "/srv/space", space_dir_exists: true,
});
const fail = (httpStatus, code, message = code) => Response.json({ detail: { code, message } }, { status: httpStatus });

async function setup(mode = "managed") {
  const { document } = await dom('<section id="server"></section>');
  const proto = Object.getPrototypeOf(document.createElement("dialog"));
  proto.showModal = function () { this.setAttribute("open", ""); };
  proto.close = function () { this.removeAttribute("open"); };
  const root = document.querySelector("#server");
  const calls = [], timers = new Map();
  let serial = 0;
  const next = {
    status: () => Response.json(status(started, mode)),
    restart: () => Response.json({ ok: true, restarting: true, mode, instance_id: started }),
  };
  globalThis.fetch = async (url, options) => {
    const { pathname } = new URL(url, "http://local/");
    calls.push([options?.method ?? "GET", pathname]);
    if (pathname === "/api/space/server/status") return next.status();
    if (pathname === "/api/chat/active") return Response.json({ turns: [{ turn_id: "t1", chat_id: "c1", session_id: "s1" }] });
    if (pathname === "/api/runtime-config/restart") return next.restart();
    throw new Error(`Unexpected request ${pathname}`);
  };
  const scope = createScope({ timers: {
    setTimeout(fn, ms) { assert.equal(ms, 2000); timers.set(++serial, fn); return serial; },
    clearTimeout(id) { timers.delete(id); },
  } });
  const server = mountServer(root, scope);
  scope.effect(() => server.dispose);
  const by = (name) => document.querySelector(`[data-server="${name}"]`);
  const stats = () => [...root.querySelectorAll(".set-stat dd")].map((dd) => dd.textContent);
  async function click(name) { by(name).click(); await settle(); }
  async function tick() {
    assert.equal(timers.size, 1);
    const [id, fn] = timers.entries().next().value;
    timers.delete(id);
    fn();
    await settle();
  }
  const restarts = () => calls.filter(([method, path]) => method === "POST" && path === "/api/runtime-config/restart").length;
  return { server, root, calls, next, timers, scope, by, stats, click, tick, restarts, document };
}

{
  const s = await setup();
  assert.deepEqual(s.calls, [], "nothing is read until the page is shown");
  s.server.open();
  await settle();
  const [state, since, working] = s.stats();
  assert.equal(state, "Running");
  assert.notEqual(since, "—", "the start time comes from the instance id");
  assert.equal(working, "1");
  assert.equal(s.by("restart").getAttribute("aria-disabled"), "false");

  await s.click("restart");
  assert.ok(s.document.querySelector("dialog[open]"), "Restart asks first");
  await s.click("cancel");
  assert.equal(s.document.querySelector("dialog[open]"), null);
  assert.equal(s.restarts(), 0);

  await s.click("restart");
  await s.click("confirm");
  assert.equal(s.restarts(), 1);
  assert.equal(s.stats()[0], "Restarting…");
  assert.equal(s.by("restart").getAttribute("aria-disabled"), "true");
  await s.click("restart");
  assert.equal(s.document.querySelector("dialog[open]"), null, "a restart in progress can't be asked for again");

  await s.tick();
  assert.equal(s.stats()[0], "Restarting…", "the same instance is still the old server");
  s.next.status = () => fail(502, "upstream_unreachable");
  await s.tick();
  assert.equal(s.stats()[0], "Restarting…");
  s.next.status = () => Response.json(status("1765360000000000000"));
  await s.tick();
  assert.equal(s.stats()[0], "Running");
  assert.equal(s.timers.size, 0, "waiting stops once the new server answers");
  assert.equal(s.restarts(), 1);
  s.scope.dispose();
}

{
  const s = await setup();
  s.next.restart = () => fail(409, "http_409", "The native runner changed; refresh before restarting.");
  s.server.open();
  await settle();
  await s.click("restart");
  await s.click("confirm");
  assert.match(s.by("error").textContent, /native runner changed/);
  assert.equal(s.stats()[0], "Running");
  assert.equal(s.timers.size, 0);
  s.scope.dispose();
}

{
  const s = await setup();
  s.next.restart = () => fail(502, "upstream_unreachable");
  s.server.open();
  await settle();
  await s.click("restart");
  await s.click("confirm");
  assert.equal(s.stats()[0], "Restarting…", "a server that drops the request while going down is restarting");
  for (let i = 0; i < 45; i++) await s.tick();
  assert.match(s.by("error").textContent, /taking longer than expected/);
  assert.equal(s.timers.size, 0);
  s.scope.dispose();
}

{
  const s = await setup("foreground");
  s.server.open();
  await settle();
  assert.equal(s.by("restart").getAttribute("aria-disabled"), "true");
  assert.match(s.by("note").textContent, /runs in a terminal/);
  await s.click("restart");
  assert.equal(s.document.querySelector("dialog[open]"), null, "a server in a terminal is restarted there");
  s.scope.dispose();
}

{
  const s = await setup();
  s.next.status = () => fail(502, "upstream_unreachable", "Could not reach the XO API.");
  s.server.open();
  await settle();
  assert.equal(s.stats()[0], "Not answering");
  assert.match(s.by("error").textContent, /Could not reach/);
  assert.equal(s.by("restart").getAttribute("aria-disabled"), "true");
  s.scope.dispose();
}
