// A deleted project's page, and its threads', give way to the Workspace; every other page stays where it is.
import assert from "node:assert/strict";
import { createKernel } from "../../core/kernel/index.js";
import { boot, fakeBackend, runner, settle, thread } from "../../tests/storm-harness.mjs";
import { dom } from "../../tests/lib/dom.mjs";

const { t, done } = runner();
const chats = [{ id: "chat_ws", kind: "workspace" }, { id: "chat_p", kind: "project", project: "demo" }, { id: "chat_o", kind: "project", project: "other" }];

/** The app's navigation on `view`, and a way to delete a project as xo-space reports it. @param {string} view */
async function app(view) {
  const { document } = await dom('<div id="column"></div><div id="scroller" tabindex="-1"></div><textarea id="say"></textarea>');
  const { navigationModule } = await import("../foundation.js");
  const { createNavigationState } = await import("../navigation-state.js");
  const { createPlaceContext } = await import("../place-context.js");
  const be = fakeBackend({ "GET /chat/chats": () => ({ chats: [...chats] }), "GET /chat/chats/chat_o/threads": { threads: [] },
    "GET /chat/chats/chat_p/threads": { threads: [thread("cmsg_t")] } });
  const { world } = await boot(be);
  const location = createNavigationState("inbox"), kernel = createKernel();
  kernel.register({
    manifest: { id: "test.shell", version: "1.0.0", kernel: "^1.1.0", core: true, provides: ["world", "navigationState", "conversationSession", "placeContext"] },
    activate(ctx) {
      ctx.provide("world", world); ctx.provide("navigationState", location); ctx.provide("placeContext", createPlaceContext(world));
      ctx.provide("conversationSession", { composer: { say: document.getElementById("say") }, main: { scroller: document.getElementById("scroller") } });
    },
  });
  kernel.register(navigationModule);
  /** @type {(view: string) => void} */ let go = () => {};
  kernel.register({ manifest: { id: "test.go", version: "1.0.0", kernel: "^1.1.0", core: true, needs: ["navigation"] }, activate(ctx) { go = ctx.use("navigation").go; } });
  assert.deepEqual((await kernel.start()).failed, []);
  go(view);
  return { world, location, go, remove: async (id) => { be.push("chat", { data: { id, retired_at: "2026-12-22T12:00:00Z", why: "project_removed" } }); await settle(); } };
}

for (const view of ["p:demo", "t:cmsg_t"]) t(`${view} opens the Workspace once its project is deleted`, async () => {
  const { location, remove } = await app(view);
  await remove("chat_o");
  assert.equal(location.view(), view, "another project's deletion leaves it alone");
  await remove("chat_p");
  assert.equal(location.view(), "ws");
  assert.ok(!location.recent().includes(view), "Back doesn't lead to it");
});

t("pages that aren't the deleted project's stay", async () => {
  const { location, go, remove } = await app("p:demo");
  go("p:other");
  await remove("chat_p");
  assert.equal(location.view(), "p:other");
  go("p:new");
  await remove("chat_o");
  assert.equal(location.view(), "p:new", "a project just created and not listed yet isn't a deleted one");
  go("inbox");
  assert.equal(location.view(), "inbox");
});

await done();
