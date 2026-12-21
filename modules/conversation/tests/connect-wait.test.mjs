// A reload's first moments: Send turns into a spinner and the line keeps its words; "Connecting to XO…" only once it takes a while.
import assert from "node:assert/strict";
import { dom } from "../../../tests/lib/dom.mjs";
import { CONNECTING } from "../../../core/services/world/conn.js";
import { createConnectWait } from "../connect-wait.js";
import { createComposerTarget } from "../target.js";
import { createComposerControls } from "../composer-controls.js";

const { document } = await dom('<form><div id="target"></div><textarea id="say"></textarea><label></label><button id="send"></button></form>');
const say = document.querySelector("#say"), send = document.querySelector("#send"), target = document.querySelector("#target");
const MK = { view: "ws", say, send, target, label: document.querySelector("label") };
let block = CONNECTING, clock = 0;
/** @type {(() => void)[]} */
const timers = [];
let lapsed = 0;
const { hushed } = createConnectWait({ timeout: (fn, ms) => timers.push(() => { clock += ms; fn(); }), onLapse: () => lapsed++, now: () => clock });
const liveBlock = () => block;
const { targetLineRender } = createComposerTarget({
  MK, world: { state: { projects: [] } }, CH: { isChats: () => false }, PHONE: { matches: false }, PROJ: (p) => p,
  convThread: () => null, convProject: () => null, liveBlock, hushed, isBusy: () => false, sendWhileRunning: () => null, noun: (w) => w,
});
const { sendRender } = createComposerControls({
  MK, CH: { isChats: () => false }, IQ: {}, PHONE: { matches: false }, STOP_ICON: "", sessionOf: () => "",
  filesHere: () => ({ count: 0, busy: false, failed: false }), running: () => null, liveBlock, hushed,
});

say.value = "ship it";
targetLineRender(); sendRender();
assert.match(target.textContent, /To the Workspace coordinator/, "the line keeps its usual words while it connects");
assert.doesNotMatch(target.textContent, /Sending is paused/);
assert.ok(send.classList.contains("is-wait"), "Send shows the spinner");
assert.ok(send.querySelector(".spin"), "the spinner in the button");
assert.equal(send.disabled, true, "nothing sends before XO is there");
assert.equal(send.getAttribute("aria-label"), "Send · Connecting to XO", "a screen reader still hears why");
assert.equal(timers.length, 1, "one check at the end of the quiet time");

clock += 1000;
targetLineRender();
assert.doesNotMatch(target.textContent, /Sending is paused/, "a second in, still quiet");
assert.equal(timers.length, 1, "the quiet time isn't restarted by a redraw");

timers[0]();
assert.equal(lapsed, 1, "the composer redraws when the quiet time is over");
targetLineRender();
assert.match(target.textContent, /Sending is paused · Connecting to XO…/, "a slow connect says so");
assert.ok(send.classList.contains("is-wait"), "the spinner stays while it still connects");

block = "";
targetLineRender(); sendRender();
assert.match(target.textContent, /To the Workspace coordinator/);
assert.equal(send.classList.contains("is-wait"), false, "connected: the arrow again");
assert.equal(send.disabled, false);
assert.equal(send.getAttribute("aria-label"), "Send");

block = "XO's chat engine isn't running";
targetLineRender(); sendRender();
assert.match(target.textContent, /Sending is paused · XO's chat engine isn't running/, "other pauses are never hushed");
assert.equal(send.classList.contains("is-wait"), false, "and get no spinner");
console.log("connect-wait: ok");
