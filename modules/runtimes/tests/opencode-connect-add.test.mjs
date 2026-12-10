import assert from "node:assert/strict";
import { createScope } from "../../../core/kernel/scope.js";
import { dom } from "../../../tests/lib/dom.mjs";
import { createRuntimeSettings } from "../settings.js";

// Add by address: Check lists the models as choices, picking one keeps the list, Test tool calling marks it, Connect saves.
const { document, window } = await dom('<section id="settings"><div data-page="runtimes"><div class="set-live"></div></div></section>');
globalThis.HTMLInputElement = window.HTMLInputElement;
globalThis.HTMLSelectElement = window.HTMLSelectElement;
const root = document.querySelector("#settings");
const scope = createScope();
const url = "http://127.0.0.1:8000/v1";
const server = { base_url: url, kind: "openai", title: "Model server" };
const narrowFix = "Use a window of at least 65,536 tokens. <exact>";
let saved = [];
const tries = [];
globalThis.fetch = async (path, { method, body }) => {
  if (path.startsWith("api/models/status")) return Response.json({ models: [] });
  if (path.endsWith("/check")) return Response.json({ ...server, fix: null, models: [
    { id: "big", window: 131072, fix: null }, { id: "small", window: 8192, fix: narrowFix },
  ] });
  if (path.endsWith("/try")) { tries.push(JSON.parse(body)); return Response.json({ model: JSON.parse(body).model, tools: true, window: null, fix: null }); }
  if (method === "PUT") {
    assert.deepEqual(JSON.parse(body), { base_url: url });
    saved = [{ ...server, name: path.split("/").at(-1), provider_id: "xo-x", has_key: false, models: [{ id: "big", window: 131072 }] }];
    return Response.json(saved[0]);
  }
  return Response.json({ found: [], servers: saved });
};
const life = { flow() {}, job() {}, settling() {}, err() {}, remote() {}, sync() {}, readRemotes() {}, subscribe() { return () => {}; } };
const world = { state: { runtimes: [{ name: "opencode", health: { logged_in: true } }] }, act: { loadRuntimes: async () => {} } };
let changed = 0;
const screen = createRuntimeSettings({ world, scope, root, life, announce() {}, uninstall() {}, modelsChanged() { changed++; } });
const $ = (selector) => root.querySelector(selector);
const settle = () => new Promise((resolve) => setImmediate(resolve));
/** @param {Element} el @param {string} type */
const fire = (el, type) => el.dispatchEvent(new window.Event(type, { bubbles: true }));
// compare DOM nodes as booleans: a failed assert.equal on linkedom nodes formats the whole document and exhausts memory
// linkedom keeps a typed value as an attribute, which redraw clears; a browser keeps it, so type it back without an input event
const keep = () => { $('[name="ms-url"]').value = url; };
try {
  screen.open();
  saved = [{ ...server, base_url: "http://127.0.0.1:9000/v1", name: "kept", provider_id: "xo-kept", has_key: false, models: [] }];
  $('[data-rt-act="model-servers"]').click();
  const typing = $('[name="ms-url"]');
  await settle();
  assert.ok(!!$('[aria-labelledby="ms-connected"]'), "the saved list arrived");
  assert.ok($('[name="ms-url"]') === typing, "a list arriving keeps the address field the person is typing in");
  saved = [];
  screen.close();
  screen.open();
  $('[data-rt-act="model-servers"]').click();
  await settle();
  assert.match($('[aria-labelledby="ms-found"]').textContent, /No model servers running on this machine/);
  assert.ok(!$('[data-ms-action="connect"]'), "Connect waits for a checked server");

  $('[name="ms-url"]').value = url;
  fire($('[name="ms-url"]'), "input");
  $('[data-ms-action="check"]').click();
  await settle();
  const picks = [...root.querySelectorAll('[role="radio"]')];
  assert.deepEqual(picks.map((p) => p.dataset.msId), ["big", "small"]);
  assert.equal(picks[0].getAttribute("aria-checked"), "true");
  assert.equal($(".set-choice .ms-fix").textContent, narrowFix);
  assert.ok(!!$('[data-ms-action="connect"].btn-pri'), "Connect is the next step after Check");

  picks[1].click();
  assert.equal(root.querySelectorAll('[role="radio"]').length, 2, "choosing a model keeps the checked list");
  assert.equal($('[role="radio"][aria-checked="true"]').dataset.msId, "small");

  keep();
  $('[data-ms-action="try"]').click();
  await settle();
  assert.deepEqual(tries, [{ base_url: url, model: "small" }]);
  assert.match($('[role="radio"][aria-checked="true"]').textContent, /Tool calling passed/);

  keep();
  $('[data-ms-action="connect"]').click();
  await settle();
  await settle();
  assert.equal(changed, 1);
  assert.match($('[aria-label="Saved models"]').textContent, /big.*131,072 tokens/);
  assert.ok(!$('[role="radio"]'), "the form starts over after Connect");
} finally { scope.dispose(); }
