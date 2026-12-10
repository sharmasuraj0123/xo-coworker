// The Runtimes page reveals a single account and resets it on account changes or close.
import assert from "node:assert/strict";
import { createScope } from "../../../core/kernel/scope.js";
import { dom, same } from "../../../tests/lib/dom.mjs";
import { createRuntimeSettings } from "../settings.js";

const { document } = await dom('<section id="settings"><div data-page="runtimes"><div class="set-live"></div></div></section>');
const root = document.querySelector("#settings");
const scope = createScope();
const codex = {
  name: "codex", health: { logged_in: true, account: "acct-example-one" },
  lifecycle: { name: "codex", state: "signed_in", installed: true, signed_in: true, actions: [], email: "one@example.test" },
};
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
  assert.doesNotMatch(root.innerHTML, /acct-example|one@example\.test/);
  assert.equal(button.getAttribute("aria-label"), "Show Codex sign-in email");
  button.focus();
  button.click();
  assert.equal(row.querySelector(".account-id-value").textContent, codex.lifecycle.email);
  assert.doesNotMatch(root.innerHTML, /acct-example-two/);
  same(document.activeElement, button, "the reveal keeps focus");

  codex.lifecycle.email = "two@example.test";
  refresh();
  assert.doesNotMatch(root.innerHTML, /example\.test|acct-example/);
  button.click();
  assert.equal(row.querySelector(".account-id-value").textContent, codex.lifecycle.email);
  codex.lifecycle.email = null;
  refresh();
  assert.doesNotMatch(root.innerHTML, /example\.test|acct-example/);
  assert.equal(button.getAttribute("aria-label"), "Show Codex account ID");
  button.click();
  assert.equal(row.querySelector(".account-id-value").textContent, codex.health.account);
  screen.close();
  screen.open();
  assert.doesNotMatch(root.innerHTML, /acct-example/);
} finally {
  scope.dispose();
}
