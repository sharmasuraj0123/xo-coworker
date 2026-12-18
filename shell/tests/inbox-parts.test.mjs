import assert from "node:assert/strict";
import { test } from "node:test";
import { createScope } from "../../core/kernel/scope.js";
import { dom } from "../../tests/lib/dom.mjs";
import { workspaceRendererModule } from "../render.js";

test("the Inbox opens with your decisions, its own list below, in one scroller", async () => {
  const { document } = await dom(`<div id="app"><span id="pb-t"></span>
    <section id="inbox" hidden><div id="home"></div><div id="ib-list"></div></section>
    <section id="arts" hidden></section><section id="auto" hidden></section><section id="conv"></section></div>`);
  let view = "inbox";
  /** @type {string[]} */
  const drawn = [];
  const page = (id) => ({ id, owner: "test", render: (host) => drawn.push(`${id}@${host.id}`) });
  const pages = [page("home"), page("inbox"), page("artifacts")];
  const places = {
    has: () => true, watch: () => () => {}, get: (place, id) => place === "page" ? pages.find((p) => p.id === id) : undefined,
    entries: (place) => place === "page" ? pages : [],
  };
  const scope = createScope();
  let render = () => {};
  const services = {
    world: { state: { loaded: true, projects: [], threads: [] } }, currentView: () => view,
    placeContext: { convThread: () => null }, threadPresentation: { isBusy: () => false },
    decisionPresentation: { D: { needItems: () => [] }, pings() {}, Kit: { titleFor: () => "XO Space" } },
    rail: { rows() {} }, conversationSession: { main: {} }, conversationContent: { draw() { drawn.push("conversation"); } },
    redrawFocus: { restore() {} },
  };
  workspaceRendererModule.activate({
    ...scope, places, use: (key) => services[key], emit() {}, invalidate() {},
    on: (topic, fn) => { if (topic === "app:render") render = fn; },
  });
  try {
    render();
    assert.deepEqual(drawn, ["home@home", "inbox@ib-list"]);
    assert.equal(document.getElementById("inbox").hidden, false);
    assert.equal(document.getElementById("home").hidden, false);
    assert.equal(document.getElementById("ib-list").hidden, false);
    assert.equal(document.getElementById("conv").hidden, true);
    assert.equal(document.getElementById("app").dataset.view, "inbox");
    drawn.length = 0;
    view = "ws";
    render();
    assert.deepEqual(drawn, ["conversation"], "the Workspace chat is a conversation, not a page");
    assert.equal(document.getElementById("inbox").hidden, true);
    assert.equal(document.getElementById("conv").hidden, false);
  } finally {
    scope.dispose();
  }
});
