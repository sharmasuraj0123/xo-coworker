// @ts-check

// Opening a chat: its answers wait for its prompts, so an answer never shows alone and then drops under its question.

import assert from "node:assert/strict";
import { dom } from "../../../tests/lib/dom.mjs";
import { chatOrder } from "../../../core/services/world/conversation.js";
import { createChats } from "../chats.js";

await dom('<div id="msgs"></div>');
let answer = () => {};
const said = { id: "m1", session_id: "n1", time_created: "2026-12-10T20:28:00Z", data: { role: "user" },
  parts: [{ id: "p1", data: { type: "text", text: "hey how is it going?" } }] };
globalThis.fetch = async (url) => {
  if (String(url).includes("api/messages/n1")) {
    await new Promise((ok) => { answer = ok; });
    return Response.json({ total: 1, offset: 0, messages: [said] });
  }
  return Response.json({ detail: "not here" }, { status: 404 });
};

const sessions = { s1: { id: "s1", role: "plain", agent: "opencode", state: "idle", native_id: "n1", cwd: "/home" } };
const turns = [{ id: "t1", session: "s1", at: "2026-12-10T20:28:01Z", origin: "user", wakes: [], status: "done" }];
const chats = createChats({
  world: {
    state: { sessions, projects: [], runtimes: [], turns: { list: (keep) => turns.filter(keep), blocksOf: () => [] } },
    project: () => null, onEvent() {}, act: { sentAt: () => ({ at: 1, seq: 2 }), noteSession() {} },
  },
  view: () => "c:s1", go() {}, announce() {}, heraldShow() {}, restore: () => false, schedule() {},
}, {
  cliName: (name) => name || "", turnHtml: (t) => `[turn ${t.id}]`, turnAv: () => "", chatOrder,
  heldShort: () => "", heldBadge: () => "", dayGroup: () => "", rowTime: () => "",
});
const read = () => chats.items("c:s1").map((item) => item.html).join("").replace(/<[^>]+>/g, " ").replace(/\s+/g, " ").trim();

chats.open("c:s1");
await new Promise((ok) => setTimeout(ok, 0));
assert.equal(read(), "Reading the chat…", "the first read shows no answer without its question");
answer();
await new Promise((ok) => setTimeout(ok, 0));
await new Promise((ok) => setTimeout(ok, 0));
assert.equal(read(), "hey how is it going? [turn t1]", "then the question and its answer arrive together");
