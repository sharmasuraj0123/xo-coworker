// The inbox reader passes xo-space's items through, keeps keys it doesn't know, and refuses malformed answers.
import assert from "node:assert/strict";
import { test } from "node:test";
import { inboxApi } from "../inbox-response.js";

const item = {
  id: "0a1b2c3d", ts: "2026-12-10T09:40:00Z", source: "issues", kind: "issue.open", title: "Issue #12 in sample: a bug",
  body: "", project_id: "sample", pid: null, link: { view: "projects", project: "sample" }, url: "https://example.com/i/12",
  status: "new", key: "issue:sample:12", extra: "kept",
};
const list = { schema: 1, updated_at: "2026-12-10T09:40:00Z", counts: { new: 1, seen: 0, done: 0 }, items: [item] };

const routes = [
  ["GET", "api/inbox?status=open&limit=500", () => inboxApi.list("open"), list,
    { ...list, items: [{ ...item, status: "archived" }] }],
  ["PATCH", "api/inbox", () => inboxApi.setMany(["0a1b2c3d"], "done"), { updated: 1, missing: [] }, { updated: "1" }],
  ["PATCH", "api/inbox/0a1b2c3d", () => inboxApi.set("0a1b2c3d", "done"), { ...item, status: "done" }, { id: "0a1b2c3d" }],
  ["DELETE", "api/inbox/0a1b2c3d", () => inboxApi.remove("0a1b2c3d"), { item_id: "0a1b2c3d", deleted: true }, { deleted: true }],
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

test("Mark all done sends every id and the status in one body", async ({ mock }) => {
  const fetches = mock.method(globalThis, "fetch", async () => Response.json({ updated: 2, missing: [] }));
  await inboxApi.setMany(["0a1b2c3d", "1a1b2c3d"], "done");
  assert.deepEqual(JSON.parse(fetches.mock.calls[0].arguments[1].body), { ids: ["0a1b2c3d", "1a1b2c3d"], status: "done" });
});

test("an item without a link or url still reads", async ({ mock }) => {
  const bare = { ...item, link: null, url: null, project_id: null };
  mock.method(globalThis, "fetch", async () => Response.json({ ...list, items: [bare] }));
  assert.deepEqual((await inboxApi.list("done")).items, [bare]);
});
