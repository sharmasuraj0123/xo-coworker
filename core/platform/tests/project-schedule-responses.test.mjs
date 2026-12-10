// @ts-check

import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { test } from "node:test";
import { api } from "../api.js";

const fixture = JSON.parse(readFileSync(new URL("./fixtures/project-schedule-responses.json", import.meta.url), "utf8"));
const project = "fixture";
const root = "/xo-projects/fixture";
const job = "sample check";
const schedule = "/schedules/sample%20check";
const clone = "/xo-projects/clones/cl_fixture";

/** A command job's runs that ended without an exit code: XO Space stopped, or it ran too long. */
const lostRuns = { ...fixture.runs, runs: [
  { ...fixture.runs.runs[0], status: "lost", returncode: null, duration_seconds: null, output_tail: "", reason: "the server stopped" },
  { ...fixture.runs.runs[0], status: "timed_out", returncode: -9, duration_seconds: 30.01 }] };
/** @type {import("../schedule-response-types").CommandJobBody} */
const commandBody = { kind: "command", name: "Sample check", description: null, project_id: "fixture",
  command: { command: "test --quick", timeout: 30 }, every_seconds: 86400, first_run_at: "2026-01-02T09:00:00+00:00", enabled: true };

/** @typedef {[string, string, () => Promise<unknown>, object, (value: Record<string, unknown>) => void]} Route */

/** @type {Route[]} */
const routes = [
  ["GET", root + "/file", () => api.projectFile(project, "README.md"), fixture.file, (v) => { v.content = null; }],
  ["GET", root + "/tree", () => api.projectTree(project), fixture.tree, (v) => { v.files = [{ name: 1 }]; }],
  ["PUT", root + "/file", () => api.saveProjectFile(project, "README.md", "a", null), fixture.saved, (v) => { v.unchanged = "no"; }],
  ["GET", root + "/versions", () => api.projectVersions(project, "README.md"), fixture.versions, (v) => { v.head = { commit: 0 }; }],
  ["GET", "/coworker" + root + "/paths", () => api.projectPaths(project), fixture.paths, (v) => { v.paths = [false]; }],
  ["GET", "/coworker" + root + "/search", () => api.projectSearch(project), fixture.search, (v) => { v.matches = [null]; }],
  ["POST", root + "/files/rename", () => api.renameProjectFile(project, "notes", "docs"), fixture.rename, (v) => { v.kind = null; }],
  ["POST", root + "/files/delete", () => api.deleteProjectFile(project, "README.md"), fixture.delete, (v) => { v.count = -1; }],
  ["POST", root + "/files/mkdir", () => api.mkdirProject(project, "docs"), fixture.folder, (v) => { v.relative_path = 1; }],
  ["POST", root + "/edits/edit_fixture/undo", () => api.undoProjectEdit(project, "edit_fixture"), fixture.undo,
    (v) => { delete v.version; }],
  ["GET", root + "/changes", () => api.projectChanges(project), fixture.changes, (v) => { v.total_files = "1"; }],
  ["GET", "/config/workspace", () => api.workspaceConfig(), fixture.workspace, (v) => { v.roots = { claude_code: 1 }; }],
  ["POST", "/files/mkdir", () => api.createProject({ path: "/home/example/fixture" }), fixture.created, (v) => { v.copied = null; }],
  ["POST", "/xo-projects", () => api.cloneProject({ id: project, url: "https://example.test/sample.git" }), fixture.clone,
    (v) => { v.state = "unknown"; }],
  ["GET", clone, () => api.cloneStatus("cl_fixture"), fixture.activeClone, (v) => { v.error = {}; }],
  ["DELETE", clone, () => api.cancelClone("cl_fixture"), fixture.cancelledClone, (v) => { v.finished_at = 0; }],
  ["GET", "/schedules", () => api.schedules(), { jobs: [fixture.job, fixture.agentJob] }, (v) => { v.jobs = [{}]; }],
  ["GET", schedule, () => api.schedule(job), fixture.job, (v) => { v.last_result = { status: "ok" }; }],
  ["GET", schedule + "/runs", () => api.scheduleRuns(job), fixture.runs, (v) => { v.runs = [{ type: "job.run" }]; }],
  ["GET", "/schedules", () => api.schedules(undefined, 14), { jobs: [fixture.liveAgentJob] }, (v) => { v.jobs = [{ ...fixture.liveAgentJob,
    schedule: { days: "weekdays" } }]; }],
  ["GET", schedule + "/runs", () => api.scheduleRuns(job), fixture.agentRuns, (v) => { v.runs = [{ fire_at: "x", thread: { ts: 1 } }]; }],
  ["GET", schedule + "/runs", () => api.scheduleRuns(job), lostRuns, (v) => { v.runs = [{ ...lostRuns.runs[0], duration_seconds: "1" }]; }],
  ["POST", "/schedules", () => api.createSchedule(commandBody), fixture.job, (v) => { v.command = { argv: "test", timeout: 30 }; }],
  ["PUT", schedule, () => api.updateSchedule(job, commandBody), fixture.job, (v) => { v.project_id = 1; }],
  ["POST", schedule + "/run", () => api.runSchedule(job), { ok: true, started: true, job: { ...fixture.job, running: true } },
    (v) => { v.job = { ...fixture.job, running: "yes" }; }],
  ["DELETE", schedule, () => api.deleteSchedule(job), { ok: true, deleted: job }, (v) => { v.deleted = null; }],
  ["GET", "/schedules/time-zone", () => api.scheduleZone(), fixture.zone, (v) => { v.tz = null; }],
  ["PUT", "/schedules/time-zone", () => api.setScheduleZone("Europe/London"), fixture.zone, (v) => { delete v.tz; }],
];

for (const [method, path, call, sample, alter] of routes) {
  test(`${method} ${path} checks the response before publishing it (${Object.keys(sample).join(",").slice(0, 40)})`, async ({ mock }) => {
    const invalid = { ...sample };
    alter(invalid);
    let value = sample;
    const fetches = mock.method(globalThis, "fetch", async (url, options) => {
      assert.equal(url.split("?")[0], "api" + path);
      assert.equal(options.method, method);
      if (path === "/xo-projects") {
        assert.deepEqual(JSON.parse(options.body), { project_id: project, repository_url: "https://example.test/sample.git", wait: false });
      }
      if (path === clone) assert.equal(options.body, undefined);
      return Response.json(value, { status: path === "/xo-projects" ? 202 : 200 });
    });
    assert.deepEqual(await call(), sample);
    value = invalid;
    await assert.rejects(call(), { code: "bad_answer" });
    assert.equal(fetches.mock.callCount(), 2);
  });
}

test("path stamps preserve the unchanged variant and send the requested stamp", async ({ mock }) => {
  mock.method(globalThis, "fetch", async (url) => {
    assert.equal(url, "api/coworker/xo-projects/fixture/paths?stamp=fixture-stamp");
    return Response.json(fixture.unchangedPaths);
  });
  assert.deepEqual(await api.projectPaths(project, { stamp: "fixture-stamp" }), fixture.unchangedPaths);
});

test("restores preserve the writer headers, confirmation and base version", async ({ mock }) => {
  mock.method(globalThis, "fetch", async (_url, options) => {
    assert.equal(new Headers(options.headers).get("X-XO-Restore-Of"), "version-old");
    assert.deepEqual(JSON.parse(options.body), { relative_path: "README.md", content: "a", base_version: null, confirm: "runs_code" });
    return Response.json(fixture.saved);
  });
  assert.deepEqual(await api.saveProjectFile(project, "README.md", "a", null, "runs_code", { restoreOf: "version-old" }), fixture.saved);
});
