// @ts-check
import {
  document, assert, initialChats, setImmediate, flushFrames, window, modelReads, clipboard,
} from "./environment.mjs";
await import("../../modules/home/skeleton.js");
const firstHome = document.querySelector("#home");
const initialHome = firstHome.innerHTML;
assert.ok(firstHome.querySelector(".hm-sk"), "the Home skeleton supplies the initial page");
await import("../../boot.js");
const mainLatest = document.querySelector("#conv > .mx-down");
assert.ok(mainLatest, "the decorator mounts while the first world read is held");
assert.equal(mainLatest.classList.contains("is-on"), false, "the new control has no visible startup state");
assert.equal(document.querySelector("#conv").hidden, false, "a fresh load shows the Workspace's start while the first read is held");
assert.ok(document.querySelector("#app").hasAttribute("data-ws-start"));
assert.equal(document.querySelector("#app").dataset.view, "ws", "so a phone hides its page bar, and one menu button shows");
assert.equal(document.querySelector("#ws-head h2")?.textContent, "What should get done?", "its heading is there from the first frame");
assert.ok(document.querySelector("#dock").previousElementSibling === document.querySelector("#column"), "and the composer already sits under it");
assert.equal(firstHome.innerHTML, initialHome, "boot keeps the initial Home layout while the first read is held");
initialChats.resolve(Response.json({ chats: [
  { id: "workspace-chat", kind: "workspace" },
  { id: "project-chat", kind: "project", project: "demo" },
  { id: "catalog-chat", kind: "project", project: "catalog-test" },
] }));
const { default: kernel } = await import("../../js/app.js");
const { renderMarkdown } = await import("../../core/ui/markdown/markdown.js");
assert.match(renderMarkdown("![Diagram](https://example.org/diagram.png)"), /data-mx=/, "boot mounts media rendering for Markdown pictures");
const quotedPicture = "> ![Trace](out/trace.png)";
for (const project of ["demo", "catalog-test"]) {
  const html = renderMarkdown(quotedPicture, "p:" + project);
  assert.ok(html.includes('data-mx="prj:' + project + ':out/trace.png"'), "quoted media uses the rendering project's file route");
}
await new Promise((resolve) => setImmediate(resolve));
flushFrames();

const ringFixture = document.createElement("section");
ringFixture.innerHTML = '<div class="vw-body vw-diff" tabindex="0"></div>';
document.body.append(ringFixture);
const ringRegion = ringFixture.firstElementChild;
Object.defineProperty(ringRegion, "offsetParent", { value: ringFixture });
const ringMatches = ringRegion.matches.bind(ringRegion);
ringRegion.matches = (selector) => selector === ":focus-visible" || ringMatches(selector);
ringRegion.focus();
flushFrames();
assert.equal(ringFixture.querySelectorAll(".region-ring").length, 1, "boot installs one keyboard region ring");
ringRegion.blur();
assert.ok(!ringFixture.querySelector(".region-ring"), "boot clears the region ring when focus leaves");
ringFixture.remove();

const recipients = document.querySelector("#at-list");
recipients.innerHTML = '<li id="at-0" role="option" aria-selected="true">First</li>'
  + '<li id="at-1" role="option" aria-selected="false">Second</li>';
recipients.lastElementChild.dispatchEvent(new window.Event("pointermove", { bubbles: true }));
assert.equal(document.querySelector("#say").getAttribute("aria-activedescendant"), "at-1");
assert.deepEqual(Array.from(recipients.querySelectorAll('[aria-selected="true"]'), (node) => node.id), ["at-1"]);
recipients.firstElementChild.dispatchEvent(new window.Event("pointermove", { bubbles: true }));
recipients.replaceChildren();
document.querySelector("#say").removeAttribute("aria-activedescendant");

assert.equal(document.querySelector("#inbox").hidden, true, "boot starts on the Workspace, not the Inbox");
assert.equal(document.querySelector("#nv-ws").getAttribute("aria-current"), "page", "the Workspace row is current at boot");
assert.ok(document.querySelector("#app").hasAttribute("data-ws-start"), "a fresh load opens the Workspace on its start");
assert.equal(document.querySelector("#ws-head h2")?.textContent, "What should get done?");
assert.ok(document.querySelector("#dock").previousElementSibling === document.querySelector("#column"), "the composer sits under the heading");
await new Promise((resolve) => setImmediate(resolve));
assert.deepEqual(modelReads, ["/api/chat/runtimes/codex/models"], "the Home composer preloads its model names without opening the picker");
assert.equal(document.documentElement.dataset.theme, "light", "boot restores the stored mode");
assert.equal(document.documentElement.dataset.flavour, "onyx", "boot restores the stored flavour");

const press = (/** @type {string} */ selector, detail = 0, pointerType = "", modifiers = {}) => {
  const button = document.querySelector(selector);
  assert.ok(button, selector);
  button.dispatchEvent(Object.assign(new window.Event("click", { bubbles: true, cancelable: true }), { detail, pointerType, ...modifiers }));
};
const fold = document.querySelector("#side-fold");
fold.focus();
assert.ok(document.activeElement === fold, "the sidebar toolbar still has a focusable fold control");
fold.blur();
const sidebarMore = document.querySelector("#side-more");
press("#nv-more", 1);
assert.ok(document.activeElement === sidebarMore, "a pointer opens More with focus on the menu");
const moreItem = sidebarMore.querySelector("[role=menuitem]");
moreItem.dispatchEvent(new window.Event("pointermove", { bubbles: true }));
assert.ok(document.activeElement === moreItem, "moving onto a More item focuses it");
press("#nv-more");
press("#nv-more");
assert.ok(document.activeElement === sidebarMore.querySelector("[role=menuitem]"), "keyboard opening focuses the first More item");
press("#nv-more");

const threadActions = document.createElement("div");
threadActions.innerHTML = '<button data-tmenu="fixture-thread">Actions</button>'
  + '<div role="menu" class="tw-menu"><button role="menuitem">Move thread</button></div>';
document.querySelector("#app").append(threadActions);
press("[data-tmenu=fixture-thread]", 1);
assert.ok(document.activeElement === threadActions.lastElementChild, "a pointer opens thread actions with focus on the menu");
press("[data-tmenu=fixture-thread]");
press("[data-tmenu=fixture-thread]");
assert.ok(document.activeElement === threadActions.querySelector("[role=menuitem]"), "keyboard opening focuses the first thread action");
press("[data-tmenu=fixture-thread]");
threadActions.remove();

press("#nv-inbox");
const oldChatLink = document.createElement("button");
oldChatLink.dataset.go = "c:plain-chat";
document.querySelector("#app").append(oldChatLink);
oldChatLink.dispatchEvent(new window.Event("click", { bubbles: true, cancelable: true }));
assert.equal(document.querySelector("#app").dataset.conv, "ws", "plain chats are retired: an old chat link opens the Workspace");
oldChatLink.remove();
press("#nv-inbox");
press("#nv-ws");
assert.equal(document.querySelector("#nv-ws").getAttribute("aria-current"), "page", "the Workspace is its own sidebar place");
assert.equal(document.querySelector("#app").dataset.conv, "ws", "the shell tracks the active conversation");
assert.ok(!document.querySelector("#app").hasAttribute("data-ws-start"), "back on the Workspace later, the older chat stays");
assert.equal(document.querySelector("#ws-head").hidden, true);
assert.ok(document.querySelector("#dock").previousElementSibling === document.querySelector("#drop-veil"), "the composer is docked under the chat");
await new Promise(setImmediate);
flushFrames();
await new Promise(setImmediate);
const firstWorkspace = document.querySelector('#msgs [data-k="first-workspace-reply"]');
assert.match(firstWorkspace?.textContent ?? "", /The first message in Workspace/);
assert.ok(firstWorkspace.hasAttribute("data-noswipe"), "the first real conversation draw is decorated");
const message = document.createElement("div");
message.className = "m-them";
message.innerHTML = '<div class="mb"><div class="prose"><p>Run this:</p><div class="md-code"><div class="md-code-head">JavaScript <button data-copy>Copy</button></div><pre><code>const answer = 42;</code></pre></div><p>Then check it.</p></div></div>';
document.querySelector("#msgs").append(message);
const touch = (type, x, y) => Object.assign(new window.Event(type, { bubbles: true }), { touches: [{ clientX: x, clientY: y }] });
function copyMessage(/** @type {Element} */ paragraph) {
  const realTimeout = globalThis.setTimeout;
  /** @type {(() => void)[]} */
  const pressTimers = [];
  try {
    globalThis.setTimeout = (callback) => pressTimers.push(callback);
    paragraph.dispatchEvent(touch("touchstart", 50, 50));
  } finally {
    globalThis.setTimeout = realTimeout;
  }
  for (const callback of pressTimers) callback();
  press('.lp-menu [data-lp="copy"]');
}
copyMessage(message.querySelector("p"));
assert.deepEqual(clipboard, ["Run this:\n\nconst answer = 42;\n\nThen check it."], "long-press copies only the message text through boot's gesture wiring");
const copyCode = message.querySelector("[data-copy]");
copyCode.focus();
copyCode.click();
await new Promise(setImmediate);
assert.equal(clipboard.at(-1), "const answer = 42;", "boot's code button writes just the code to the clipboard");
assert.equal(copyCode.textContent, "Copied", "boot's code button acknowledges the write");
assert.ok(document.activeElement === copyCode, "copying code keeps focus on the button");
message.remove();
press("#nv-inbox");
assert.equal(document.querySelector("#nv-inbox").getAttribute("aria-current"), "page", "Inbox navigation opens the Inbox");
assert.equal(document.querySelector("#app").dataset.conv, "inbox", "the shell tracks the Inbox after navigation");
assert.ok(document.querySelector("#ws-head").closest("[hidden]"), "the Inbox hides the Workspace conversation");

export {
  kernel, press, fold, renderMarkdown, copyMessage,
  touch,
};
