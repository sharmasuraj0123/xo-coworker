// @ts-check

import assert from "node:assert/strict";
import { readdirSync } from "node:fs";
import { ORIGIN, sourcePath } from "../../../tools/conformance/css-publication.mjs";
import { resolveValue, valuesFor } from "../../../tests/lib/css-snapshot.mjs";
import { appMark } from "../app-marks.js";

let passed = 0;
const t = (name, fn) => { try { fn(); passed++; console.log("  ok  " + name); } catch (e) { console.error("  FAIL " + name + "\n" + e.stack); process.exitCode = 1; } };
const marks = readdirSync(new URL("../../../vendor/app-marks/", import.meta.url)).filter((f) => f.endsWith(".svg")).map((f) => f.slice(0, -4));

t("an app's mark is decoration beside its name; one without a mark shows its first letter", () => {
  assert.equal(appMark("gmail", "Gmail"), '<i class="apm apm-gmail" aria-hidden="true"></i>');
  assert.equal(appMark("linear", "linear"), '<i class="apm apm-letter" aria-hidden="true">L</i>');
});

t("every app mark is a local file the stylesheet draws", () => {
  assert.equal(marks.length, 13);
  for (const mark of marks) {
    // A one-colour mark is a mask filled with the text colour, so it follows the theme.
    const values = valuesFor(`.apm-${mark}`, mark === "vercel" ? "mask" : "background-image");
    assert.equal(values.length, 1, mark);
    const url = /^url\("([^"]+)"\)/.exec(String(values[0]))?.[1];
    assert.ok(url, `${mark} has a published URL`);
    assert.equal(new URL(url, ORIGIN).origin, new URL(ORIGIN).origin, `${mark} loads from XO itself`);
    assert.equal(sourcePath(new URL(url, ORIGIN)), `/vendor/app-marks/${mark}.svg`);
    assert.ok(appMark(mark, mark).includes(`apm-${mark}`), `${mark} is drawn by appMark`);
  }
});

t("a tile without a key is muted through the shared token", () => {
  assert.deepEqual(valuesFor('.app-tile[aria-disabled="true"]', "opacity"), [resolveValue("var(--opacity-muted)")]);
});

console.log(`${passed} passed`);
