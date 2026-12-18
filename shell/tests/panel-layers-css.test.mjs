// @ts-check

// The + menu hangs from the panel's bar over the tab below it, so nothing inside a tab may draw above the bar.

import assert from "node:assert/strict";
import { sheet } from "../../tests/lib/cascade.mjs";

const bar = sheet(new URL("../panel/bar/bar.css", import.meta.url));
const tabs = sheet(new URL("../panel/tabs/tabs.css", import.meta.url));
const diffs = sheet(new URL("../../css/diffs.css", import.meta.url));

/** @param {string} css @param {string} selector */
const rule = (css, selector) => {
  const at = selector.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
  return css.match(new RegExp(`(?:^|\\})\\s*${at}\\{([^}]*)\\}`))?.[1] ?? "";
};
assert.match(rule(bar, ".stg-bar"), /position:relative;z-index:var\(--z-raised\)/,
  "the bar is a layer of its own, and the + menu draws inside it");
assert.match(rule(diffs, ".vw-top"), /position:relative;z-index:3/, "a file viewer's header sits a layer up, for its pop under Save");
assert.match(rule(tabs, ".stg-views"), /isolation:isolate/,
  "the tabs' bodies are one sealed layer under the bar, so a viewer's header can't draw over the + menu");
console.log("ok panel layers: nothing in a tab draws over the + menu");
