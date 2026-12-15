// @ts-check

import assert from "node:assert/strict";
import { test } from "node:test";
import { pageHtml } from "../view.js";

const NOW = Date.parse("2026-12-10T12:00:00Z");
/** @import { Entry, PageState } from "../types" */

/** @param {Partial<Entry>} over @returns {Entry} */
const entry = (over) => ({ id: "0000000a", stored: true, at: NOW - 60_000, source: "github", icon: "github", title: "Fix the build",
  detail: ["GitHub", "sample"], quote: "", group: "need", action: { kind: "thread", project: "sample", ask: "Work on it" }, done: false, url: "",
  ...over });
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

test("a row is its mark, then its name over one line of where and what, then its time", () => {
  const html = page({ entries: [entry({ quote: "labels: good first issue" })], openCount: 1 });
  const row = /<li class="ib-row"[^>]*>(.*?)<\/li>/s.exec(html)?.[1] ?? "";
  assert.match(row, /^<span class="ib-tile"/, "the mark leads, not the time");
  assert.match(row, /<small><span>GitHub<\/span><span>sample<\/span><span>labels: good first issue<\/span><\/small>/);
  assert.equal(row.match(/<small/g)?.length, 1, "two lines, whatever the entry carries");
  assert.ok(row.indexOf('class="ib-t"') > row.indexOf('class="ib-n"'), "the time sits after the name");
});

test("a row's title opens where it came from, in a new tab; one with no link stays words", () => {
  const html = page({ entries: [entry({ url: "https://github.com/sample/sample/issues/7" }), entry({ id: "0000000b", title: "No link" })],
    openCount: 2 });
  assert.match(html, /<a class="ib-ttl" href="https:\/\/github\.com\/sample\/sample\/issues\/7" target="_blank" rel="noopener noreferrer"[^>]*>Fix the build<\/a>/);
  assert.match(html, /<b class="ib-ttl">No link<\/b>/);
});
