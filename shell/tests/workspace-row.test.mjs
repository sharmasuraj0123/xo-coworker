import assert from "node:assert/strict";
import { test } from "node:test";
import { createScope } from "../../core/kernel/scope.js";
import { dom } from "../../tests/lib/dom.mjs";
import { createSideRows } from "../rail/rows.js";

async function rail() {
  const nav = ["ws", "inbox", "arts", "auto", "lp", "more"].map((place) => `<button id="nv-${place}"><span id="${place}-n"></span></button>`).join("");
  const { document } = await dom(`<aside id="side"><nav class="nav">${nav}<span id="ws-live"></span></nav><div id="projects"></div></aside>`);
  const side = document.getElementById("side"), matches = side.matches.bind(side);
  side.matches = (selector) => selector === ":focus-within" ? false : matches(selector);
  return document;
}

test("the Workspace row is on in the Workspace chat, and its coordinator lights its dot", async () => {
  const document = await rail();
  let view = "ws", busy = false;
  const needs = [];
  const scope = createScope();
  const sideRender = createSideRows(scope, ({ view: () => view,
    world: { state: { loaded: true, threads: [] }, act: { coordinatorBusy: (p) => p === "workspace" && busy } },
    D: { needItems: () => needs }, pageCount: () => 0,
    projects: () => [], convThread: () => null, isBusy: () => false, isHeld: () => false, askShort: () => "", projectIcon: () => "", folded: () => false,
  }));
  const dot = () => document.getElementById("ws-live")?.className;
  const label = () => document.getElementById("nv-ws")?.getAttribute("aria-label");
  try {
    sideRender(needs);
    assert.equal(document.getElementById("nv-ws")?.getAttribute("aria-current"), "page");
    assert.equal(dot(), "nr-live");
    busy = true;
    sideRender(needs);
    assert.equal(dot(), "nr-live is-working");
    assert.equal(label(), "Workspace, it is working");
    needs.push({ admitted: true, t: { host: true, project: "workspace" } });
    sideRender(needs);
    assert.equal(dot(), "nr-live is-waiting");
    assert.equal(label(), "Workspace, it needs you");
    needs.length = 0;
    busy = false;
    view = "inbox";
    sideRender(needs);
    assert.equal(label(), null);
    assert.equal(document.getElementById("nv-ws")?.hasAttribute("aria-current"), false);
    assert.equal(document.getElementById("nv-inbox")?.getAttribute("aria-current"), "page");
  } finally {
    scope.dispose();
  }
});

test("the Inbox row counts your decisions and the Inbox's own rows together", async () => {
  const document = await rail();
  let inbox = 0;
  const needs = [{ admitted: true, t: { project: "a" } }, { admitted: true, t: { project: "b" } }, { admitted: true, later: true, t: { project: "c" } }];
  const scope = createScope();
  const sideRender = createSideRows(scope, ({ view: () => "ws",
    world: { state: { loaded: true, threads: [] }, act: { coordinatorBusy: () => false } },
    D: { needItems: () => needs }, pageCount: (page) => page === "inbox" ? inbox : 0,
    projects: () => [], convThread: () => null, isBusy: () => false, isHeld: () => false, askShort: () => "", projectIcon: () => "", folded: () => false,
  }));
  const count = () => document.getElementById("inbox-n")?.textContent;
  const label = () => document.getElementById("nv-inbox")?.getAttribute("aria-label");
  try {
    sideRender(needs);
    assert.equal(count(), "2", "the decision parked for later doesn't count");
    assert.equal(label(), "Inbox, 2 need you");
    inbox = 6;
    sideRender(needs);
    assert.equal(count(), "8");
    assert.equal(label(), "Inbox, 8 need you");
    needs.length = 0;
    inbox = 0;
    sideRender(needs);
    assert.equal(count(), "");
    assert.equal(label(), "Inbox, nothing needs you");
  } finally {
    scope.dispose();
  }
});
