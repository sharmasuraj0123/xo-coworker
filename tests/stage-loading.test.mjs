// @ts-check

import assert from "node:assert/strict";
import { test } from "node:test";
import { stageFixture } from "./lib/stage-fixture.mjs";

test("a reload: the panel that was open is there before XO connects, a spinner where its tab will be", async () => {
  let loaded = false;
  const { panel, stage } = await stageFixture({ kept: { "xo-stage": JSON.stringify({ open: true }) }, ready: () => loaded });
  const wait = /** @type {HTMLElement} */ (stage.querySelector(".stg-wait"));
  assert.equal(stage.hidden, true, "nothing until the first render");

  panel.sync();
  assert.equal(stage.hidden, false, "open at once, as it was left");
  assert.equal(panel.isOpen, true);
  assert.equal(wait.hidden, false, "the spinner shows while it connects");
  assert.equal(wait.getAttribute("role"), "status");
  assert.match(wait.textContent ?? "", /Loading/, "a screen reader hears it");
  assert.deepEqual([...stage.querySelectorAll(".stg-tab[data-tab]")].map((el) => el.getAttribute("data-tab")), ["threads", "changes"],
    "its tabs are in place already");

  loaded = true;
  panel.sync();
  assert.equal(wait.hidden, true, "connected: the tab's own contents");
  assert.equal(stage.hidden, false);
});

test("before XO connects, a panel that was closed stays closed", async () => {
  const { panel, stage } = await stageFixture({ kept: { "xo-stage": JSON.stringify({ open: false }) }, ready: () => false });
  panel.sync();
  assert.equal(stage.hidden, true);
});
