// @ts-check

import assert from "node:assert/strict";
import { test } from "node:test";
import { pageHtml } from "../view.js";

const NOW = Date.parse("2026-12-10T12:00:00Z");
/** @import { Entry, PageState } from "../types" */

/** @param {Partial<Entry>} over @returns {Entry} */
const entry = (over) => ({ id: "0000000a", stored: true, at: NOW - 60_000, source: "github", icon: "github", title: "Fix the build",
  detail: ["GitHub", "sample"], quote: "", group: "need", action: { kind: "thread", project: "sample", ask: "Work on it" }, done: false, ...over });
/** @param {Partial<PageState>} over */
const page = (over) => pageHtml({ view: "open", filter: "all", entries: [], failed: "", checking: false,
  busy: new Set(), openCount: 0, now: NOW, ...over });

test("Open, a filter and Done each say when they're empty", () => {
  assert.match(page({}), /Nothing needs you/);
  assert.match(page({ filter: "github" }), /Nothing from here/);
  assert.match(page({ view: "done" }), /Nothing done yet/);
  assert.doesNotMatch(page({}), /data-ib="all"/, "no Mark all done with nothing to mark");
});

test("a stored row has its action and a Done button; a computed one only its action", () => {
  const stored = page({ entries: [entry({})], openCount: 1 });
  assert.match(stored, /Needs you/);
  assert.match(stored, /data-ib="thread"/);
  assert.match(stored, /data-ib="done"/);
  assert.match(stored, /data-ib="all"/);
  const computed = page({ entries: [entry({ id: "connector:github", stored: false, at: Number.NaN, action: { kind: "reconnect" } })] });
  assert.match(computed, /data-set-open="accounts"/);
  assert.doesNotMatch(computed, /data-ib="done"/);
  assert.doesNotMatch(computed, /data-ib="all"/);
});

test("Done lists what was done, each with Remove and no action", () => {
  const html = page({ view: "done", entries: [entry({ done: true })] });
  assert.match(html, /data-ib="remove"/);
  assert.doesNotMatch(html, /data-ib="thread"/);
});
