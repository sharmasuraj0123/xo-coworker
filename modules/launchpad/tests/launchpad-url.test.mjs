// A Space without XO_LAUNCHPAD_URL, sizes without a default, and Launchpad's website: what the panel says and links to.
import assert from "node:assert/strict";
import test from "node:test";
import { model, formKey } from "../model.js";
import { installViews } from "../views.js";
import { failWords } from "../words.js";

const check = (o = {}) => ({
  project: "p", state: "ready", summary: "Ready.", reasons: [], blockers: [], warnings: [], config: null,
  fields: { name: { value: "p", source: "the project folder" }, port: { value: 3000, source: "Dockerfile EXPOSE", confident: true }, repo: { branch: "main", origin: "o/p" } },
  git: { branch: "main", head: "a", deployed_head: null }, prerequisites: { github_connected: true, launchpad_url: true }, running: null, ...o,
});
const GH = { state: "ready", github: { connected: true, workflow_scope: true }, repo: { mode: "origin" } };
const TIERS = [{ name: "xo.small", label: "Small", cpu: 1, memory_gb: 2 }, { name: "xo.medium", label: "Medium", cpu: 1, memory_gb: 4 }];

function view(sc, m, extra = {}) {
  const rec = { check: m, run: null, err: null, asked: null, asking: false, copied: 0, menu: false, warn: null,
    form: { name: "p", port: "3000", env: {}, errs: {}, size: m.size, disk: false, diskPath: "", diskGb: "2" }, ...extra };
  const L = { S: {}, proj: () => rec, nameOf: () => "p", findThread: () => null, screen: () => sc, summary: () => ({ tone: "", words: "" }) };
  installViews(L);
  return L.bodyHtml("p").html;
}

test("model: the Space names no Launchpad when check's launchpad_url is false or preflight says launchpad_url_missing", () => {
  assert.equal(model(check()).noLaunchpad, false);
  assert.equal(model(check({ prerequisites: { github_connected: true } })).noLaunchpad, false, "an older Space says nothing: not a stop");
  assert.equal(model(check({ prerequisites: { github_connected: true, launchpad_url: false } })).noLaunchpad, true);
  assert.equal(model(check(), { ...GH, launchpad: { key: true, url: null, cli: true, error: "launchpad_url_missing" } }).noLaunchpad, true);
  assert.notEqual(formKey(model(check({ prerequisites: { github_connected: true, launchpad_url: false } }))), formKey(model(check())), "setting it redraws the form");
});

test("the setup form says XO_LAUNCHPAD_URL needs setting before Deploy is pressed", () => {
  const missing = view("setup", model(check({ prerequisites: { github_connected: true, launchpad_url: false } })));
  const note = missing.indexOf("doesn't say which Launchpad to use");
  assert.ok(note > 0, "the prerequisite is said");
  assert.match(missing, /<code>XO_LAUNCHPAD_URL<\/code> in the Space's <code>\.env<\/code>.*then restart the Space/);
  assert.ok(note < missing.indexOf('data-lp="deploy"'), "above the Deploy button");
  assert.doesNotMatch(view("setup", model(check())), /XO_LAUNCHPAD_URL/, "a Space that names its Launchpad says nothing of it");
});

test("a deploy that stopped on launchpad_url_missing says what to set, and offers no agent for the Space's own .env", () => {
  const error = { code: "launchpad_url_missing", message: "This Space doesn't say which Launchpad to use.", action: "manual", step: "credentials",
    fix: "Set XO_LAUNCHPAD_URL in the Space's .env to the Launchpad of the XO that issued XO_API_KEY, then restart the Space." };
  const failed = view("failed", model(check()), { run: { steps: {}, error } });
  assert.match(failed, /This Space doesn&#39;t say which Launchpad to use\./);
  assert.match(failed, /<p class="lp-note">Set XO_LAUNCHPAD_URL in the Space&#39;s \.env/);
  assert.match(failed, /data-lp="retry"/, "deploy again once it's set");
  assert.doesNotMatch(failed, /data-lp="ask-fix"/);
  assert.equal(failWords(error), "Needs Launchpad's address");
  const bare = view("failed", model(check()), { run: { steps: {}, error: { code: "launchpad_url_missing", message: "", action: "manual" } } });
  assert.match(bare, /<code>XO_LAUNCHPAD_URL<\/code>/, "without Space's fix, its own words");
});

test("sizes without a default (flow.json's): the picker starts on the template's default and names no tier as one", () => {
  const pre = { ...GH, launchpad: { key: true, url: "https://launchpad.example", cli: true, name_free: true,
    sizes: { template: "github", default: null, allowed: ["xo.small", "xo.medium"], tiers: TIERS, fixed_after_create: true, source: "flow.json" } } };
  const m = model(check(), pre);
  const shown = view("setup", m);
  assert.match(shown, /Launchpad&#39;s default/, "no tier is picked for it");
  const picker = view("setup", m, { machine: true });
  assert.match(picker, /<option value="" selected>Launchpad's default<\/option>/);
  assert.doesNotMatch(picker, /data-desc="Default"/);
  assert.match(picker, /Fixed once it's created\./);
  const mine = model(check({ fields: { ...check().fields, size: { value: "xo.medium", source: "deploy.json" } } }), pre);
  assert.match(view("setup", mine, { machine: true }), /<option value="xo.medium" selected>/, "deploy.json's size is the one picked");
});

test("Open in Launchpad goes to the website check names, and isn't offered when the Space names none", () => {
  const linked = (o) => {
    const m = model(check({ state: "linked", config: { app_id: "a1", name: "p", url: "https://p.example" }, ...o }));
    return view("live", { ...m, app: { ...m.app, status: "running" } }, { menu: true });
  };
  assert.match(linked({ launchpad_web_url: "https://launchpad.example" }), /<a role="menuitem" tabindex="-1" href="https:\/\/launchpad\.example\/launchpad\/a1"[^>]*>(?:(?!<\/a>).)*Open in Launchpad/);
  for (const launchpad_web_url of [null, undefined]) {
    const menu = linked({ launchpad_web_url });
    assert.doesNotMatch(menu, /Open in Launchpad/, "no default address");
    assert.match(menu, /Unlink from Launchpad/, "the rest of the menu stays");
  }
});
