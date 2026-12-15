// @ts-check

// The Chats page's layout: a crisp greeting, rows on the composer's lines, one place for the panel's button.

import assert from "node:assert/strict";
import { sheet } from "../../../tests/lib/cascade.mjs";

const chats = sheet(new URL("../chats.css", import.meta.url));
const conv = sheet(new URL("../../conversation/conversation.css", import.meta.url));
const tokens = sheet(new URL("../../../core/ui/tokens.css", import.meta.url));

const frames = chats.match(/@keyframes cs-line\{((?:[^{}]*\{[^}]*\})*)\}/);
assert.ok(frames, "the greeting's lines take turns");
assert.doesNotMatch(frames[1], /transform|translate/,
  "a greeting animated by transform sits on an unsnapped layer at a half pixel and blurs; it fades only");

const row = chats.match(/\.chl-row\{([^}]*)\}/)?.[1] ?? "";
assert.match(row, /padding:0 calc\(var\(--comp-in\) \+ \(var\(--comp-ctl\) - var\(--ic\)\) \/ 2\)/,
  "the Workspace row's glyph stands on the composer's glyph line, its count ends on Send's");
assert.match(row, /gap:var\(--gap-icon\)/, "its words start where the composer's chip labels do");

assert.match(tokens, /--top-in:14px;/);
assert.match(conv, /\.top\[data-kind="project"\]\{[^}]*padding:var\(--top-in\) var\(--hg\)/);
const desk = chats.slice(chats.indexOf("@media (min-width:761px){"));
assert.match(desk, /\.app:is\(\[data-conv="chats"\],\[data-conv\^="c:"\]\) \.top\{[^}]*padding:var\(--top-in\) var\(--hg\);/,
  "the panel's button keeps the Workspace bar's place on Chats and in a chat");
assert.match(desk, /\.app\[data-conv\^="c:"\] \.scroller\{padding-top:calc\(2 \* var\(--top-in\) \+ var\(--h-ctl\)\)\}/,
  "a chat's first message starts under the floating panel button, not behind it");

const back = conv.match(/(?:^|[}\s])\.top-back\{([^}]*)\}/)?.[1] ?? "";
assert.ok(back, "the back link has its base rule");
assert.doesNotMatch(back, /align-self/, "in the Workspace's one-row bar the back link centres on the title's line");
assert.match(conv, /\.top\[data-kind="thread"\]>\.top-back\{align-self:flex-start\}/, "over a thread's title it stays at the start");
console.log("chats page-css: ok");
