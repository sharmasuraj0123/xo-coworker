// @ts-check
import {
  document, assert, window, setImmediate, storage, blockedStorage, setPhone,
} from "./environment.mjs";
import {
  press, fold,
} from "./startup-and-chats.mjs";
const jump = document.querySelector("#jump");
const app = document.querySelector("#app");
press("#side-jump");
assert.equal(jump.hidden, false, "The visible sidebar search opens Jump");
press("#side-jump");
assert.equal(jump.hidden, true);
const key = (/** @type {string} */ name, mods = {}) => {
  const event = Object.assign(new window.Event("keydown", { cancelable: true }), { key: name, altKey: false, ctrlKey: false, metaKey: false, shiftKey: false, ...mods });
  window.dispatchEvent(event);
  return event;
};
assert.equal(key("b", { metaKey: true, shiftKey: true }).defaultPrevented, true);
assert.ok(app.classList.contains("side-folded"));
assert.equal(fold.getAttribute("aria-expanded"), "false");
key("b", { metaKey: true, shiftKey: true });
assert.ok(!app.classList.contains("side-folded"));
assert.equal(key("k", { metaKey: true }).defaultPrevented, true, "boot registers the Jump shortcut");
assert.equal(jump.hidden, false);
await new Promise((resolve) => setImmediate(resolve));
assert.equal(app.inert, true, "the app's Jump layer holds the application inert");
const jumpField = document.querySelector("#jump-q");
Object.defineProperty(jumpField, "tabIndex", { value: 0 });
fold.focus();
assert.equal(key("Tab").defaultPrevented, true, "the app's Jump layer traps Tab");
assert.ok(document.activeElement === jumpField, "Tab moves focus back into Jump");
assert.equal(key("Escape").defaultPrevented, true);
assert.equal(jump.hidden, true, "Escape dispatches through the app's Jump layer");
assert.equal(app.inert, false, "closing Jump returns the application to interaction");

fold.focus();
const shortcuts = document.querySelector("#keys");
assert.equal(key("?").defaultPrevented, true, "boot registers the Shortcuts key");
assert.equal(shortcuts.hidden, false);
assert.ok(document.activeElement === shortcuts.querySelector("[data-close]"), "opening Shortcuts focuses its close button");
key("Escape");
assert.equal(shortcuts.hidden, true, "Escape closes Shortcuts");
assert.ok(document.activeElement === fold, "closing Shortcuts restores the previous focus");
await new Promise((resolve) => setImmediate(resolve));

press("#set-side");
assert.equal(document.querySelector("#settings").hidden, false, "sidebar opens Settings");
press('#settings [data-set="appearance"]');
assert.equal(document.querySelector('#settings [data-page="appearance"]').hidden, false, "Appearance is the visible Settings page");
press('#mode-seg [data-mode="dark"]');
assert.equal(document.documentElement.dataset.theme, "dark", "choosing Dark applies it immediately");
assert.equal(storage.get("cv-theme"), "dark", "choosing Dark persists it");
assert.equal(document.querySelector('#mode-seg [data-mode="dark"]').getAttribute("aria-checked"), "true");
press('#flavour-seg [data-flavour="stone"]');
assert.equal(document.documentElement.dataset.flavour, undefined, "Stone removes the flavour override");
assert.equal(storage.get("cv-flavour"), "stone", "choosing Stone persists it");
press("#bubbles-tog");
assert.equal(document.documentElement.dataset.msgx, "bubbles");
assert.equal(document.documentElement.dataset.msgxTails, "");
assert.equal(storage.get("cv-bubbles"), "on");
assert.equal(document.querySelector("#bubbles-tog").getAttribute("aria-checked"), "true");
press("#bubbles-tog");
assert.equal(document.documentElement.dataset.msgx, undefined);
assert.equal(document.documentElement.dataset.msgxTails, undefined);
assert.equal(storage.get("cv-bubbles"), "off");

press("#theme");
assert.equal(document.documentElement.dataset.theme, "light", "the theme switch applies Light");
assert.equal(storage.get("cv-theme"), "light", "the theme switch persists Light");
assert.equal(document.querySelector("#theme").getAttribute("aria-checked"), "true");
assert.equal(document.querySelector('#mode-seg [data-mode="light"]').getAttribute("aria-checked"), "true", "the theme switch syncs Appearance");

blockedStorage.add("cv-theme");
press('#mode-seg [data-mode="dark"]');
assert.equal(document.documentElement.dataset.theme, "dark", "the chosen theme stays active for the session");
assert.equal(storage.get("cv-theme"), "light", "refusal leaves the persisted preference alone");
assert.equal(document.querySelector('#mode-seg [data-mode="dark"]').getAttribute("aria-checked"), "true");
const modeRow = document.querySelector("#mode-seg").closest(".set-row");
assert.match(modeRow.querySelector('.set-err[role="alert"]').textContent, /this browser won't keep it after a reload/);
blockedStorage.delete("cv-theme");
press('#mode-seg [data-mode="dark"]');
assert.ok(!modeRow.querySelector(".set-err"), "the inline error clears after a successful write");
assert.equal(document.documentElement.dataset.theme, "dark");
const settings = document.querySelector("#settings");
const settingsClose = document.querySelector("#set-x");
Object.defineProperty(settingsClose, "tabIndex", { value: 0 });
fold.focus();
assert.equal(key("Tab").defaultPrevented, false, "desktop Settings leaves Tab to the browser");
key("Escape");
assert.equal(settings.hidden, true, "Escape closes the app's Settings layer");
await new Promise((resolve) => setImmediate(resolve));

setPhone(true);
const settingsOpener = document.querySelector("#set-phone");
settingsOpener.focus();
press("#set-phone");
assert.equal(settings.hidden, false, "the phone button opens Settings");
await new Promise((resolve) => setImmediate(resolve));
const home = document.querySelector("#inbox");
assert.equal(home.inert, true, "Settings holds the background inert");
fold.focus();
assert.equal(key("Tab").defaultPrevented, true, "phone Settings traps Tab");
assert.ok(settings.contains(document.activeElement), "Tab moves focus into Settings");
key("Escape");
assert.equal(settings.hidden, true);
assert.equal(home.inert, false, "closing Settings releases the background");
assert.ok(document.activeElement === settingsOpener, "closing Settings restores the phone opener");

press('#projects [data-go="p:demo"]');
assert.ok(document.querySelector("#since .sl"), "the project header paints Since through the active module");
press("#nv-inbox");
const sinceHome = document.querySelector('#hm-since [data-since-open]');
assert.ok(sinceHome, "the enabled module paints the Inbox catch-up");
const homeBody = document.querySelector("#hm-body");
assert.ok(homeBody);
press("#nv-arts");
const gallery = document.querySelector("#arts");
const gallerySearch = gallery.querySelector("#arts-q");
assert.ok(gallerySearch, "the main Artifacts route paints its contributed page");
press("#nv-inbox");
assert.ok(document.querySelector("#hm-body") === homeBody, "returning from Artifacts preserves the mounted Inbox controls");
press('#projects [data-go="p:demo"]');

export {
  key, app, settings, settingsOpener,
};
