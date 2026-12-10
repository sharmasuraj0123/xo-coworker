// The Runtimes page reveals a single account and resets it on account changes or close.
import assert from "node:assert/strict";
import { createScope } from "../../../core/kernel/scope.js";
import { dom, same } from "../../../tests/lib/dom.mjs";
import { createRuntimeSettings } from "../settings.js";

const { document } = await dom('<section id="settings"><div data-page="runtimes"><div class="set-live"></div></div></section>');
const root = document.querySelector("#settings");
const scope = createScope();
const codex = { name: "codex", health: { logged_in: true, account: "acct-example-one" } };
const claude = { name: "claude_code", health: { logged_in: true, account: "acct-example-two" } };
let refresh = () => {};
const world = {
  state: { runtimes: [codex, claude] },
  act: { loadRuntimes: async () => {} },
  subscribe(fn) { refresh = fn; return () => {}; },
};
const life = {
  flow() {}, job() {}, settling() {}, err() {}, remote() {}, readRemotes() {}, sync() {},
  subscribe() { return () => {}; },
};
const screen = createRuntimeSettings({ world, scope, root, life, announce() {}, uninstall() {} });
try {
  screen.open();
  const row = root.querySelector('[data-key="rt:codex"]');
  const button = row.querySelector("[data-account-id]");
  assert.doesNotMatch(root.innerHTML, /acct-example/);
  button.focus();
  button.click();
  assert.equal(row.querySelector(".account-id-value").textContent, codex.health.account);
  assert.doesNotMatch(root.innerHTML, /acct-example-two/);
  same(document.activeElement, button, "the reveal keeps focus");

  codex.health.account = "acct-example-new";
  refresh();
  assert.doesNotMatch(root.innerHTML, /acct-example/);
  button.click();
  assert.equal(row.querySelector(".account-id-value").textContent, codex.health.account);
  screen.close();
  screen.open();
  assert.doesNotMatch(root.innerHTML, /acct-example/);
} finally {
  scope.dispose();
}
