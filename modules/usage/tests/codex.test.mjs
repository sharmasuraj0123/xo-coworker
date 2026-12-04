import assert from "node:assert/strict";
import { ApiError } from "../../../core/platform/http.js";
import { createUsagePage } from "../page.js";

let painted = "", attempts = 0;
const paints = [];
let code = "not_installed";
const page = createUsagePage({ paint: (_, html) => { painted = html; paints.push(html); } }, {
  runtimes: async () => [{ name: "codex", signedIn: true }],
  usage: async () => {
    attempts++;
    throw new ApiError(503, code, "POST /api/chat/runtimes/codex/install");
  },
});
const click = (key) => page.click({ closest: (sel) => sel === key ? {} : null });
await page.open();
assert.doesNotMatch(painted, /Codex|data-us-install/);
assert.match(painted, /No usage in the last 30 days/);
assert.doesNotMatch(painted, /\/api\//);
assert.equal(attempts, 1);

code = "usage_unavailable";
await page.open();
assert.ok(paints.some((html) => /Can't check Codex's usage right now\. Trying again…/.test(html)));
assert.match(painted, /Codex isn&#39;t responding/);
assert.match(painted, /data-us-retry/);
assert.equal(click("[data-us-retry]"), true);
await new Promise((resolve) => setTimeout(resolve, 0));
assert.equal(attempts, 5);
page.dispose();
