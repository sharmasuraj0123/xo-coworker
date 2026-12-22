// @ts-check

import assert from "node:assert/strict";
import { test } from "node:test";
import { fileURLToPath } from "node:url";
import { templateElements } from "../tools/conformance/templates.mjs";
import { context, px } from "./lib/cascade.mjs";
import { declarationsFor, publishedRules, tokenValuesFor } from "./lib/css-snapshot.mjs";
import { resolveTokens } from "./lib/tokens.mjs";

const tokens = Object.fromEntries([...tokenValuesFor()].filter(([, value]) => /^\d+(?:\.\d+)?px$/.test(value))
  .map(([property, value]) => [property, Number.parseFloat(value)]));
const elements = templateElements(fileURLToPath(new URL("../", import.meta.url)));
const controls = new Set();
const add = (element, ignore) => {
  for (const name of element.classList) if (name && !ignore.test(name)) controls.add("." + name);
};
const roles = '[role="button"],[role="tab"],[role="option"],[role="menuitem"],[role="menuitemradio"],[role="switch"]';
for (const element of elements) {
  if (element.matches("button,summary,select")) add(element, /^(is|st|k|m|t|r|e)-/);
  if (element.matches(roles)) add(element, /^is-/);
  if (element.matches("a:not(.lk,.lp-ln,.cp-link)")) add(element, /^is-/);
}

const SCALE = new Set([24, 32, 40, 48, 56]);
const all = publishedRules();
const off = new Map();
for (const r of all) {
  const c = context(r, 1440);
  if (!c.active || c.cond || /data-density|\.is-sheet\b/.test(r.sel)) continue;
  const last = r.sel.split(/[\s>+~]+/).pop();
  if (/::?(before|after)|:(hover|active|focus)/.test(last)) continue;
  if (!(last.match(/\.[\w-]+/g) || []).some((k) => controls.has(k)) && !/^(button|summary|select)\b/.test(last)) continue;
  for (const d of r.declarations) {
    if (d.p !== "height" && d.p !== "min-height") continue;
    const v = px(resolveTokens(d.v), tokens);
    if (v == null || v === 0 || SCALE.has(v)) continue;
    off.set(`${r.f}: ${r.sel} { ${d.p} }`, v);
  }
}

test("desktop control and row heights are on the scale", () => {
  assert.ok(controls.size > 150, `the sweep found the app's controls (${controls.size})`);
  assert.deepEqual([...off], []);
});

const phone = (row) => row.context.some((scope) => scope.at === "media" && scope.params === "(max-width:760px)");

test("phone rows use the shared phone height steps", () => {
  const steps = new Set([36, 40, 48, 56]);
  const rowClass = /\.(nrow|prow|chl-row|hd-r|ar|ar-fold|ar-undo|syl-ln|ag-r|ch-r|tb-h|b-opt|set-row|iq-row|fl-r|cx-r|kr)(?![\w-])/;
  const sizes = declarationsFor((selector) => rowClass.test(selector)).filter((row) =>
    phone(row) && (row.property === "height" || row.property === "min-height"));
  const wrong = sizes.flatMap((row) => {
    const height = px(row.value, tokens);
    return height >= 36 && !steps.has(height) ? [row.context.at(-1).selector + " " + height] : [];
  });
  assert.deepEqual(wrong, []);
});
