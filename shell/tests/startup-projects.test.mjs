// Project rows paint during startup. Counts and routed messages must include stream updates.
import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import test from "node:test";
import { createScope } from "../../core/kernel/scope.js";
import { createWorld } from "../../core/services/world/store.js";
import { dom, same } from "../../tests/lib/dom.mjs";
import { fakeBackend, thread, until } from "../../tests/storm-harness.mjs";
import { createPlaceContext, PAGE_OF } from "../place-context.js";
import { createSideRows } from "../rail/rows.js";
import { workspaceRendererModule } from "../render.js";

const project = "/chat/chats/chat_p";
const firstReview = { id: "old", state: "open", title: "Old approval", thread_ts: "thread", chat_id: "chat_p" };
const nextReview = { ...firstReview, id: "new", title: "Current approval" };

test("startup keeps project positions while applying live changes to counts and routed history", async (t) => {
  const { document, window } = await dom(await readFile(new URL("../../index.html", import.meta.url), "utf8"), { wholeDocument: true });
  for (const selector of Object.values(PAGE_OF)) {
    if (document.querySelector(selector)) continue;
    const host = document.createElement("section");
    host.id = selector.slice(1);
    document.body.append(host);
  }
  const side = document.getElementById("side"), matches = side.matches.bind(side);
  t.mock.method(side, "matches", (selector) => selector === ":focus-within" ? side.contains(document.activeElement) : matches(selector));
  const threads = Promise.withResolvers(), review = Promise.withResolvers(), history = Promise.withResolvers();
  const oldThread = thread("thread", { session: {}, busy: false });
  const copy = { id: "copy", seq: 2, text: "Old copy", extra: { forwarded_from: { chat_id: "chat_ws", message_id: "original" } } };
  const backend = fakeBackend({
    "GET /chat/chats": { chats: [
      { id: "chat_ws", kind: "workspace" },
      { id: "chat_other", kind: "project", project: "other" },
      { id: "chat_p", kind: "project", project: "demo" },
    ] },
    "GET /chat/chats/chat_other/threads": { threads: [] },
    ["GET " + project + "/threads"]: () => threads.promise,
    ["GET " + project + "/messages"]: () => history.promise,
    "GET /chat/review": () => review.promise,
    "GET /chat/chats/chat_ws/hops": { hops: [{ id: "route", kind: "forward", chat_id: "chat_p" }] },
  });
  const world = createWorld(), timers = new Map();
  let nextTimer = 0;
  const scope = createScope({ timers: {
    setTimeout(fn) { timers.set(++nextTimer, fn); return nextTimer; },
    clearTimeout(id) { timers.delete(id); },
    setInterval, clearInterval,
  } });
  t.after(() => { scope.dispose(); world.dispose(); threads.resolve(); review.resolve(); history.resolve(); });
  const needItems = () => world.state.threads.flatMap((row) => row.asks.map((ask) => ({ admitted: true, group: "asking", t: row, ask })));
  const currentView = () => "inbox";
  const placeContext = createPlaceContext(world);
  const isBusy = (row) => row.busy;
  const rows = createSideRows(scope, {
    world, view: currentView, projects: placeContext.projects, convThread: placeContext.convThread, isBusy,
    D: { needItems }, pageCount: () => 0, isHeld: () => false,
    projectIcon: () => "", projectTint: () => 0, folded: () => false, askShort: ({ ask }) => ask.title,
  });
  const decisions = { D: { needItems }, pings() {}, Kit: { titleFor: () => "XO Space" } };
  const services = {
    world, currentView, placeContext, decisionPresentation: decisions, rail: { rows }, threadPresentation: { isBusy },
    conversationSession: { main: {} }, conversationContent: {}, redrawFocus: { restore() {} },
  };
  const places = { watch: () => () => {}, get: () => undefined, entries: () => [] };
  workspaceRendererModule.activate({
    ...scope, places, use: (key) => services[key], emit() {},
    on: (topic, render) => { if (topic === "app:render") scope.effect(() => world.subscribe(render)); },
  });

  backend.push("snapshot", { data: { seq: 1 } });
  await until(() => backend.count("GET", project + "/threads") === 1);
  const projectRow = () => document.querySelector('#projects [data-go="p:demo"]');
  const projectOrder = () => [...document.querySelectorAll("#projects .prow")].map(({ dataset }) => dataset.go);
  const row = projectRow();
  assert.ok(row, "project names paint before any thread list arrives");
  assert.deepEqual(projectOrder(), ["p:other", "p:demo"]);
  assert.equal(row.getAttribute("aria-label"), "demo");
  assert.equal(document.getElementById("nv-inbox").getAttribute("aria-label"), null, "the rail does not announce a false zero");
  assert.equal(world.state.loaded, false);
  const rowMatches = row.matches.bind(row);
  t.mock.method(row, "matches", (selector) => selector === ":focus-visible" || rowMatches(selector));
  row.focus();

  backend.push("thread", { seq: 3, data: { ...oldThread, title: "Live title" } });
  backend.push("review.decided", { seq: 4, data: { id: firstReview.id } });
  backend.push("review.opened", { seq: 5, data: nextReview });
  await until(() => world.state.lastSeq === 5);
  review.resolve({ items: [firstReview] });
  threads.resolve({ threads: [oldThread] });

  // the "Routed to" receipts' project reads don't hold the connect: they start once it has, and keep what arrives meanwhile
  await until(() => world.state.loaded);
  await until(() => backend.count("GET", project + "/messages") === 1);
  backend.push("message.updated", { seq: 6, chat_id: "chat_p", data: { id: copy.id, extra: { label: "Updated copy" } } });
  await until(() => world.state.lastSeq === 6);
  history.resolve({ messages: [copy] });
  await until(() => !!world.state.routed.original);
  assert.deepEqual(projectOrder(), ["p:other", "p:demo"], "counts update without changing the location of project buttons");
  same(projectRow(), row, "hydrate the existing project button");
  same(document.activeElement, row, "preserve focus on the early project button");
  assert.equal(world.thread("thread").title, "Live title");
  assert.equal(row.getAttribute("aria-label"), "demo. 1 needs you: Current approval");
  assert.equal(row.querySelector(".pr-w").textContent, "1");
  assert.deepEqual([...world.state.review.keys()], [nextReview.id]);
  assert.deepEqual(world.state.routed.original, [{ chat: "demo", messageId: copy.id }]);
  assert.equal(world.state.timeline.demo[0].extra.label, "Updated copy");

  side.dispatchEvent(new window.Event("pointerenter"));
  for (const run of [...timers.values()]) run();
  assert.deepEqual(projectOrder(), ["p:other", "p:demo"], "no order change while the pointer is in the rail");
  side.dispatchEvent(new window.Event("pointerleave"));
  for (const run of [...timers.values()]) run();
  assert.deepEqual(projectOrder(), ["p:other", "p:demo"], "keyboard focus also holds the order in place");
  row.blur();
  for (const run of [...timers.values()]) run();
  assert.deepEqual(projectOrder(), ["p:demo", "p:other"], "the initial priority order lands when the rail is idle");
  same(projectRow(), row, "the priority order moves the same button");
});
