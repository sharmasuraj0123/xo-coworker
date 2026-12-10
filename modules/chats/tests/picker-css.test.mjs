// @ts-check

// The new-chat picker: its five permission modes show whole, with no inner scroll to find the last one.

import assert from "node:assert/strict";
import { sheet } from "../../../tests/lib/cascade.mjs";

const chats = sheet(new URL("../chats.css", import.meta.url));
const iq = sheet(new URL("../../threads/intelligence.css", import.meta.url));

assert.match(iq, /\.iq-list\{[^}]*max-height:var\(--pop-list-h\)/, "a picker's list keeps its cap for long model lists");
assert.match(chats, /\.cs-pop \.iq-list:has\(> \.cs-mrow\)\{max-height:none;min-height:0\}/,
  "the permission modes are two lines each: under the list's cap a 900px window cuts off Rules only; the picker scrolls instead");
