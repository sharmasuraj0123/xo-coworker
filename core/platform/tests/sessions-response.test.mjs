// The sessions reader keeps every row it can read of xo-space's session telemetry and refuses an answer without sessions.
import assert from "node:assert/strict";
import { test } from "node:test";
import { sessionsApi } from "../sessions-response.js";

const session = {
  id: "s-1", key: "claude_code:s-1", agent: "claude_code", project: "sample", project_path: "/home/sample/sample",
  started_at: "2026-12-10T09:00:00.000Z", ended_at: "2026-12-10T09:30:00.000Z", duration_sec: 1800, model: "claude-opus-5-5",
  agent_version: "1.0.0", turns: 12, fresh: 100, output: 50, cache_read: 800, cache_write: 50, tokens: 1000, own_tokens: 900,
  total_tokens: 1000, tokens_known: true, unclassified: 0, breakdown_known: true, cost: 0.5, cost_known: true,
  tools: [{ name: "Bash", calls: 4, errors: 1 }, { name: "Edit" }],
  subagents: [{ id: "s-1/a", tokens: 100, own_tokens: 100, total_tokens: 100, turns: 2, cost: null, cost_known: false, unclassified: 0 }],
};
const report = {
  meta: { pricing_version: "2026-09-22", sources: [{ id: "claude_code", label: "Claude Code", available: true }, { id: 7 }] },
  totals: { sessions: 2 },
  daily_models: [{ day: "2026-12-10", agent: "claude_code", model: "claude-opus-5-5", tokens: 1000, cost: 0.5, cost_known: true },
    { day: "2026-12-10", agent: "codex", model: "x", tokens: -1, cost: null }],
  daily_sessions: [{ day: "2026-12-10", agent: "claude_code", session_id: "s-1", session_key: "claude_code:s-1", tokens: 1000 }],
  sessions: [session, { ...session, key: "claude_code:s-2", tokens: "lots" }],
  daily_tools: [],
};

test("GET api/xo/sessions.json keeps what it can read", async ({ mock }) => {
  const fetches = mock.method(globalThis, "fetch", async (url, options) => {
    assert.equal(url, "api/xo/sessions.json");
    assert.equal(options.method, "GET");
    return Response.json(report);
  });
  const read = await sessionsApi.report();
  assert.deepEqual(read.sources, [{ id: "claude_code", label: "Claude Code" }]);
  assert.deepEqual(read.sessions.map((s) => s.key), ["claude_code:s-1"], "a session it can't read costs only itself");
  assert.deepEqual(read.sessions[0].tools, [{ name: "Bash", calls: 4, errors: 1 }], "so does a tool");
  assert.equal(read.sessions[0].subagents.length, 1);
  assert.equal(read.daily_models.length, 1);
  assert.equal(read.daily_sessions[0].session_key, "claude_code:s-1");
  assert.equal(fetches.mock.callCount(), 1);
});

test("a session whose usage is unknown comes through with nulls", async ({ mock }) => {
  const unknown = { ...session, tokens: null, fresh: null, output: null, cache_read: null, cache_write: null, cost: null, cost_known: false };
  mock.method(globalThis, "fetch", async () => Response.json({ sessions: [unknown] }));
  const read = await sessionsApi.report();
  assert.equal(read.sessions[0].tokens, null);
  assert.deepEqual([read.sources, read.daily_models, read.daily_sessions], [[], [], []], "day rows and sources are optional");
});

test("an answer without sessions is refused", async ({ mock }) => {
  mock.method(globalThis, "fetch", async () => Response.json({ meta: {} }));
  await assert.rejects(sessionsApi.report(), { code: "bad_answer" });
});
