// @ts-check
import {
  setImmediate, flushFrames, document, assert, storage, lastHomeVisit,
  checkConversationFileRoutes, stream, encoder, window, runtimeWrites,
} from "./environment.mjs";
import {
  press,
} from "./startup-and-chats.mjs";
import {
  key, settings, settingsOpener,
} from "./navigation-and-overlays.mjs";
press("#nv-lp");
await new Promise(setImmediate);
flushFrames();
const launchpadAction = document.querySelector('#lpp [data-lpp-open="demo"]');
assert.ok(launchpadAction, "the overview draws the real project action");
press('#lpp [data-lpp-open="demo"]');
const launchpadDialog = document.querySelector("#lq");
assert.equal(launchpadDialog.open, true, "the overview's action opens the production Launchpad dialog");
launchpadDialog.querySelector("[data-lq-close]").click();
press("#nv-inbox");

assert.ok(JSON.parse(storage.get("xo-seen")).home > lastHomeVisit, "Home records its visit in the app's Since store");
await checkConversationFileRoutes(press, flushFrames, key, (path) => {
  const data = { project_id: "demo", kind: "create", path };
  stream.enqueue(encoder.encode(`event: file.version\ndata: ${JSON.stringify({ type: "file.version", data })}\n\n`));
});
const runtimeHost = settings.querySelector('[data-page="runtimes"] .set-live');
settingsOpener.focus();
press("#set-phone");
press('#settings [data-set="runtimes"]');
await new Promise(setImmediate);
assert.equal(runtimeHost.querySelectorAll(".rt-card").length, 2, "Settings lists the runtimes");
const runtimePref = runtimeHost.querySelector("[data-rtd-pref]");
runtimePref.value = "Use Codex for tests";
runtimePref.dispatchEvent(new window.Event("input", { bubbles: true }));
runtimePref.dispatchEvent(new window.Event("focusout", { bubbles: true }));
await new Promise(setImmediate);
assert.deepEqual(runtimeWrites.map(({ body }) => body.preferences), ["Use Codex for tests"], "leaving the field saves the preference");
runtimeWrites[0].response.resolve(runtimeWrites[0].body);
