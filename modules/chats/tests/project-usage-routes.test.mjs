// The project summary route preserves cache tokens and rejects incomplete numeric answers.
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { projectUsage } from "../../../core/platform/project-usage-response.js";
const snapshot = JSON.parse(readFileSync(new URL("../../../core/platform/tests/fixtures/openapi-routes.json", import.meta.url), "utf8"));
let answer = { input: 1, output: 2, cacheRead: 3, cacheWrite: 4, totalTokens: 10, sessionCount: 1,
  dailyBreakdown: [{ date: "2026-12-03", tokens: 10 }], sessions: [{ sessionId: "codex:p:storm:s", totalTokens: 10 }] };
let asked;
globalThis.fetch = async (url) => { asked = String(url); return Response.json(answer); };
assert.equal((await projectUsage("a/b", 7)).cacheRead, 3);
assert.match(asked, /xo-projects\/a%2Fb\/usage\/summary\?days=7/);
assert.ok(snapshot.paths["/api/xo-projects/{project_id}/usage/summary"].includes("GET"));
answer = { ...answer, cacheRead: null };
await assert.rejects(projectUsage("p", 7), /unexpected answer/);
answer = { ...answer, cacheRead: 3, dailyBreakdown: [{ date: "invalid", tokens: 10 }] };
await assert.rejects(projectUsage("p", 7), /unexpected answer/);
