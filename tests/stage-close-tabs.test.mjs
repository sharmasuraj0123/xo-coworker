// @ts-check

import assert from "node:assert/strict";
import { test } from "node:test";
import { stageFixture } from "./lib/stage-fixture.mjs";

test("every tab closes; + brings one of the panel's own back to its place; the last one closes the panel", async () => {
  const { panel, stage, storage } = await stageFixture();
  panel.open();
  /** @param {string} sel */
  const ids = (sel) => [...stage.querySelectorAll(sel)].map((el) => el.getAttribute(sel.includes("data-tool") ? "data-tool" : "data-tab"));
  const click = (/** @type {string} */ sel) => /** @type {HTMLElement} */ (stage.querySelector(sel)).click();
  const tabs = () => ids(".stg-tab[data-tab]");

  assert.deepEqual(tabs(), ["threads", "changes"]);
  assert.equal(ids("[data-tab-close]").length, 2, "Threads and Changes each have a ×");
  click('[data-tab-close="changes"]');
  assert.deepEqual(tabs(), ["threads"]);
  assert.deepEqual(ids(".stg-menu [data-tool]"), ["changes", "map", "shell"], "+ lists the closed tab first, then the tools");
  assert.deepEqual(JSON.parse(storage.get("xo-stage-tabs-1") ?? "{}").closed, ["changes"], "the closed tab is kept for next time");

  click('.stg-menu [data-tool="map"]');
  click('.stg-menu [data-tool="changes"]');
  assert.deepEqual(tabs(), ["threads", "changes", "map"], "it comes back to its place, before the tools");
  assert.equal(stage.querySelector('.stg-tab[data-tab="changes"]')?.getAttribute("aria-selected"), "true");

  click('[data-tab-close="threads"]');
  click('[data-tab-close="changes"]');
  assert.deepEqual(tabs(), ["map"]);
  click('[data-tab-close="map"]');
  assert.equal(stage.hidden, true, "closing the last tab closes the panel");
  panel.open();
  assert.deepEqual(tabs(), ["map"], "and it is still there when the panel opens again");
});
