// Settings › Secrets: the masked list, Find, adding and replacing a value without keeping it, removing after asking, and the server's refusals.
import assert from "node:assert/strict";
import { createScope } from "../../../core/kernel/scope.js";
import { SETTINGS } from "../../../shell/overlays.js";
import { createSecrets } from "../secrets.js";
import { dom, settle } from "../../../tests/lib/dom.mjs";

let passed = 0;
const t = async (name, fn) => {
  try { await fn(); passed++; console.log("  ok  " + name); } catch (e) { console.error("  FAIL " + name + "\n" + e.stack); process.exitCode = 1; }
};

const MASK = "••••••";
const saved = (key) => ({ key, is_set: true, preview: MASK });
const list = { items: [saved("ANTHROPIC_API_KEY"), { key: "GITHUB_PAT", is_set: false, preview: null }, saved("SAMPLE_TOKEN")], total: 3 };

/** The page, its server answering from `routes` ("METHOD path" → body, a Response, or a function of the request body). */
async function page(routes) {
  const { window } = await dom(SETTINGS);
  const scope = createScope();
  const sent = [];
  globalThis.fetch = async (url, init = {}) => {
    const path = new URL(String(url), "http://local/").pathname.replace(/^\/api/, "");
    const key = `${init.method || "GET"} ${path}`;
    const body = init.body ? JSON.parse(String(init.body)) : null;
    sent.push([key, body]);
    const reply = routes[key];
    if (reply === undefined) return Response.json({ detail: "Not Found" }, { status: 404 });
    const value = typeof reply === "function" ? reply(body) : reply;
    return value instanceof Response ? value : Response.json(value);
  };
  const notices = [];
  const secrets = createSecrets({ announce: (text) => notices.push(text), scope });
  secrets.open();
  await settle();
  const live = document.querySelector('[data-page="secrets"] .set-live');
  /** Each row as "name | line | its buttons", grouped under its section's title. */
  const groups = () => Object.fromEntries([...live.querySelectorAll("section")].map((sec) => [sec.querySelector("h3").textContent,
    [...sec.querySelectorAll(".set-row")].map((r) => [...r.querySelectorAll(".set-l > b, .set-l > span, .acct-top button")]
      .map((n) => n.textContent.trim()).join(" | "))]));
  const $ = (selector) => live.querySelector(selector);
  const click = async (selector) => { $(selector).click(); await settle(); };
  const type = async (selector, value) => {
    $(selector).value = value;
    $(selector).dispatchEvent(new window.Event("input", { bubbles: true }));
    await settle();
  };
  const submit = async () => {
    $("form[data-sec-form]").dispatchEvent(new window.Event("submit", { bubbles: true, cancelable: true }));
    await settle();
  };
  return { live, groups, $, click, type, submit, sent, notices, scope };
}

await t("saved secrets show only the server's mask and who reads them; one without a value is expected", async () => {
  const p = await page({ "GET /secrets": list });
  assert.match(p.live.querySelector(".set-lead").textContent, /^Two secrets saved\.$/);
  assert.deepEqual(p.groups(), {
    Saved: [`ANTHROPIC_API_KEY | Saved ${MASK} · Claude Code, Hermes and OpenClaw read it | Replace | Remove`,
      `SAMPLE_TOKEN | Saved ${MASK} | Replace | Remove`],
    "Expected, not set": ["GITHUB_PAT | Not set · Projects sync with GitHub through it when Connectors has no GitHub sign-in | Add value"],
  });
  assert.ok(p.$('[data-key="sec:GITHUB_PAT"] .acct-s').classList.contains("t-warn"));
  p.scope.dispose();
});

await t("Find keeps the secrets whose name has what's typed, in any case", async () => {
  const p = await page({ "GET /secrets": list });
  await p.type("#sec-q", "token");
  assert.deepEqual(p.groups(), { Saved: [`SAMPLE_TOKEN | Saved ${MASK} | Replace | Remove`] });
  await p.type("#sec-q", "nothing");
  assert.deepEqual(p.groups(), {});
  assert.match(p.$('[role="status"]').textContent, /No secret’s name has “nothing” in it\./);
  p.scope.dispose();
});

await t("Add secret saves the name and value in one PATCH, then clears the value and shows only the mask", async () => {
  const p = await page({ "GET /secrets": list, "PATCH /secrets/NEW_SERVICE_KEY": saved("NEW_SERVICE_KEY") });
  await p.click('[data-sec="add"]');
  assert.ok(p.$('[data-sec="add"]').hasAttribute("disabled"));
  assert.equal(p.$("#sec-value").getAttribute("type"), "password");
  p.$("#sec-name").value = "new_service_key";
  p.$("#sec-value").value = " sample-value ";
  const field = p.$("#sec-value");
  await p.submit();
  assert.deepEqual(p.sent.at(-1), ["PATCH /secrets/NEW_SERVICE_KEY", { value: "sample-value" }]);
  assert.equal(field.value, "", "the value isn't left in its field");
  assert.equal(p.$("form"), null);
  assert.ok(!p.live.innerHTML.includes("sample-value"));
  assert.ok(p.groups().Saved.includes(`NEW_SERVICE_KEY | Saved ${MASK} | Replace | Remove`));
  assert.deepEqual(p.notices, ["NEW_SERVICE_KEY saved."]);
  p.scope.dispose();
});

await t("a name that isn't one, a name saved already, or no value is refused before anything is sent", async () => {
  const p = await page({ "GET /secrets": list });
  await p.click('[data-sec="add"]');
  p.$("#sec-name").value = "1KEY";
  p.$("#sec-value").value = "sample-value";
  await p.submit();
  assert.match(p.$(".set-err").textContent, /capitals, digits and underscores/);
  p.$("#sec-name").value = "SAMPLE_TOKEN";
  await p.submit();
  assert.equal(p.$(".set-err").textContent, "SAMPLE_TOKEN is saved already. Use Replace on its row.");
  p.$("#sec-name").value = "OTHER_KEY";
  p.$("#sec-value").value = "  ";
  await p.submit();
  assert.equal(p.$(".set-err").textContent, "Paste a value to save.");
  assert.ok(!p.sent.some(([key]) => key.startsWith("PATCH")));
  p.scope.dispose();
});

await t("Replace and Add value open a value field under that row, and Cancel closes it", async () => {
  const p = await page({ "GET /secrets": list, "PATCH /secrets/GITHUB_PAT": saved("GITHUB_PAT") });
  await p.click('[data-sec="replace"][data-name="SAMPLE_TOKEN"]');
  assert.ok(p.$('[data-key="sec:SAMPLE_TOKEN"] form[data-sec-form="SAMPLE_TOKEN"]'));
  assert.equal(p.$("#sec-name"), null);
  await p.click('[data-sec="close"]');
  assert.equal(p.$("form"), null);
  await p.click('[data-sec="replace"][data-name="GITHUB_PAT"]');
  p.$("#sec-value").value = "sample-pat";
  await p.submit();
  assert.deepEqual(p.sent.at(-1), ["PATCH /secrets/GITHUB_PAT", { value: "sample-pat" }]);
  assert.equal(p.groups()["Expected, not set"], undefined);
  p.scope.dispose();
});

await t("Remove asks first; Keep it sends nothing, and Remove deletes it", async () => {
  const p = await page({ "GET /secrets": list, "DELETE /secrets/SAMPLE_TOKEN": { key: "SAMPLE_TOKEN", deleted: true } });
  await p.click('[data-sec="remove"][data-name="SAMPLE_TOKEN"]');
  assert.match(p.$('[data-key="sec:SAMPLE_TOKEN"] .acct-q').textContent, /^Remove SAMPLE_TOKEN\?/);
  await p.click('[data-sec="keep"]');
  assert.equal(p.$(".acct-q"), null);
  assert.ok(!p.sent.some(([key]) => key.startsWith("DELETE")));
  await p.click('[data-sec="remove"][data-name="SAMPLE_TOKEN"]');
  await p.click('[data-sec="yes"]');
  assert.ok(p.sent.some(([key]) => key === "DELETE /secrets/SAMPLE_TOKEN"));
  assert.equal(p.$('[data-key="sec:SAMPLE_TOKEN"]'), null);
  assert.deepEqual(p.notices, ["SAMPLE_TOKEN removed."]);
  p.scope.dispose();
});

await t("a save refused off XO's page, or before the UI has its key, shows the server's own words", async () => {
  const refuse = (status, code, message) => Response.json({ detail: { code, message } }, { status });
  for (const [status, code, message] of [[403, "not_a_page", "Only XO's own page may do this."],
    [503, "writer_key_missing", "XO Space hasn't given this UI its key for saving files yet."]]) {
    const p = await page({ "GET /secrets": list, "PATCH /secrets/SAMPLE_TOKEN": () => refuse(status, code, message),
      "DELETE /secrets/SAMPLE_TOKEN": () => refuse(status, code, message) });
    await p.click('[data-sec="replace"][data-name="SAMPLE_TOKEN"]');
    p.$("#sec-value").value = "sample-value";
    await p.submit();
    assert.equal(p.$("form .set-err").textContent, message);
    assert.equal(p.$('form button[type="submit"]').getAttribute("aria-busy"), null);
    await p.click('[data-sec="close"]');
    await p.click('[data-sec="remove"][data-name="SAMPLE_TOKEN"]');
    await p.click('[data-sec="yes"]');
    assert.equal(p.$('[data-key="sec:SAMPLE_TOKEN"] .set-err').textContent, message);
    p.scope.dispose();
  }
});

await t("a list that can't be read says so", async () => {
  const p = await page({ "GET /secrets": Response.json({ detail: { code: "scope_unavailable", message: "Secrets store is not accessible." } },
    { status: 500 }) });
  assert.equal(p.$(".set-err").textContent, "Secrets store is not accessible.");
  p.scope.dispose();
});

console.log(`${passed} passed`);
