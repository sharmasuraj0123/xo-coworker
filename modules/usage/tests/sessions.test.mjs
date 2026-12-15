// Sessions and Trends' numbers: the range, the search, the CSV, where a session's tokens went and each day's totals.
import assert from "node:assert/strict";
import { test } from "node:test";
import { fromFirst, projectOf, sessionsCsv, shownSessions, subagentTokens, tokenParts, trend } from "../sessions.js";

const NOW = Date.parse("2026-12-10T12:00:00Z");
/** @param {string} key @param {string} started_at @param {object} [extra] */
const session = (key, started_at, extra = {}) => ({
  id: key.split(":")[1], key, agent: key.split(":")[0], project: "sample", project_path: "/home/sample/sample", started_at,
  duration_sec: 600, model: "claude-opus-5-5", turns: 4, tokens: 1000, fresh: 100, output: 50, cache_read: 800, cache_write: 50,
  cost: 0.5, cost_known: true, tools: [], subagents: [], ...extra,
});
const report = {
  sources: [{ id: "claude_code", label: "Claude Code" }, { id: "codex", label: "Codex" }],
  sessions: [
    session("claude_code:old", "2026-12-03T23:59:00.000Z"),
    session("codex:mid", "2026-12-08T10:00:00.000Z", { model: "gpt-6.2-sol", project: "other", project_path: "/home/sample/other" }),
    session("claude_code:new", "2026-12-10T09:00:00.000Z", { cost: null, cost_known: false, tokens: null, fresh: null, output: null,
      cache_read: null, cache_write: null }),
    session("claude_code:edge", "2026-12-04T00:00:00.000Z", { project: '=HYPERLINK("x")', project_path: "/a,b" }),
  ],
  daily_models: [
    { day: "2026-12-03", agent: "claude_code", tokens: 7, cost: 1 },
    { day: "2026-12-04", agent: "claude_code", tokens: 100, cost: 1 },
    { day: "2026-12-08", agent: "codex", tokens: 300, cost: 2 },
    { day: "2026-12-08", agent: "codex", tokens: 50, cost: null },
    { day: "2026-12-10", agent: "claude_code", tokens: 10, cost: 0.25 },
  ],
  daily_sessions: [
    { day: "2026-12-08", agent: "codex", session_key: "codex:mid", tokens: 300 },
    { day: "2026-12-08", agent: "codex", session_key: "codex:mid", tokens: 50 },
    { day: "2026-12-08", agent: "claude_code", session_key: "claude_code:edge", tokens: 1 },
    { day: "2026-12-10", agent: "claude_code", session_key: "claude_code:new", tokens: 10 },
  ],
};

test("the range keeps sessions started in its last days, newest first", () => {
  assert.deepEqual(shownSessions(report, 7, "", NOW).map((s) => s.id), ["new", "mid", "edge"], "4 Dec is the first of 7 days to 10 Dec");
  assert.deepEqual(shownSessions(report, 30, "", NOW).map((s) => s.id), ["new", "mid", "edge", "old"]);
});

test("the search matches every word against project, runtime, model and id", () => {
  assert.deepEqual(shownSessions(report, 30, "codex", NOW).map((s) => s.id), ["mid"], "by runtime");
  assert.deepEqual(shownSessions(report, 30, "GPT-6.2", NOW).map((s) => s.id), ["mid"], "by model, as people read it");
  assert.deepEqual(shownSessions(report, 30, "claude  sample", NOW).map((s) => s.id), ["new", "old"], "every word must match");
  assert.deepEqual(shownSessions(report, 30, "nothing-like-it", NOW), []);
});

test("the CSV has every column, empties for unknown figures, and can't run as a formula", () => {
  const lines = sessionsCsv(report, shownSessions(report, 7, "", NOW)).split("\r\n");
  assert.equal(lines[0], "started_at,runtime,project,project_path,model,duration_sec,turns,tokens,input,output,"
    + "cache_read,cache_write,cost_usd,cost_known,subagents,session_id");
  assert.equal(lines.length, 4);
  assert.equal(lines[1], "2026-12-10T09:00:00.000Z,Claude Code,sample,/home/sample/sample,claude-opus-5-5,600,4,,,,,,,false,0,new");
  assert.equal(lines[3], `2026-12-04T00:00:00.000Z,Claude Code,"'=HYPERLINK(""x"")","/a,b",claude-opus-5-5,600,4,1000,100,50,800,50,0.5,`
    + "true,0,edge");
});

test("a session's tokens split most first, and its sub-agents add up", () => {
  assert.deepEqual(tokenParts(report.sessions[0]), [
    { label: "Cache read", n: 800 }, { label: "Input", n: 100 }, { label: "Output", n: 50 }, { label: "Cache write", n: 50 }]);
  assert.deepEqual(tokenParts(report.sessions[2]), [], "a runtime that doesn't split them shows none");
  const parent = session("claude_code:p", "2026-12-10T09:00:00.000Z", {
    subagents: [{ id: "p/a", tokens: 300, turns: 2, cost: null, cost_known: false }, { id: "p/b", tokens: 200, turns: 1, cost: 0, cost_known: true }],
  });
  assert.equal(subagentTokens(parent), 500);
});

test("each day's tokens, sessions and cost, by runtime, over the range", () => {
  const t = trend(report, 7, NOW);
  assert.deepEqual(t.days, ["2026-12-04", "2026-12-05", "2026-12-06", "2026-12-07", "2026-12-08", "2026-12-09", "2026-12-10"]);
  assert.deepEqual(t.agents, ["codex", "claude_code"], "the runtime that used most comes first");
  assert.deepEqual(t.tokens.get("codex"), [0, 0, 0, 0, 350, 0, 0]);
  assert.deepEqual(t.tokens.get("claude_code"), [100, 0, 0, 0, 0, 0, 10], "a day before the range is left out");
  assert.deepEqual(t.sessions.get("codex"), [0, 0, 0, 0, 1, 0, 0], "a session counts once a day");
  assert.deepEqual(t.sessions.get("claude_code"), [0, 0, 0, 0, 1, 0, 1]);
  assert.deepEqual(t.cost, [1, null, null, null, 2, null, 0.25]);
  assert.deepEqual(t.costPartial, [false, false, false, false, true, false, false], "a day with unpriced tokens says so");
  assert.equal(t.first, "2026-12-04");
  assert.equal(trend(report, 90, NOW).first, "2026-12-03", "the records may start after the range does");
});

test("a thread's worktree counts for its project", () => {
  assert.equal(projectOf({ project: "thread-abc", project_path: "/home/sample/app/.xo/worktrees/thread-abc" }), "app");
  assert.equal(projectOf({ project: "app", project_path: "/home/sample/app" }), "app");
});

test("Trends draw from the first record, a week at least", () => {
  const t = fromFirst(trend(report, 90, NOW));
  assert.equal(t.days[0], "2026-12-03", "no run of empty days before the records start");
  assert.equal(t.days.length, 8);
  assert.equal(t.cost.length, 8);
  for (const line of t.tokens.values()) assert.equal(line.length, 8);
  assert.equal(fromFirst(trend(report, 7, NOW)).days.length, 7, "a week stays a week");
});
