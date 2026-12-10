import assert from "node:assert/strict";
import { modelServersOf, modelStatus, nativeModel } from "../../../core/platform/model-servers.js";

// The runtime is data: any name gets its own routes, and nothing here knows one.

for (const runtime of ["opencode", "local_agent"]) {
const modelServers = modelServersOf(runtime);
const root = `api/chat/runtimes/${encodeURIComponent(runtime)}/model-servers`;
const address = { base_url: "http://127.0.0.1:1234/v1" };
const found = { ...address, kind: "lmstudio", title: "LM Studio" };
const model = { id: "team/model", window: null };
const saved = { ...found, name: "lmstudio-1234", provider_id: "xo-lmstudio-1234", has_key: false, models: [model] };
const fix = "Start it, or check the address. <exact>";
const status = { default: null, models: [{ id: `${runtime}/${saved.provider_id}/${model.id}`, status: "error", fix }] };
const requests = [
  [root, "GET", undefined, { servers: [saved], found: [] }, () => modelServers.list()],
  [`${root}/check`, "POST", address, { ...found, fix: null, models: [{ ...model, tools: null, fix: null }] }, () => modelServers.check(address)],
  [`${root}/try`, "POST", { ...address, model: model.id }, { model: model.id, tools: true, window: null, fix: null }, () => modelServers.try({ ...address, model: model.id })],
  [`${root}/${saved.name}`, "PUT", address, saved, () => modelServers.connect(saved.name, address)],
  [`${root}/${saved.name}`, "DELETE", undefined, null, () => modelServers.remove(saved.name)],
  [`api/models/status?agent=${encodeURIComponent(runtime)}`, "GET", undefined, status, () => modelStatus(runtime)],
];
for (const [path, method, body, answer, call] of requests) {
  globalThis.fetch = async (url, options) => {
    assert.equal(url, path);
    assert.equal(options.method, method);
    assert.equal(options.body, body && JSON.stringify(body));
    assert.equal(options.headers["Content-Type"], body && "application/json");
    return Response.json(answer);
  };
  assert.deepEqual(await call(), answer);
}

for (const [models, code, message] of [
  [undefined, "not_ready", fix],
  [[model.id, "no-tools"], "not_ready", "Use a model that calls tools."],
  [[], "unknown_model", "Choose at least one model."],
]) {
  globalThis.fetch = async (_url, { body }) => {
    assert.deepEqual(JSON.parse(body), models ? { ...address, models } : address);
    return Response.json({ detail: { code, message } }, { status: 400 });
  };
  await assert.rejects(modelServers.connect(saved.name, { ...address, models }), { status: 400, code, message });
}
assert.equal(nativeModel(runtime, status.models[0].id), `${saved.provider_id}/${model.id}`);
}
assert.equal(nativeModel("codex", "opencode/xo-a/m"), "opencode/xo-a/m", "only the runtime's own prefix comes off");
