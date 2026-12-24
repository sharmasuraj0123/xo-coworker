// @ts-check

// A connected app's dialog: whether this Space uses it, the accounts it uses here, and the actions agents may take.

import { createScope } from "../../core/kernel/scope.js";
import { composioApi } from "../../core/platform/composio-response.js";
import { esc } from "../../core/platform/util.js";
import { count } from "../../core/platform/words.js";
import { createDialog } from "../../core/ui/components/dialog.js";
import { xi } from "../../core/ui/icons/icon.js";
import { redraw } from "../../core/ui/redraw.js";
import { appMark } from "./app-marks.js";
import { failureText } from "./connector-row.js";

/** @import { AppDialogOptions, AppDialogState, AppWrite } from "./connectors-types" */

/** @import { ComposioAccount, ComposioTool } from "../../core/platform/composio-response-types.d.ts" */

/** @param {ComposioAccount} a @param {boolean} busy */
function accountItem(a, busy) {
  const label = a.alias || a.connected_account_id;
  const state = a.status.toUpperCase() === "ACTIVE" ? (a.pinned ? "Used here" : "Not used here") : "Needs signing in again";
  const unlink = a.pinned
    ? `<button type="button" class="btn" data-app="unlink" data-name="${esc(a.connected_account_id)}"` +
      `${busy ? ' aria-busy="true" aria-disabled="true"' : ""}>${xi("unlink")}Stop using here</button>`
    : "";
  return `<li class="app-dlg-row" data-key="acc:${esc(a.connected_account_id)}"><span class="set-l"><b>${esc(label)}</b>` +
    `<span>${state}</span></span>${unlink}</li>`;
}

/** @param {ComposioTool} tool @param {boolean} busy */
const toolItem = (tool, busy) => `<li><label class="app-act"><input type="checkbox" data-app-act="${esc(tool.slug)}"` +
  `${tool.enabled ? " checked" : ""}${busy ? " disabled" : ""}><span>${esc(tool.name || tool.slug)}</span></label></li>`;

/** @param {AppDialogState} s */
function actionsHtml(s) {
  const name = esc(s.toolkit.display_name);
  if (!s.toolkit.supports_action_prefs) {
    return `<p class="set-note">Agents can use all of ${name}’s actions: XO can’t limit them for this app yet.</p>`;
  }
  if (!s.tools) return `<p class="set-note"><i class="spin" aria-hidden="true"></i> Reading ${name}’s actions…</p>`;
  if (!s.tools.length) return `<p class="set-note">${name} lists no actions.</p>`;
  const on = s.tools.filter((t) => t.enabled).length;
  return `<p class="set-note">${on} of ${count(s.tools.length, "action")} allowed.</p>` +
    `<ul class="app-acts">${s.tools.map((t) => toolItem(t, s.busy === "acts")).join("")}</ul>`;
}

/** @param {AppDialogState} s */
function bodyHtml(s) {
  const t = s.toolkit;
  const name = esc(t.display_name);
  const busy = s.busy === "here" ? ' aria-busy="true" aria-disabled="true"' : "";
  const accounts = s.accounts
    ? `<ul class="app-dlg-list">${s.accounts.map((a) => accountItem(a, s.busy === "unlink")).join("")}</ul>`
    : `<p class="set-note"><i class="spin" aria-hidden="true"></i> Reading the accounts…</p>`;
  const head = `<header class="dlg-head"><span class="dlg-ic" aria-hidden="true">${appMark(t.id, t.display_name)}</span>` +
    `<div><h2 id="app-dlg-title">${name}</h2>` +
    `<p>Connected on your Composio account. Choose what agents in this Space can do with it.</p></div></header>`;
  const here = `<div class="app-dlg-row"><span class="set-l"><b id="app-dlg-here">Use in this Space</b>` +
    `<span>Off, agents here can’t reach ${name}.</span></span>` +
    `<button type="button" class="switch" role="switch" aria-checked="${t.workspace_enabled}" aria-labelledby="app-dlg-here"` +
    ` data-app="here"${busy}><span class="th-track" aria-hidden="true"><span class="th-knob"></span></span></button></div>`;
  return head + here +
    `<section class="app-dlg-sec" aria-labelledby="app-dlg-acc"><h3 id="app-dlg-acc">Accounts</h3>${accounts}</section>` +
    `<section class="app-dlg-sec" aria-labelledby="app-dlg-acts"><h3 id="app-dlg-acts">Actions agents may use</h3>` +
    `${actionsHtml(s)}</section>` +
    (s.err ? `<p class="dlg-err" role="alert">${esc(s.err)}</p>` : "") +
    `<footer class="dlg-foot"><button type="button" class="btn" data-app="close">Close</button></footer>`;
}

/** @param {AppDialogOptions} options */
export function createAppDialog({ scope, announce, changed, closed }) {
  const dialog = createDialog();
  dialog.classList.add("app-dlg");
  dialog.setAttribute("aria-labelledby", "app-dlg-title");
  dialog.innerHTML = `<form method="dialog"></form>`;
  const form = /** @type {HTMLElement} */ (dialog.firstElementChild);

  /** @type {AppDialogState | null} */
  let state = null;
  /** @type {ReturnType<typeof createScope> | null} */
  let own = null;
  const draw = () => { if (state) redraw(form, bodyHtml(state)); };
  /** @param {Partial<AppDialogState>} patch */
  const set = (patch) => { if (state) { Object.assign(state, patch); draw(); } };

  function close() {
    const id = state?.toolkit.id || "";
    own?.dispose();
    own = null;
    state = null;
    if (dialog.open || dialog.hasAttribute("open")) dialog.close();
    if (id) closed(id);
  }

  /** @template T @param {string} busy @param {AppWrite<T>} write @param {(value: T) => void} done @param {string} fallback */
  async function run(busy, write, done, fallback) {
    const mine = own;
    if (!state || !mine || state.busy) return;
    set({ busy, err: "" });
    try {
      const value = await write(mine.signal);
      if (own !== mine) return;
      set({ busy: "" });
      done(value);
      changed();
    } catch (error) {
      if (own === mine && !mine.signal.aborted) set({ busy: "", err: failureText(error, fallback) });
    }
  }

  async function load() {
    const mine = own, s = state;
    if (!mine || !s) return;
    const id = s.toolkit.id;
    const [accounts, tools] = await Promise.allSettled([
      composioApi.accounts(id, mine.signal),
      s.toolkit.supports_action_prefs ? composioApi.tools(id, mine.signal) : Promise.resolve({ tools: [] }),
    ]);
    if (own !== mine) return;
    const failed = accounts.status === "rejected" ? accounts.reason : tools.status === "rejected" ? tools.reason : null;
    set({
      accounts: accounts.status === "fulfilled" ? accounts.value.accounts : [],
      tools: tools.status === "fulfilled" ? tools.value.tools : [],
      err: failed ? failureText(failed, `Couldn't read everything about ${s.toolkit.display_name}.`) : "",
    });
  }

  /** @param {Element} control */
  function act(control) {
    const s = state;
    if (!s || control.getAttribute("aria-disabled") === "true") return;
    const what = control.getAttribute("data-app");
    const id = s.toolkit.id, name = s.toolkit.display_name;
    if (what === "close") close();
    else if (what === "here") {
      const on = !s.toolkit.workspace_enabled;
      void run("here", (signal) => composioApi.useHere(id, on, signal), (reply) => {
        set({ toolkit: { ...s.toolkit, workspace_enabled: reply.workspace_enabled, pinned_account_ids: reply.pinned_account_ids } });
        announce(`${name} is ${reply.workspace_enabled ? "on" : "off"} here.`);
        void load();
      }, `Couldn't turn ${name} ${on ? "on" : "off"} here.`);
    } else if (what === "unlink") {
      const account = control.getAttribute("data-name") || "";
      void run("unlink", (signal) => composioApi.unlink(id, account, signal), (reply) => {
        set({ toolkit: { ...s.toolkit, workspace_enabled: reply.workspace_enabled, pinned_account_ids: reply.pinned_account_ids } });
        announce("This Space stopped using that account.");
        void load();
      }, "Couldn't stop using that account here.");
    }
  }

  /** @param {Element} box */
  function allow(box) {
    const s = state, slug = box.getAttribute("data-app-act");
    if (!s || !slug || !("checked" in box)) return;
    const on = !!box.checked;
    void run("acts", (signal) => composioApi.allow(s.toolkit.id, { [slug]: on }, signal), (prefs) => {
      const tools = (state?.tools || []).map((t) => (t.slug in prefs.actions ? { ...t, enabled: prefs.actions[t.slug] } : t));
      set({ tools });
    }, "Couldn't change that action.");
  }

  scope.listen(dialog, "keydown", (event) => event.stopPropagation());
  scope.listen(dialog, "cancel", (event) => { event.preventDefault(); close(); });
  scope.listen(dialog, "click", (event) => {
    const control = event.target instanceof Element ? event.target.closest("[data-app]") : null;
    if (control) act(control);
  });
  scope.listen(dialog, "change", (event) => {
    if (event.target instanceof Element && event.target.matches("[data-app-act]")) allow(event.target);
  });
  scope.effect(() => () => { close(); dialog.remove(); });

  return {
    /** @param {import("../../core/platform/composio-response-types.d.ts").ComposioToolkit} toolkit */
    open(toolkit) {
      own?.dispose();
      own = createScope();
      state = { toolkit, accounts: null, tools: toolkit.supports_action_prefs ? null : [], busy: "", err: "" };
      draw();
      if (!dialog.isConnected) document.body.append(dialog);
      dialog.showModal();
      /** @type {HTMLElement | null} */ (form.querySelector('[data-app="here"]'))?.focus();
      void load();
    },
  };
}
