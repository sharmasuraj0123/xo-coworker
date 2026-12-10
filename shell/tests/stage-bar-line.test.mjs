// @ts-check

// The panel's bar lines up with a page's top bar, and a frame's title with the rows under it.

import assert from "node:assert/strict";
import { sheet } from "../../tests/lib/cascade.mjs";

const bar = sheet(new URL("../panel/stage-bar.css", import.meta.url));
const conv = sheet(new URL("../../modules/conversation/conversation.css", import.meta.url));
const panel = sheet(new URL("../../css/panel.css", import.meta.url));

assert.match(conv, /\.top\[data-kind="project"\]\{[^}]*padding:var\(--top-in\) var\(--hg\);border-bottom:1px solid/,
  "a page's top bar: --top-in, a control, --top-in, then a hairline border");
const stg = bar.match(/\.stg-bar\{([^}]*)\}/)?.[1] ?? "";
assert.match(stg, /height:calc\(2 \* var\(--top-in\) \+ var\(--h-ctl\) \+ var\(--hair\)\)/,
  "the panel's bar is as tall as a page's top bar, so its divider continues that bar's border");
assert.match(stg, /padding:0 var\(--s-2\) var\(--hair\) var\(--pe\)/,
  "its buttons centre above the divider, on the top bar's control line, at a whole pixel");
assert.match(stg, /align-items:center/);
const phone = sheet(new URL("../phone-stage-bar.css", import.meta.url));
assert.match(phone, /\.stg-bar\{height:calc\(var\(--h-lg\) [^}]*padding-bottom:0\}/, "a phone's 40 px bar centres its buttons at a whole pixel");

const head = panel.match(/\.stage \.fr-h\{([^}]*)\}/)?.[1] ?? "";
const row = panel.match(/\.stage \.tg-b\{([^}]*)\}/)?.[1] ?? "";
assert.match(head, /padding:0 var\(--s-3\) 0 var\(--s-5\)/, "a frame's title starts where its rows' marks and group words do");
assert.match(row, /padding:0 0 0 var\(--s-2\)/, "a group's word sits --s-2 inside its row, on the rows' marks");
console.log("stage-bar-line: ok");
