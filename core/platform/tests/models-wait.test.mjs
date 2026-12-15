import assert from "node:assert/strict";
import { mock } from "node:test";
import { api } from "../api.js";

// No runtime is named in the request: every runtime's model list waits the same, the default read's 30 s.
globalThis.fetch = (_path, { signal }) => new Promise((_resolve, reject) => {
  signal.addEventListener("abort", () => reject(new DOMException("aborted", "AbortError")), { once: true });
});
const settle = () => new Promise((resolve) => setImmediate(resolve));
mock.timers.enable({ apis: ["setTimeout"] });
try {
  for (const runtime of ["codex", "opencode", "local_agent"]) {
    let outcome = null;
    api.models(runtime).then(() => { outcome = "answered"; }, (error) => { outcome = error.code; });
    mock.timers.tick(29_999);
    await settle();
    assert.equal(outcome, null, `${runtime}'s list is still awaited just before 30 s`);
    mock.timers.tick(2);
    await settle();
    assert.equal(outcome, "timeout", `${runtime}'s list gives up at the same time as every other's`);
  }
} finally { mock.timers.reset(); }
