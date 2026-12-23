// @ts-check
import assert from "node:assert/strict";
import { dom } from "../../tests/lib/dom.mjs";
import { requireHtml } from "../../core/platform/dom.js";
import { createNavigation } from "../navigation.js";
import { createNavigationState } from "../navigation-state.js";

await dom('<div id="column"></div><div id="scroller" tabindex="-1"></div><textarea id="say"></textarea>');
const location = createNavigationState("inbox");
const bus = { emit() {} };
const say = requireHtml("#say", "textarea"), scroller = requireHtml("#scroller");
const { go, back } = createNavigation({ location, bus, say, scroller, pageEl: () => null, convThread: () => null });

go("chats");
assert.equal(location.view(), "ws", "the retired Chats list opens the Workspace");
go("inbox");
go("c:old-chat");
assert.equal(location.view(), "ws", "an old plain chat link opens the Workspace");
back();
assert.equal(location.view(), "ws", "back from the Workspace goes nowhere");
console.log("ok  plain chats are retired: Chats and c: links open the Workspace");
