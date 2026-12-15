// @ts-check

// Settings › Secrets: the keys agents and tools read from their environment. A typed value goes straight from its field to the server.

import { createScope } from "../../core/kernel/scope.js";
import { SECRET_NAME, secretsApi } from "../../core/platform/secrets-response.js";
import { esc } from "../../core/platform/util.js";
import { redraw } from "../../core/ui/redraw.js";
import { failureText } from "./connector-row.js";
import { secretsHtml } from "./secrets-view.js";

/** @import { Secret } from "../../core/platform/secrets-response.js" */

/** @import { SecretForm, SecretsState } from "./secrets-view.js" */

const CHECKING = `<p class="set-note"><i class="spin" aria-hidden="true"></i> Checking…</p>`;

/** @param {Secret[]} items @param {Secret} saved */
const upsert = (items, saved) => [...items.filter((item) => item.key !== saved.key), saved].sort((a, b) => (a.key < b.key ? -1 : 1));

/** What stops a save before it's sent, or "". @param {string} key @param {string} value @param {SecretForm} form @param {Secret[]} items */
function refusal(key, value, form, items) {
  if (!SECRET_NAME.test(key)) return "A name is capitals, digits and underscores, and doesn’t start with a digit.";
  if (!form.key && items.some((item) => item.key === key && item.is_set)) return `${key} is saved already. Use Replace on its row.`;
  return value ? "" : "Paste a value to save.";
}

/** @param {{ announce: (text: string) => void, scope?: ReturnType<typeof createScope> }} options */
export function createSecrets({ announce, scope = createScope() }) {
  const { signal } = scope;
  const box = () => document.getElementById("settings")?.querySelector('[data-page="secrets"] .set-live') ?? null;
  /** @type {SecretsState} */
  const s = { items: [], query: "", form: null, asking: "", removing: "", rowErr: {} };
  let loaded = false, listErr = "";

  function draw() {
    const el = box();
    if (!el || signal.aborted) return;
    redraw(el, loaded ? secretsHtml(s) : listErr ? `<p class="set-err" role="alert">${esc(listErr)}</p>` : CHECKING);
  }

  const focus = (/** @type {string} */ selector) => {
    const el = box()?.querySelector(selector);
    if (el instanceof HTMLElement) el.focus();
  };

  async function read() {
    try {
      s.items = (await secretsApi.list(signal)).items;
      loaded = true;
      listErr = "";
    } catch (failure) {
      if (signal.aborted) return;
      if (!loaded) listErr = failureText(failure, "Couldn’t read the secrets.");
    }
    draw();
  }

  /** @param {string} key "" for a new secret */
  function openForm(key) {
    s.form = { key, busy: false, err: "" };
    s.asking = "";
    delete s.rowErr[key];
    draw();
    focus(key ? "#sec-value" : "#sec-name");
  }

  /** @param {HTMLFormElement} el @param {SecretForm} form */
  async function save(el, form) {
    const [named, field] = ["name", "value"].map((n) => /** @type {HTMLInputElement | null} */ (el.querySelector(`input[name="${n}"]`)));
    const key = form.key || (named?.value ?? "").trim().toUpperCase(), value = field?.value.trim() ?? "";
    form.err = refusal(key, value, form, s.items);
    if (form.err || !field) { draw(); return; }
    form.busy = true;
    const sent = secretsApi.set(key, value, signal);
    draw();
    try {
      const saved = await sent;
      field.value = "";
      s.items = upsert(s.items, saved);
      s.form = null;
      announce(`${key} saved.`);
    } catch (failure) {
      if (signal.aborted) return;
      form.busy = false;
      form.err = failureText(failure, "Couldn’t save it.");
    }
    draw();
  }

  /** @param {string} key */
  async function remove(key) {
    s.removing = key;
    draw();
    try {
      await secretsApi.remove(key, signal);
      s.items = s.items.filter((item) => item.key !== key);
      announce(`${key} removed.`);
    } catch (failure) {
      if (signal.aborted) return;
      s.rowErr[key] = failureText(failure, "Couldn’t remove it.");
    }
    s.removing = s.asking = "";
    draw();
  }

  /** @param {string} what @param {string} name */
  function act(what, name) {
    if (what === "add") openForm("");
    else if (what === "replace") openForm(name);
    else if (what === "close") { s.form = null; draw(); }
    else if (what === "remove") { s.asking = name; s.form = null; draw(); focus('[data-sec="keep"]'); }
    else if (what === "keep") { s.asking = ""; draw(); }
    else if (what === "yes" && !s.removing) void remove(name);
  }

  const root = /** @type {HTMLElement} */ (document.querySelector("#settings"));
  scope.listen(root, "click", (e) => {
    const b = e.target instanceof Element ? e.target.closest("[data-sec]") : null;
    if (!b || !box()?.contains(b) || b.getAttribute("aria-disabled") === "true") return;
    act(b.getAttribute("data-sec") ?? "", b.getAttribute("data-name") ?? "");
  });
  scope.listen(root, "submit", (e) => {
    const el = e.target;
    if (!(el instanceof Element) || !el.matches("form[data-sec-form]") || !box()?.contains(el)) return;
    e.preventDefault();
    if (s.form && !s.form.busy) void save(/** @type {HTMLFormElement} */ (el), s.form);
  });
  scope.listen(root, "input", (e) => {
    if (!(e.target instanceof Element) || e.target.id !== "sec-q" || !box()?.contains(e.target)) return;
    s.query = /** @type {HTMLInputElement} */ (e.target).value;
    draw();
  });

  return {
    /** The page was opened: read the list again; a form being filled in stays. */
    open() {
      draw();
      void read();
    },
    dispose: scope.dispose,
  };
}
