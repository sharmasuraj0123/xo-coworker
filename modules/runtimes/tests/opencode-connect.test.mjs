import assert from "node:assert/strict";
import { mock } from "node:test";
import { createScope } from "../../../core/kernel/scope.js";
import { dom } from "../../../tests/lib/dom.mjs";
import { createRuntimeSettings } from "../settings.js";

const { document, window } = await dom('<section id="settings"><div data-page="runtimes"><div class="set-live"></div></div></section>');
globalThis.HTMLInputElement = window.HTMLInputElement;
globalThis.HTMLSelectElement = window.HTMLSelectElement;
const root = document.querySelector("#settings");
const scope = createScope();
const found = { base_url: "http://127.0.0.1:1234/v1", kind: "lmstudio", title: "LM Studio" };
const model = { id: "team/model", window: null };
const untested = { id: "team/not-reached", window: null };
const narrow = { id: "team/narrow", window: 8192 };
const fix = "Start it, or check the address. <exact>";
const notReady = "Use a model that calls tools. <model>";
let saved = [];
let changed = 0;
const changedFor = new Set();
let pendingSave;
let pendingList;
let refuseSave = true;
globalThis.fetch = async (url, { method, body }) => {
  if (url.startsWith("api/models/status")) return Response.json({ models: saved.flatMap((server) => server.models.map(({ id }) => ({ id: `opencode/${server.provider_id}/${id}`, status: "error", fix }))) });
  if (url.endsWith("/check")) return Response.json({ ...found, models: [
    { ...model, fix: null }, { ...untested, fix: null }, { ...narrow, fix: "Use a window of at least 65,536 tokens." },
  ], fix: null });
  if (url.endsWith("/try")) return Response.json({ model: model.id, tools: true, window: null, fix: null });
  if (method === "PUT") {
    await pendingSave;
    assert.deepEqual(JSON.parse(body), { base_url: found.base_url });
    if (refuseSave) return Response.json({ detail: { code: "not_ready", message: notReady } }, { status: 400 });
    const name = url.split("/").at(-1);
    saved = [{ ...found, name, has_key: false, provider_id: `xo-${name}`, models: [model] }];
    return Response.json(saved[0]);
  }
  if (method === "DELETE") { saved = []; return Response.json(null); }
  await pendingList;
  return Response.json({ found: saved.length ? [] : [found], servers: saved });
};
const life = { flow() {}, job() {}, settling() {}, err() {}, remote() {}, sync() {}, readRemotes() {}, subscribe() { return () => {}; } };
const world = { state: { runtimes: [{ name: "opencode", health: { logged_in: true } }] }, act: { loadRuntimes: async () => {} } };
const screen = createRuntimeSettings({ world, scope, root, life, announce() {}, uninstall() {}, modelsChanged(runtime) { changed++; changedFor.add(runtime); } });
const click = (selector) => root.querySelector(selector).click();
const settle = () => new Promise((resolve) => setImmediate(resolve));
try {
  screen.open();
  await settle(); // the row offers Connect once xo-space says the runtime uses model servers
  click('[data-rt-act="model-servers"]');
  await settle();
  assert.match(root.querySelector("h2").textContent, /^Connect OpenCode$/);
  assert.match(root.textContent, /Found on this machine/);
  assert.match(root.textContent, /Add by address/);
  click('[data-ms-action="found"]');
  await settle();
  assert.equal(changed, 0);
  assert.equal(root.querySelector(".ms-fix").textContent, notReady);
  refuseSave = false;

  let finishFirstSave;
  pendingSave = new Promise((resolve) => { finishFirstSave = resolve; });
  mock.timers.enable({ apis: ["setTimeout"] });
  click('[data-ms-action="found"]');
  await settle();
  mock.timers.tick(100_000);
  await settle();
  assert.equal(changed, 0);
  assert.match(root.querySelector('[aria-labelledby="ms-found"]').textContent, /up to 100 seconds/i);
  assert.equal(root.querySelector('[data-ms-action="found"]').getAttribute("aria-disabled"), "true");
  let finishList;
  pendingList = new Promise((resolve) => { finishList = resolve; });
  finishFirstSave();
  await settle();
  assert.equal(changed, 1);
  const savedModels = root.querySelector('[aria-label="Saved models"]');
  assert.match(savedModels.textContent, /team\/model.*Window unknown/);
  assert.doesNotMatch(savedModels.textContent, /team\/(not-reached|narrow)|0 tokens/);
  finishList();
  await settle();
  mock.timers.reset();
  assert.equal(root.querySelector(".ms-fix").textContent, fix);
  click('[data-ms-action="ask-remove"]');
  assert.match(root.querySelector('[role="alertdialog"]').textContent, /Remove LM Studio\?/);
  click('[data-ms-action="keep"]');
  assert.ok(!root.querySelector('[role="alertdialog"]'), "Keep it closes the question and removes nothing");
  assert.equal(changed, 1);
  click('[data-ms-action="ask-remove"]');
  click('[data-ms-action="remove"]');
  await settle();
  assert.equal(changed, 2);
  assert.ok(!root.querySelector(".ms-fix"), "the fix leaves with the removed server");
  click('[data-ms-action="back"]');
  assert.ok(root.querySelector('[data-rt-act="model-servers"]'));

  let finishSave;
  pendingSave = new Promise((resolve) => { finishSave = resolve; });
  click('[data-rt-act="model-servers"]');
  await settle();
  click('[data-ms-action="found"]');
  await settle();
  click('[data-ms-action="back"]');
  click('[data-rt-act="model-servers"]');
  await settle();
  assert.ok(!root.querySelector('[aria-labelledby="ms-connected"]'), "no Connected section while nothing is saved");
  finishSave();
  await settle();
  assert.equal(changed, 3);
  assert.deepEqual([...changedFor], ["opencode"], "the change names the runtime whose servers changed");
  assert.equal(root.querySelector(".ms-fix")?.textContent, fix);
} finally { mock.timers.reset(); scope.dispose(); }
