// @ts-check

import assert from "node:assert/strict";
import { test } from "node:test";
import { declarationsFor, resolveValue, stylesheetRows, tokenValuesFor, valuesFor } from "./lib/css-snapshot.mjs";
import { stageFixture } from "./lib/stage-fixture.mjs";

const value = (selector, property) => declarationsFor(selector, property).find((row) =>
  !row.context.some((scope) => scope.at === "media"))?.value;

test("a page and the tabs' bodies share one cell, and the bar stays as tall as a page's top bar", () => {
  for (const [property, expected] of Object.entries({
    flex: "1", "min-height": "0", display: "grid", "grid-template": "minmax(0,1fr)/minmax(0,1fr)",
  })) assert.equal(value(".stg-views", property), expected, property);
  assert.equal(value(".stg-views>*", "grid-area"), "1/1", "a page lies over its tab's body, not under it");
  assert.equal(value(".stg-views>[hidden]", "display"), "none", "what doesn't show takes no room");

  const properties = {
    position: "relative", "z-index": "2", flex: "none", "box-sizing": "border-box",
    display: "flex", "align-items": "center", gap: "4px",
  };
  for (const [property, expected] of Object.entries(properties)) {
    assert.equal(resolveValue(value(".stg-bar", property)), expected, property);
  }
  assert.equal(value(".stg-bar", "height"), "calc(2 * var(--top-in) + var(--h-ctl) + var(--hair))");
  const bars = declarationsFor(".stg-bar", "height").filter((row) => !row.context.some((scope) => scope.at === "media"));
  assert.equal(bars.length, 1);
  assert.equal(value(".stg-pt", "align-items"), "center");
  assert.equal(resolveValue(value(".stg-pt", "gap")), "4px");
});

test("docked viewers use the panel width and do not hide the conversation dock", () => {
  const main = "body.viewer-open:not(.stage-open):not(.panel-open) .main";
  assert.ok(declarationsFor(main, "--rp").some((row) => row.value === "var(--vw)"));
  assert.ok(stylesheetRows.some((row) => row.property === "--sw" && resolveValue(row.value) === "360px"));
  assert.deepEqual(stylesheetRows.filter((row) => row.property === "--vw").map((row) => row.value), ["var(--sw)"]);
  assert.deepEqual(declarationsFor((selector) => /^body\.map-open.*\.main$/.test(selector), "--rp"), []);
  assert.ok(!declarationsFor("body.viewer-open .tdock", "display").some((row) => row.value === "none"));
});

test("the bar preserves control width and puts a tab's needs-you dot on its icon", () => {
  assert.equal(value(".stg-ic", "flex"), "none");
  assert.equal(value(".stg-ic", "display"), "grid");
  assert.equal(value(".stg-ic", "place-items"), "center");
  for (const property of ["width", "height"]) assert.equal(value(".stg-ic", property), "var(--h-ctl)");
  assert.equal(value(".stg-ti", "position"), "relative");
  const dot = ".stg-dot";
  assert.equal(value(dot, "position"), "absolute");
  for (const property of ["top", "right"]) assert.equal(value(dot, property), "calc(-1 * var(--hair))");
  for (const property of ["width", "height"]) assert.equal(value(dot, property), "var(--badge-dot)");
  assert.equal(tokenValuesFor().get("--badge-dot"), "calc(var(--ic) * 3 / 8)");
  assert.deepEqual(valuesFor(".stg-acts [data-stg-full]", "margin-left"), ["auto"], "Full size and Close keep to the right");
  assert.deepEqual(valuesFor(".fr-a", "flex"), ["none"]);
  assert.deepEqual(valuesFor(".fr-a", "margin-left"), ["auto"]);
});

test("the panel keeps one width, and a page opened in a tab slides over it and back", async () => {
  const { document, window, panel, stage, storage, animations, visit, shellKeys } = await stageFixture({ reduced: false });
  const { createFilesPage } = await import("../modules/files/page.js");
  const fileCalls = [];
  const viewer = { hasFile: true, file: { name: "notes.md" }, close: (opts) => fileCalls.push(opts), confirmClose: () => true };
  const files = { mount() {}, fold() {}, show() {}, hide: () => fileCalls.push("hidden"), reveal() {} };
  const filesPage = createFilesPage({ stage: panel, files, viewer, view: () => "p:one" });
  panel.page("files", filesPage.entry);
  panel.page("thread", { in: "threads", title: "Thread", mount() {} });
  const follow = stage.querySelector("[data-follow]");
  assert.equal(follow.firstElementChild.localName, "svg", "Follow leads with its icon");
  panel.open();

  const width = () => document.documentElement.style.getPropertyValue("--sw");
  assert.equal(width(), "576px");
  const hit = (target, key) => target.dispatchEvent(
    Object.assign(new window.Event("keydown", { bubbles: true, cancelable: true }), { key }),
  );
  hit(stage.querySelector(".stg-grip"), "ArrowLeft");
  assert.equal(width(), "592px");
  assert.equal(storage.get("xo-stage-w2"), "592");

  assert.equal(panel.show("files"), true);
  assert.equal(stage.dataset.stgPage, "files");
  assert.equal(stage.querySelector(".stg-pg").style.width ?? "", "");
  assert.equal(width(), "592px", "a page keeps the panel's width");
  assert.equal(stage.querySelector(".stg-pt .stg-name").textContent, "notes.md");
  assert.ok(stage.querySelector(".stg-pt .pg-lead + .stg-name"), "Files' own control leads its row");
  assert.equal(stage.querySelector('.stg-views > [data-v="threads"]').hidden, true, "the page covers the tab under it");
  stage.querySelector('[data-tab-close="files"]').click();
  assert.equal(stage.dataset.stgPage, undefined);
  assert.ok(fileCalls.some((call) => call?.restore === false), "closing Files' tab closes its file");
  assert.ok(fileCalls.includes("hidden"));

  assert.equal(stage.querySelector('.stg-tab[data-tab="changes"]').getAttribute("aria-selected"), "true", "the tab before it shows");

  stage.querySelector('.stg-tab[data-tab="threads"]').click();
  const threads = stage.querySelector('.stg-views > [data-v="threads"]');
  assert.equal(threads.hidden, false);
  panel.show("thread");
  assert.equal(stage.dataset.stgPage, "thread");
  const tokens = tokenValuesFor();
  const first = animations.find((animation) => animation.element.classList.contains("stg-pg"));
  assert.equal(first.timing.duration, Number.parseFloat(tokens.get("--d-sheet")));
  assert.equal(first.timing.easing, tokens.get("--ease"));
  const offset = resolveValue(tokens.get("--s-3"));
  assert.equal(first.frames[0].transform, "translateX(" + offset + ")");
  const preserved = document.createElement("i");
  threads.querySelector(".tg-box").append(preserved);
  panel.sync();
  assert.ok(preserved.isConnected, "the tab under a page is kept as it was");

  shellKeys(true);
  hit(stage, "Escape");
  assert.equal(stage.dataset.stgPage, "thread", "a key the shell owns is the shell's");
  shellKeys(false);
  hit(stage, "Escape");
  assert.equal(stage.dataset.stgPage, undefined, "Esc goes back to the tab");
  assert.equal(threads.hidden, false);
  assert.ok(animations.some((animation) => animation.frames[0].opacity === 1 && animation.frames[1].opacity === 0), "the page slides out");

  panel.show("thread");
  visit("home");
  assert.equal(stage.hidden, true);
  assert.equal(panel.button("home"), "");
  assert.equal(panel.show("files"), false);
  visit("p:two");
  assert.equal(stage.hidden, false);
  assert.equal(stage.dataset.stgPage, undefined);
  assert.equal(width(), "592px");
  stage.querySelector("[data-stg-close]").click();
  assert.equal(stage.hidden, true);
});
