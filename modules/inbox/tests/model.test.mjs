// The Inbox's rules: noise, groups, actions, filter, badge, Mark all done's ids, broken connectors and failing jobs.
import assert from "node:assert/strict";
import { test } from "node:test";
import { badgeCount, brokenConnectors, failingJobs, grouped, isNoise, itemEntry, markable, openEntries, sourceCounts }
  from "../model.js";

const NOW = Date.parse("2026-12-10T12:00:00Z");
const name = (toolkit) => ({ gmail: "Gmail" })[toolkit] ?? toolkit;
let n = 0;
/** @param {Record<string, unknown>} over */
const item = (over) => ({ id: (n++).toString(16).padStart(8, "0"), ts: "2026-12-10T10:00:00Z", source: "api", kind: "note",
  title: "A note", body: "", project_id: null, pid: null, link: null, url: null, status: "new", key: null, ...over });

test("sessions, todos and file edits are noise; sharing, issues, apps and notes are not", () => {
  for (const [source, kind] of [["timeline", "session.started"], ["timeline", "todo.added"], ["timeline", "file.edited"], ["todos", "todo.blocked"]]) {
    assert.ok(isNoise(item({ source, kind })), kind);
  }
  for (const [source, kind] of [["sharing", "sharing.error"], ["issues", "issue.open"], ["connections", "gmail.email"], ["api", "note"]]) {
    assert.ok(!isNoise(item({ source, kind })), kind);
  }
});

test("each kind of item lands in its group with its action", () => {
  const cases = [
    [{ source: "sharing", kind: "sharing.fetched", project_id: "sample" }, "need", { kind: "apply", project: "sample" }, "sharing"],
    [{ source: "sharing", kind: "sharing.shared_with_you" }, "need", { kind: "add" }, "sharing"],
    [{ source: "sharing", kind: "sharing.error", project_id: "sample" }, "need", { kind: "check" }, "sharing"],
    [{ source: "sharing", kind: "sharing.revoked" }, "know", null, "sharing"],
    [{ source: "issues", kind: "issue.closed", project_id: "sample", url: "https://example.com/i/3" }, "know",
      { kind: "open", url: "https://example.com/i/3" }, "github"],
    [{ source: "connections", kind: "gmail.email", url: "https://example.com/m/1" }, "know", { kind: "open", url: "https://example.com/m/1" }, "apps"],
    [{ source: "api", kind: "note" }, "know", null, "other"],
  ];
  for (const [over, group, action, source] of cases) {
    const e = itemEntry(item(over), name);
    assert.equal(e.group, group, over.kind);
    assert.deepEqual(e.action, action, over.kind);
    assert.equal(e.source, source, over.kind);
    assert.ok(e.stored);
  }
});

test("a new issue starts a thread in its project with the GitHub panel's ask", () => {
  const e = itemEntry(item({ source: "issues", kind: "issue.open", project_id: "sample", title: "Issue #12 in sample: Login loops",
    url: "https://example.com/i/12", body: "labels: bug\nassignees: someone" }), name);
  assert.deepEqual(e.action, { kind: "thread", project: "sample", ask: "Work on issue #12, “Login loops”: https://example.com/i/12" });
  assert.deepEqual(e.detail, ["GitHub", "sample"]);
  assert.equal(e.quote, "labels: bug");
  assert.equal(e.url, "https://example.com/i/12", "its title opens the issue");
  assert.equal(itemEntry(item({ url: "javascript:alert(1)" }), name).url, "", "only a web address opens");
});

test("an app's item is named by its app", () => {
  assert.deepEqual(itemEntry(item({ source: "connections", kind: "gmail.email" }), name).detail, ["Gmail"]);
});

test("Needs you counts in the badge; Worth knowing and done items don't", () => {
  const entries = [
    itemEntry(item({ source: "sharing", kind: "sharing.error" }), name),
    itemEntry(item({ source: "issues", kind: "issue.open", project_id: "sample" }), name),
    itemEntry(item({ source: "issues", kind: "issue.open", project_id: "sample", status: "done" }), name),
    itemEntry(item({ source: "connections", kind: "gmail.email" }), name),
  ];
  assert.equal(badgeCount(entries), 2);
});

test("the filter keeps one source; groups are newest first, a connector with no time leading", () => {
  const older = itemEntry(item({ source: "issues", kind: "issue.open", project_id: "sample", ts: "2026-12-09T10:00:00Z" }), name);
  const newer = itemEntry(item({ source: "issues", kind: "issue.open", project_id: "sample", ts: "2026-12-10T10:00:00Z" }), name);
  const app = itemEntry(item({ source: "connections", kind: "gmail.email" }), name);
  const [broken] = brokenConnectors({ github: { status: "connected", username: "someone", valid: false } });
  const all = grouped([older, app, newer, broken], "all");
  assert.deepEqual(all.need.map((e) => e.id), [broken.id, newer.id, older.id]);
  assert.deepEqual(all.know.map((e) => e.id), [app.id]);
  const github = grouped([older, app, newer, broken], "github");
  assert.deepEqual([...github.need, ...github.know].map((e) => e.source), ["github", "github", "github"]);
  assert.deepEqual(grouped([older, app], "sharing"), { need: [], know: [] });
  assert.deepEqual(sourceCounts([older, app, newer, broken, itemEntry(item({}), name)]),
    { all: 5, sharing: 0, github: 3, apps: 1, automations: 0 });
});

test("Worth knowing leaves the Open view after a week; Needs you stays until acted on", () => {
  const old = "2026-12-01T10:00:00Z";
  const know = itemEntry(item({ source: "connections", kind: "gmail.email", ts: old }), name);
  const need = itemEntry(item({ source: "sharing", kind: "sharing.error", ts: old }), name);
  const fresh = itemEntry(item({ source: "connections", kind: "gmail.email" }), name);
  const done = itemEntry(item({ source: "sharing", kind: "sharing.error", status: "done" }), name);
  assert.deepEqual(openEntries([know, need, fresh, done], NOW).map((e) => e.id), [need.id, fresh.id]);
});

test("Mark all done sends only the server's open items under the filter, never what Cowork works out", () => {
  const issue = itemEntry(item({ source: "issues", kind: "issue.open", project_id: "sample" }), name);
  const share = itemEntry(item({ source: "sharing", kind: "sharing.error" }), name);
  const done = itemEntry(item({ source: "sharing", kind: "sharing.error", status: "done" }), name);
  const [broken] = brokenConnectors({ github: { status: "needs_auth", auth_method: "oauth" } });
  assert.deepEqual(markable([issue, share, done, broken], "all"), [issue.id, share.id]);
  assert.deepEqual(markable([issue, share, done, broken], "sharing"), [share.id]);
});

test("a connector counts as broken only once it was set up", () => {
  const app = (over) => ({ id: "gmail", slug: "GMAIL", display_name: "Gmail", schemes: [], status: "EXPIRED", connected_account_id: "ca_1",
    scheme: null, alias: null, supports_action_prefs: false, account_count: 1, workspace_enabled: true, pinned_account_ids: [], ...over });
  const apps = (...toolkits) => ({ key_configured: true, key_source: "file", toolkits, max_accounts_per_toolkit: 1 });
  const titles = (reads) => brokenConnectors(reads).map((e) => e.title);
  assert.deepEqual(titles({ github: { status: "needs_auth" }, vercel: { status: "needs_auth" }, gdrive: { remotes: [] },
    apps: apps(app({ status: "NEEDS_KEY", connected_account_id: null }), app({ id: "slack", status: "ACTIVE" })) }), []);
  assert.deepEqual(titles({ github: { status: "needs_auth", auth_method: "oauth", error: "expired" } }), ["GitHub needs signing in again"]);
  assert.deepEqual(titles({ vercel: { status: "needs_auth", error: "The Vercel session expired. Connect again." } }), ["Vercel needs signing in again"]);
  assert.deepEqual(titles({ onedrive: { remotes: [{ name: "work", type: "onedrive", complete: false }, { name: "home", type: "onedrive", complete: true }] } }),
    ["OneDrive account “work” isn't signed in"]);
  assert.deepEqual(titles({ apps: apps(app({}), app({ id: "notion", display_name: "Notion", workspace_enabled: false })) }), ["Gmail needs signing in again"]);
  const [gmail] = brokenConnectors({ apps: apps(app({})) });
  assert.deepEqual([gmail.group, gmail.action, gmail.source, gmail.stored], ["need", { kind: "reconnect" }, "apps", false]);
});

test("a command job that failed once is worth knowing; twice in a row it needs you; agents and good runs aren't listed", () => {
  const run = (status, ts) => ({ type: "job.run", ts, job_id: "j1", started_at: ts, finished_at: ts, status, trigger: null, returncode: 1 });
  const job = (over) => ({ id: "j1", name: "npm audit", enabled: true, running: false, description: null, every_seconds: 3600,
    next_run: null, last_result: run("failed", "2026-12-10T09:00:00Z"), kind: "command", project_id: "sample",
    command: { argv: ["npm", "audit"], timeout: 60 }, ...over });
  const once = failingJobs({ jobs: [job({})], runs: new Map([["j1", { job_id: "j1", log_path: null,
    runs: [run("failed", "2026-12-10T09:00:00Z"), run("ok", "2026-12-10T08:00:00Z")] }]]) });
  assert.deepEqual(once.map((e) => [e.title, e.group, e.action]), [["npm audit failed", "know", null]]);
  const twice = failingJobs({ jobs: [job({})], runs: new Map([["j1", { job_id: "j1", log_path: null,
    runs: [run("timed_out", "2026-12-10T09:00:00Z"), run("failed", "2026-12-10T08:00:00Z"), run("ok", "2026-12-10T07:00:00Z")] }]]) });
  assert.deepEqual(twice.map((e) => [e.title, e.group, e.detail]), [["npm audit failed twice in a row", "need", ["Automations", "sample"]]]);
  assert.equal(badgeCount(twice), 1);
  assert.deepEqual(failingJobs({ jobs: [job({ last_result: run("ok", "2026-12-10T09:00:00Z") }), job({ enabled: false }), job({ running: true }),
    job({ kind: "agent" })], runs: new Map() }), []);
});
