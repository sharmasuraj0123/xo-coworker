import assert from "node:assert/strict";
import { createScope } from "../../../core/kernel/scope.js";
import { dom } from "../../../tests/lib/dom.mjs";
import { createRuntimeSettings } from "../settings.js";

// Connect comes from what xo-space says about each runtime, never from its name.
const { document, window } = await dom('<section id="settings"><div data-page="runtimes"><div class="set-live"></div></div></section>');
globalThis.HTMLInputElement = window.HTMLInputElement;
globalThis.HTMLSelectElement = window.HTMLSelectElement;
const root = document.querySelector("#settings");
const scope = createScope();
const asked = [];
globalThis.fetch = async (path) => {
  asked.push(path);
  if (path.startsWith("api/models/status")) return Response.json({ models: [] });
  if (path === "api/chat/runtimes/alpha/model-servers") return Response.json({ servers: [], found: [] });
  return Response.json({ detail: { code: "no_model_servers", message: "It doesn't use local model servers." } }, { status: 404 });
};
const life = { flow() {}, job() {}, settling() {}, err() {}, remote() {}, sync() {}, readRemotes() {}, subscribe() { return () => {}; } };
const world = { state: { runtimes: [{ name: "opencode", health: { logged_in: true } }, { name: "alpha", health: { logged_in: true } }] },
  act: { loadRuntimes: async () => {} } };
const changes = [];
const screen = createRuntimeSettings({ world, scope, root, life, announce() {}, uninstall() {}, modelsChanged(runtime) { changes.push(runtime); } });
const settle = () => new Promise((resolve) => setImmediate(resolve));
try {
  screen.open();
  await settle();
  const connects = [...root.querySelectorAll('[data-rt-act="model-servers"]')].map((b) => b.dataset.rt);
  assert.deepEqual(connects, ["alpha"], "only the runtime xo-space lists servers for offers Connect");
  root.querySelector('[data-rt-act="model-servers"]').click();
  await settle();
  assert.match(root.querySelector("h2").textContent, /^Connect alpha$/);
  assert.ok(asked.includes("api/models/status?agent=alpha"), "its status is read for the runtime that opened the page");
  const before = asked.length;
  root.querySelector('[data-ms-action="back"]').click();
  await settle();
  assert.equal(asked.filter((p, i) => i >= before && p.endsWith("/model-servers")).length, 0, "each runtime is asked once");
} finally { scope.dispose(); }
