// @ts-check

// Project settings writes what the picker writes: the routing on the chat, the new threads' policy on its runtime policy.
import assert from "node:assert/strict";
import { dom } from "../../../tests/lib/dom.mjs";

const { window, document } = await dom('<div id="iq-pop" hidden></div>');
const g = /** @type {Record<string, unknown>} */ (/** @type {unknown} */ (globalThis));
g.matchMedia = () => ({ matches: true, addEventListener() {}, removeEventListener() {} });
g.HTMLInputElement = window.HTMLInputElement;
g.HTMLTextAreaElement = window.HTMLTextAreaElement;
const tenDaysAgo = new Date(Date.now() - 10 * 86_400_000).toISOString().slice(0, 10);
const dialog = Object.getPrototypeOf(document.createElement("dialog"));
if (!dialog.showModal) {
  dialog.showModal = function () { this.open = true; };
  dialog.close = function () { if (!this.open) return; this.open = false; this.dispatchEvent(new window.Event("close")); };
}

const { createIntel } = await import("../intel.js");
const { createProjectSettings } = await import("../project-settings.js");
const runtimes = ["claude_code", "codex"].map((name) => ({ name, health: { installed: true, logged_in: true } }));
const project = { chatId: "chat_p", pin: { agent: "claude_code" }, routing: null };
const policies = { space: { allowed: null, default: null, preferences: null, fallback: false }, project: {}, effective: {} };
/** @type {{ chat: string, policy: object }[]} */
const policyWrites = [];
const world = {
  state: { runtimes, router: { mode: "agent" }, policy: { effective: {} }, chatPolicy: { chat_p: policies } },
  project: () => project, thread: () => null,
  act: {
    loadChatPolicy() {}, refresh() {}, fetchThread: async () => null,
    setPolicy: async (/** @type {string} */ chat, /** @type {object} */ policy) => { policyWrites.push({ chat, policy }); return policy; },
  },
};
/** @type {object[]} */
const patches = [];
let holdModels = false;
/** @type {{path: string, body: unknown}[]} */
const skillCalls = [];
let installError = "skill_exists";
let installed = false;
g.fetch = async (/** @type {string} */ url, /** @type {RequestInit | undefined} */ options) => {
  const path = String(url);
  if (path.includes("/skills")) {
    skillCalls.push({ path, body: options?.body ? JSON.parse(String(options.body)) : null });
    const skill = { name: "ship", description: "Prepare a release.", problems: [] };
    if (path.endsWith("/catalog")) return Response.json([{ ...skill, name: "XO tools", steps_total: 1,
      timeout_seconds: 300, scopes: ["global"], skills: ["ship"] }]);
    if (path.endsWith("/preview")) return Response.json({ preview_id: "preview", repo: "xo/tools", commit: "1234567890",
      expires_at: "2099-12-01T00:00:00Z",
      skills: [{ ...skill, path: "ship/SKILL.md", files: 2, bytes: 100, has_scripts: true },
        { ...skill, name: "loose", path: "loose/SKILL.md", files: 1, bytes: 10, has_scripts: false,
          problems: [{ code: "unsafe_link", message: "Links outside its folder." }] }] });
    if (path.endsWith("/install")) {
      const body = skillCalls.at(-1)?.body;
      if (body && typeof body === "object" && "name" in body) return Response.json({
        name: "XO tools", ok: true, summary: "Installed XO tools", steps_total: 1, steps_run: 1, links: { codex: "linked" },
      });
      if (installError) {
        const code = installError;
        installError = { skill_exists: "preview_expired", preview_expired: "install_failed" }[code] || "";
        const message = { skill_exists: "Ship exists.", preview_expired: "Preview expired." }[code] || "Nothing was installed.";
        return Response.json({ detail: { code, message } },
          { status: code === "skill_exists" ? 409 : code === "preview_expired" ? 404 : 500 });
      }
      installed = true;
      return Response.json({ installed: [{ name: "ship", path: ".agents/skills/ship", links: { codex: "conflict" } }],
        summary: "Installed ship" });
    }
    return Response.json({ project: "work", truncated: true, problems: [],
      runtimes: [{ id: "codex", label: "Codex", project_skills: true }, { id: "grok_build", label: "Grok Build", project_skills: false }],
      skills: [{ ...skill, level: "system", seen_by: [{ runtime: "codex", path: "ship/SKILL.md" }], source: null },
        ...(installed ? [{ ...skill, name: "Project ship", level: "project", seen_by: [], source: { repo: "xo/tools", commit: "1234567890" } }] : [])] });
  }
  if (String(url).includes("/usage/summary")) return Response.json({ input: 10, output: 20, cacheRead: 70, cacheWrite: 0,
    totalTokens: 100, sessionCount: 1, dailyBreakdown: [{ date: tenDaysAgo, tokens: 100 }],
    sessions: [{ sessionId: "codex:work:storm:s1", totalTokens: 100 }] });
  if (options?.method === "PATCH") { patches.push(JSON.parse(String(options.body))); return Response.json({}); }
  if (String(url).includes("/router/models")) return Response.json({ models: [] });
  if (holdModels) return new Promise(() => {});
  return Response.json({ models: [{ id: "m1", name: "Model one", offered: true }] });
};
const intel = createIntel({ world, PROJ: (p) => p, record() {}, onChange() {} });
const settings = createProjectSettings({ world, writes: intel.writes, PROJ: (p) => p, iconOf: () => "" });
const box = /** @type {HTMLElement} */ (document.querySelector("dialog.ps"));
const settle = () => new Promise((resolve) => setTimeout(resolve, 0));
/** @param {string} selector */
const click = (selector) => {
  const target = box.querySelector(selector);
  assert.ok(target, selector);
  target.dispatchEvent(new window.Event("click", { bubbles: true }));
};

try {
  await intel.writes.catalog.catalog("claude_code", { signal: new AbortController().signal });
  holdModels = true;
  settings.open("work");
  const models = [...box.querySelectorAll("[data-ps-model] option")].map((o) => o.getAttribute("value"));
  assert.deepEqual(models, ["", "m1"], "it opens with the models it already read, while it reads them again");
  assert.equal(box.querySelector(".ps-body .spin"), null, "nothing says Reading… when the models are known");
  holdModels = false;
  await settle();
  assert.ok(settings.isOpen, "it opens");
  assert.equal(box.querySelector("#ps-title")?.textContent, "Coordinator");
  assert.ok(box.querySelector('[data-ps-route="space"][aria-checked="true"]'), "it follows the Space's routing");

  click('[data-ps-route="off"]');
  await settle(); await settle();
  assert.deepEqual(patches.at(-1), { routing: { mode: "off" } }, "routing is written on the chat");

  click('[data-ps-page="threads"]');
  await settle();
  assert.equal(box.querySelector("#ps-title")?.textContent, "New threads");
  assert.equal(box.querySelector('[data-ps-page="threads"]')?.getAttribute("aria-current"), "page");
  assert.ok(box.querySelector('[data-ps-page="threads"]')?.classList.contains("is-on"), "the shared selected row");

  click('[data-ps-fallback="on"]');
  await settle();
  assert.deepEqual(policyWrites.at(-1), { chat: "chat_p", policy: { allowed: null, default: null, preferences: null, fallback: true } });

  const codex = /** @type {HTMLInputElement} */ (box.querySelector('[data-ps-allowed="codex"]'));
  codex.dispatchEvent(new window.Event("change", { bubbles: true }));
  await settle();
  assert.deepEqual(policyWrites.at(-1)?.policy, { allowed: ["claude_code"], default: null, preferences: null, fallback: null },
    "turning one off keeps the others, as this project's own list");

  const writes = policyWrites.length;
  policies.effective = { allowed: ["claude_code"] };
  settings.sync();
  const last = /** @type {HTMLInputElement} */ (box.querySelector('[data-ps-allowed="claude_code"]'));
  last.dispatchEvent(new window.Event("change", { bubbles: true }));
  await settle();
  assert.equal(policyWrites.length, writes, "the last runtime can't be turned off");
  assert.match(box.querySelector(".rt-ferr")?.textContent || "", /at least one/);

  click('[data-ps-page="usage"]');
  await settle();
  assert.equal(box.querySelector("#ps-title")?.textContent, "Usage");
  assert.ok(box.querySelector('.pu-chart [data-chart="bar"]'), "the daily graph is visible without expanding details");
  click('[data-ps-days="30"]');
  await settle();
  assert.equal(box.querySelector('[data-ps-days="30"]')?.getAttribute("aria-checked"), "true");
  assert.equal(box.querySelectorAll('.mc-data tbody tr').length, 11, "the 30-day graph runs from the first day of work to today");
  assert.equal(skillCalls.length, 0, "visiting other pages does not fetch skills");
  const settingsPane = /** @type {HTMLElement} */ (box.querySelector(".ps-body"));
  settingsPane.scrollTop = 120;
  click('[data-ps-page="skills"]');
  await settle();
  assert.equal(box.querySelector("#ps-title")?.textContent, "Skills");
  assert.equal(settingsPane.scrollTop, 0, "Skills opens at its title when the previous page was scrolled");
  assert.equal(box.querySelector("#ps-title + p"), null, "the title stands alone, as in Settings' other pages");
  assert.ok(box.querySelector('.pss-head [data-skill-action="refresh"][aria-label="Refresh"]'), "Refresh is a quiet icon button");
  assert.match(box.querySelector(".pss-built-in > summary")?.textContent || "", /^Built into the runtime: ship$/,
    "built-in skills collapse into one line that names them");
  assert.equal(box.querySelector(".pss-inventory h3")?.textContent, "This project");
  assert.equal(box.querySelector("details")?.hasAttribute("open"), false);
  assert.match(box.textContent || "", /Grok Build/);
  assert.match(box.textContent || "", /Some skills weren't listed/);
  assert.ok(box.querySelector('.pss-entry .agm-openai[aria-label="Codex"]'), "the list identifies Codex with its existing logo");
  assert.doesNotMatch(box.querySelector(".pss-entry")?.textContent || "", /Codex/, "runtime names stay in accessible labels");
  settings.sync();
  assert.equal(skillCalls.length, 1, "drawing does not fetch");
  click('[data-skill-action="refresh"]');
  await settle();
  assert.equal(skillCalls.length, 2);
  click('[data-skill-action="add"]');
  await settle();
  click('[data-skill-catalog="XO tools"]');
  assert.match(box.textContent || "", /This machine \(all projects\)/);
  assert.equal(box.querySelector('[data-skill-scope="project"]'), null);
  click('[data-skill-action="install"]');
  await settle();
  assert.deepEqual(skillCalls.find(({ path }) => path.endsWith("/install"))?.body, { name: "XO tools" });
  assert.match(box.textContent || "", /Installed XO tools/);
  click('[data-skill-action="add"]');
  await settle();
  click('[data-skill-action="github"]');
  const repo = /** @type {HTMLInputElement} */ (box.querySelector("[data-skill-repo]"));
  repo.value = "xo/tools";
  repo.dispatchEvent(new window.Event("input", { bubbles: true }));
  repo.closest("form")?.dispatchEvent(new window.Event("submit", { bubbles: true, cancelable: true }));
  await settle();
  assert.match(box.textContent || "", /1234567/);
  assert.match(box.textContent || "", /contains scripts agents may run/i);
  assert.equal(box.querySelector('[data-skill-choice="loose"]')?.hasAttribute("disabled"), true,
    "a skill whose problems block install can't be chosen");
  const choice = /** @type {HTMLInputElement} */ (box.querySelector('[data-skill-choice="ship"]'));
  choice.checked = true;
  choice.dispatchEvent(new window.Event("change", { bubbles: true }));
  click('[data-skill-action="install"]');
  await settle();
  assert.equal(box.querySelector('[data-skill-action="install"]'), null, "a conflict requires an explicit replacement");
  click('[data-skill-action="replace"]');
  await settle();
  assert.deepEqual(skillCalls.at(-1)?.body, { preview_id: "preview", skills: ["ship"], project: "work", replace: true });
  click('[data-skill-action="preview-again"]');
  await settle();
  assert.equal(box.querySelector('[data-skill-choice="ship"]')?.hasAttribute("checked"), false, "a fresh preview requires a new selection");
  const fresh = /** @type {HTMLInputElement} */ (box.querySelector('[data-skill-choice="ship"]'));
  fresh.checked = true;
  fresh.dispatchEvent(new window.Event("change", { bubbles: true }));
  click('[data-skill-action="install"]');
  await settle();
  assert.equal(box.querySelector('[data-skill-action="install"]')?.textContent, "Retry", "a failed install offers Retry");
  click('[data-skill-action="install"]');
  await settle();
  assert.equal(skillCalls.at(-1)?.path, "api/xo-projects/work/skills");
  assert.ok(box.querySelector('.pss-chip.is-warn .agm-openai[aria-label="Codex"]'), "a conflict warns on that runtime's chip");
  assert.match(box.textContent || "", /Project ship/);
  const listed = [...box.querySelectorAll(".pss-entry-name")].find((name) => name.textContent === "Project ship");
  const disclosure = listed?.closest("details");
  assert.ok(disclosure, "each skill has a disclosure for details");
  disclosure.setAttribute("open", "");
  disclosure.dispatchEvent(new window.Event("toggle", { bubbles: true }));
  settings.sync();
  assert.ok(disclosure.hasAttribute("open"), "open skill details survive Settings redraws");
  assert.match(disclosure.textContent || "", /From xo\/tools/);
  assert.match(box.textContent || "", /Installed ship/);
  settings.close();
  assert.equal(settings.isOpen, false, "it closes");
} finally {
  settings.dispose();
  intel.dispose();
}

const { threadsHtml } = await import("../project-settings-view.js");
const reading = document.createElement("div");
reading.innerHTML = threadsHtml(/** @type {import("../project-settings-types.js").PsThreads} */ (/** @type {unknown} */ ({ ready: false })));
assert.ok(reading.querySelector('.m-load[role="status"] > svg.spin.is-load[data-xi="spinner"][aria-hidden="true"]'),
  "while it reads, it draws the shared spinner's spokes directly");
assert.equal(reading.querySelector(".set-note"), null, "not a line of words with a small spinner");
