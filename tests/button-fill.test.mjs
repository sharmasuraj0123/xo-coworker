// @ts-check

import assert from "node:assert/strict";
import { test } from "node:test";
import { publishedRules } from "./lib/css-snapshot.mjs";

const rules = publishedRules();

test("state tints do not bring back a coloured rim", () => {
  const allowed = /\.btn-pri|\.is-pri|\.xd-send|\.lp-f\.is-bad|aria-invalid|\.av-w|\.drop-veil|\.dg-|\.sc-dot|\.m-you\.is-failed|\.pr-ic/;
  const coloured = /--warn|--err|--danger|--accent|accent-rgb|245 166 35|230 131 136/;
  const rims = rules.filter(({ sel, declarations: rows }) => !allowed.test(sel)
    && rows.some(({ p, v }) => /^(border|border-color)$/.test(p) && coloured.test(v)));
  assert.deepEqual(rims.map(({ sel }) => sel), []);
});
