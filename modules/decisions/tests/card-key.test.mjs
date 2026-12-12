import assert from "node:assert/strict";
import test from "node:test";
import { boot, fakeBackend, thread, until } from "../../../tests/storm-harness.mjs";
import { askKey } from "../kit.js";

const keyOf = (world) => { const t = world.thread("a"); return t?.asks?.[0] ? askKey(t, t.asks[0]) : null; };
const ASK = { needs_you: "Which provider should I use?" };

test("a card keeps its dock key through a summary update; a new card in the same second gets a new one", async () => {
  const backend = fakeBackend({ "GET /chat/chats/chat_p/threads": { threads: [thread("a", { state: "needs_reply" })] } });
  const { world } = await boot(backend);
  try {
    await until(() => world.thread("a"));
    backend.push("card", { seq: 2, ts: "2026-12-11T15:00:59Z", chat_id: "chat_p", thread_ts: "a", data: { ts: "a", card: ASK } }, 2);
    await until(() => world.thread("a")?.card?.needs_you === ASK.needs_you);
    const first = keyOf(world);
    backend.push("thread", { seq: 3, ts: "2026-12-11T15:01:03Z", chat_id: "chat_p", thread_ts: "a", data: thread("a", { state: "needs_reply", summary: "Picks a mail provider", updated_at: "2026-12-11T15:01:03Z" }) }, 3);
    await until(() => world.thread("a")?.summary === "Picks a mail provider");
    assert.equal(keyOf(world), first, "a summary update keeps the card, so the draft and focus stay");
    backend.push("card", { seq: 4, ts: "2026-12-11T15:01:03Z", chat_id: "chat_p", thread_ts: "a", data: { ts: "a", card: ASK } }, 4);
    await until(() => world.thread("a")?.card?.seq === 4);
    assert.notEqual(keyOf(world), first, "a new card with the same words in the same second is a new card");
  } finally { world.dispose(); }
});

test("a read's card.seq keys the card; without one the key is today's", async () => {
  const backend = fakeBackend({ "GET /chat/chats/chat_p/threads": { threads: [
    thread("a", { state: "needs_reply", card: { ...ASK, seq: 7 } }), thread("b", { state: "needs_reply", card: ASK }),
  ] } });
  const { world } = await boot(backend);
  try {
    await until(() => world.thread("a") && world.thread("b"));
    assert.equal(world.thread("a").asks[0].id, "a:card:7");
    assert.equal(world.thread("b").asks[0].id, `b:${world.thread("b").lastAt}`);
  } finally { world.dispose(); }
});
