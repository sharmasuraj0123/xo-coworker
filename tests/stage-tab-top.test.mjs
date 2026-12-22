// @ts-check

import assert from "node:assert/strict";
import { test } from "node:test";
import { stageFixture } from "./lib/stage-fixture.mjs";

test("the tab that shows, clicked again with a page open inside it, goes back to its list", async () => {
  const { panel, stage } = await stageFixture();
  panel.page("thread", { in: "threads", title: () => "Thread", mount() {} });
  panel.open();
  const tab = (/** @type {string} */ id) => /** @type {HTMLElement} */ (stage.querySelector(`.stg-tab[data-tab="${id}"]`));

  const list = /** @type {HTMLElement} */ (stage.querySelector('.stg-views > [data-v="threads"]'));

  panel.show("thread", "t1");
  assert.equal(stage.dataset.stgPage, "thread", "a thread opens inside Threads");
  assert.equal(list.hidden, true);
  tab("threads").click();
  assert.equal(stage.dataset.stgPage, undefined, "clicking Threads leaves the thread");
  assert.equal(list.hidden, false, "and every thread shows again");
  assert.equal(tab("threads").getAttribute("aria-selected"), "true");

  panel.show("thread", "t1");
  tab("changes").click();
  tab("threads").click();
  assert.equal(stage.dataset.stgPage, "thread", "coming back from another tab keeps the thread it showed");
});
