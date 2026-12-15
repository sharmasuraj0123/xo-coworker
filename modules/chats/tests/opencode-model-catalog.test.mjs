import assert from "node:assert/strict";
import { createModelCatalog } from "../intel-model-catalog.js";
import { dom } from "../../../tests/lib/dom.mjs";

const saved = "xo-home/team/model";
const fix = "Start the model server. <exact>";
const signal = new AbortController().signal;
const catalog = createModelCatalog(() => [{ name: "opencode" }]);
let answer, revision = 0;
// xo-space says which runtimes use model servers: this one lists them
const servers = (path) => path.endsWith("/model-servers") ? Response.json({ servers: [], found: [] }) : null;
globalThis.fetch = async (path) => {
  if (servers(path)) return servers(path);
  if (path.startsWith("api/models/status")) return Response.json({ models: revision ? [] : [{ id: `opencode/${saved}`, status: "error", fix }] });
  if (!revision) return new Promise((resolve) => { answer = resolve; });
  return Response.json({ models: [{ id: "new-model", name: "New model", offered: true }] });
};
const stale = catalog.read("opencode", { signal });
await new Promise((resolve) => setImmediate(resolve));
catalog.invalidate("opencode");
revision++;
const fresh = await catalog.read("opencode", { signal });
answer(Response.json({ models: [{ id: saved, name: "Old model" }] }));
assert.deepEqual(await stale, fresh);
assert.deepEqual(catalog.models.get("opencode"), [{ id: "new-model", name: "New model", offered: true }]);

globalThis.fetch = async (path) => servers(path) || (path.startsWith("api/models/status")
  ? Response.json({ models: [{ id: `opencode/${saved}`, status: "error", fix }] })
  : Response.json({ detail: { code: "runtime_unavailable", message: "Probe unavailable" } }, { status: 503 }));
assert.deepEqual(await catalog.read("opencode", { signal, fresh: true }), [{ id: saved, name: "team/model", unavailable: fix }]);

const { document } = await dom('<div id="iq-pop" tabindex="-1" hidden></div><button id="anchor"></button>');
globalThis.matchMedia = () => ({ matches: true, addEventListener() {}, removeEventListener() {} });
const { createIntel } = await import("../intel.js");
const runtime = { name: "opencode", health: { installed: true, logged_in: true } };
const world = {
  state: { runtimes: [runtime] },
  thread: () => ({ id: "one", project: "demo", chatId: "chat", session: { agent: "opencode" } }),
  project: () => ({ chatId: "chat" }),
  act: {},
};
const picker = createIntel({ world, PROJ: String, record() {}, onChange() {} });
const pop = document.querySelector("#iq-pop");
try {
  await picker.open("t:one", document.querySelector("#anchor"));
  const unavailable = pop.querySelector(`[data-dmodel="${saved}"]`);
  assert.equal(unavailable?.getAttribute("aria-disabled"), "true");
  assert.equal(unavailable.querySelector(".iq-d").textContent, fix);
  globalThis.fetch = async (path) => servers(path) || Response.json({ models: path.startsWith("api/models/status") ? [] : [{ id: "new-model", name: "New model", offered: true }] });
  picker.refreshModels("opencode");
  await new Promise((resolve) => setImmediate(resolve));
  assert.equal(pop.hidden, false);
  assert.equal(pop.querySelector(`[data-dmodel="${saved}"]`), null);
  assert.equal(pop.querySelector('[data-dmodel="new-model"] .iq-n')?.textContent, "New model");
} finally { picker.dispose(); }
