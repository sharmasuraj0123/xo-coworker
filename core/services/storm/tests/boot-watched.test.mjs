import assert from "node:assert/strict";
import { test } from "node:test";
import { createWorld } from "../../world/store.js";
import { fakeBackend, until } from "../../../../tests/storm-harness.mjs";

const messagesPath = "/chat/chats/chat_ws/messages";

test("a conversation watched before the chats are known loads its messages once the boot has read them", async (t) => {
  const backend = fakeBackend({
    ["GET " + messagesPath]: { messages: [{ id: "m1", seq: 1, chat_id: "chat_ws", author_kind: "owner", text: "Ship it", created_at: "2026-12-18T10:00:00Z" }] },
  });
  const world = createWorld();
  t.after(() => world.dispose());
  world.act.watch(["workspace"]);
  await until(() => backend.conns.length > 0);
  backend.push("snapshot", { data: { seq: 1 } });
  await until(() => world.state.loaded);
  await until(() => (world.state.timeline.workspace || []).length === 1);
  assert.equal(backend.count("GET", messagesPath), 1, "the Workspace's messages are read once");
});
