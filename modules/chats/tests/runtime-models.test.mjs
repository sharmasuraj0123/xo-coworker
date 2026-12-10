import assert from "node:assert/strict";
import { readRuntimeModels } from "../runtime-models.js";

// The picker reads servers' status for whichever runtime xo-space says uses them; none is named.
const asked = [];
const fix = "Start the model server. <exact>";
globalThis.fetch = async (path) => {
  asked.push(path);
  if (path === "api/chat/runtimes/alpha/model-servers") return Response.json({ servers: [], found: [] });
  if (path === "api/chat/runtimes/hermes/model-servers") return Response.json({ detail: { code: "unknown_runtime", message: "Unknown." } }, { status: 404 });
  if (path.endsWith("/model-servers")) return Response.json({ detail: { code: "no_model_servers", message: "None." } }, { status: 404 });
  if (path === "api/models/status?agent=alpha") return Response.json({ models: [{ id: "alpha/xo-box/m", status: "error", fix }] });
  return Response.json({ models: [{ id: "plain", name: "Plain" }] });
};
assert.deepEqual(await readRuntimeModels("alpha"), [{ id: "plain", name: "Plain" }, { id: "xo-box/m", name: "m", unavailable: fix }]);
assert.deepEqual(await readRuntimeModels("opencode"), [{ id: "plain", name: "Plain" }], "a runtime without servers shows its own list");
assert.ok(!asked.includes("api/models/status?agent=opencode"), "and no status is read for it");
await readRuntimeModels("alpha");
assert.equal(asked.filter((p) => p === "api/chat/runtimes/alpha/model-servers").length, 1, "xo-space is asked once per runtime");
assert.deepEqual(await readRuntimeModels("hermes"), [{ id: "plain", name: "Plain" }], "a runtime xo-space doesn't know there has no servers either");
await readRuntimeModels("hermes");
assert.equal(asked.filter((p) => p === "api/chat/runtimes/hermes/model-servers").length, 1, "and isn't asked again");
