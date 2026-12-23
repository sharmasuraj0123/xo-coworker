// The project sharing and removal readers pass xo-space's answers through, refuse malformed ones, and send what each write needs.
import assert from "node:assert/strict";
import { test } from "node:test";
import { SPACE_ID, projectSharingApi as api } from "../project-sharing-response.js";

const repo = "github.com/example-org/sample";
const status = {
  enabled: true, workspace_configured: true, reason: null, cadence: "running", last_poll_at: "2026-12-01T10:00:00Z",
  last_poll_ok: true, last_poll_status: 200, last_poll_offline: false,
  repos: { [repo]: { project: "sample", shared: true, available: false, members: 2, last_fetch_at: null, fetched: 0,
    pending_github: false, last_error: null, clone: null, auto_cloned_at: null, auto_clone_suppressed: false } },
  recent: [{ at: "2026-12-01T09:00:00Z", repo, kind: "fetched", detail: "3 commit(s)" }],
  own_workspace_id: "space-own", watch_branch: "main", projects_root: "/home/sample/work",
};
const commits = { project_id: "sample", branch: "main", source: "origin/main", behind: 1, path: "/home/sample/work/sample",
  commits: [{ hash: "a".repeat(40), subject: "Fix the login loop", author: "Sample Person", date: "2026-12-01T09:30:00+00:00" }] };
const members = { project_id: "sample", repo, own_workspace_id: "space-own",
  members: [{ workspace_id: "space-own", role: "owner", status: "active", bound: true }] };

const routes = [
  ["GET", "api/project-sharing/status", () => api.status(), status, { ...status, recent: [{ at: 1 }] }],
  ["POST", "api/project-sharing/check", () => api.check(), { ok: true, cadence: "running" }, { ok: "yes" }],
  ["GET", "api/xo-projects/sample/commits?limit=20", () => api.commits("sample"), commits, { ...commits, behind: -1 }],
  ["GET", "api/xo-projects/sample/members", () => api.members("sample"), members, { ...members, members: [{ role: "owner" }] }],
  ["POST", "api/xo-projects/sample/share", () => api.share("sample", "space-other"), { ok: true, repo }, { ok: true }],
  ["POST", "api/xo-projects/sample/revoke", () => api.revoke("sample", "space-other"), { ok: true, repo }, { ok: false, repo }],
  ["POST", "api/xo-projects/sample/apply", () => api.apply("sample"), { project_id: "sample", branch: "main", applied: 1, head: "b" },
    { project_id: "sample", branch: "main", applied: "1", head: "b" }],
  ["DELETE", "api/xo-projects/sample", () => api.remove("sample", "sample"), { project_id: "sample", removed: true },
    { project_id: "sample", removed: false }],
];

for (const [method, path, call, good, bad] of routes) {
  test(`${method} ${path} refuses a malformed answer`, async ({ mock }) => {
    let reply = good;
    mock.method(globalThis, "fetch", async (url, options) => {
      assert.equal(url, path);
      assert.equal(options.method, method);
      return Response.json(reply);
    });
    assert.deepEqual(await call(), good);
    reply = bad;
    await assert.rejects(call(), { code: "bad_answer" });
  });
}

test("a share and a revoke name the other Space in the body; a removal sends what was typed", async ({ mock }) => {
  const fetches = mock.method(globalThis, "fetch", async () => Response.json({ ok: true, repo }));
  await api.share("sample", "space-other");
  await api.revoke("sample", "space-other");
  const bodies = fetches.mock.calls.map((c) => JSON.parse(c.arguments[1].body));
  assert.deepEqual(bodies, [{ workspace_id: "space-other" }, { workspace_id: "space-other" }]);
  mock.method(globalThis, "fetch", async (_url, options) => {
    assert.deepEqual(JSON.parse(options.body), { confirm_project_id: "typed-name" });
    return Response.json({ detail: { code: "confirmation_required", message: "Type the project folder name." } }, { status: 400 });
  });
  await assert.rejects(api.remove("sample", "typed-name"), { code: "confirmation_required", message: "Type the project folder name." });
});

test("a Space ID is what xo-space accepts: no spaces, at most 100 characters", () => {
  for (const good of ["space-other", "owner:work_a1b2c3", "x".repeat(100)]) assert.ok(SPACE_ID.test(good), good);
  for (const bad of ["", "two words", "x".repeat(101), "tab\there"]) assert.ok(!SPACE_ID.test(bad), bad);
});

test("a removal outlasts the usual write deadline: a big project takes the server longer than that", async ({ mock }) => {
  mock.timers.enable({ apis: ["setTimeout"] });
  /** @type {(r: Response) => void} */ let answer = () => {};
  mock.method(globalThis, "fetch", (_url, { signal }) => new Promise((resolve, reject) => {
    answer = resolve;
    signal.addEventListener("abort", () => reject(signal.reason));
  }));
  const removing = api.remove("sample", "sample");
  mock.timers.tick(300000);
  answer(Response.json({ project_id: "sample", removed: true }));
  assert.deepEqual(await removing, { project_id: "sample", removed: true });
});
