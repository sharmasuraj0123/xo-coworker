// @ts-check

import { api } from "../../core/platform/api.js";
import { requireHtml } from "../../core/platform/dom.js";
import { ApiError } from "../../core/platform/http.js";
import { spaceServerApi, startedAt } from "../../core/platform/space-server-response.js";
import { clock, dayOf } from "../../core/platform/time.js";
import { esc } from "../../core/platform/util.js";
import { createDialog } from "../../core/ui/components/dialog.js";
import { ICON } from "../../core/ui/icons/names.js";
import { redraw } from "../../core/ui/redraw.js";

/** @import { ModuleContext } from "../../core/kernel/types.d.ts" */

/** @import { ServerStatus } from "../../core/platform/space-server-response.js" */

/** @typedef {Pick<ModuleContext, "effect" | "listen" | "signal" | "timeout">} Scope */

const RESTARTABLE = new Set(["managed", "native"]);
const POLL_MS = 2000;
const POLLS = 45;
// The server can go down before it answers the restart request.
const DROPPED = new Set(["network", "timeout", "upstream_unreachable"]);

/** @param {Pick<ModuleContext, "effect" | "listen">} scope @param {() => void} confirmed */
function createRestartConfirm(scope, confirmed) {
  const dialog = createDialog();
  dialog.setAttribute("aria-labelledby", "set-restart-title");
  dialog.innerHTML = `<form method="dialog">
    <header class="dlg-head">
      <span class="dlg-ic set-update-icon" aria-hidden="true">${ICON.retry}</span>
      <div><h2 id="set-restart-title">Restart the server?</h2>
        <p>Working threads stop while it restarts, and pick up again once it’s back.</p></div>
    </header>
    <footer class="dlg-foot">
      <button type="button" class="btn" data-server="cancel" autofocus>Cancel</button>
      <button type="button" class="btn btn-danger" data-server="confirm">Restart</button>
    </footer>
  </form>`;
  const close = () => { if (dialog.open || dialog.hasAttribute("open")) dialog.close(); };
  scope.listen(dialog, "keydown", (event) => event.stopPropagation());
  scope.listen(dialog, "cancel", (event) => { event.preventDefault(); close(); });
  scope.listen(requireHtml('[data-server="cancel"]', "button", dialog), "click", close);
  scope.listen(requireHtml('[data-server="confirm"]', "button", dialog), "click", () => { close(); confirmed(); });
  scope.effect(() => () => { close(); dialog.remove(); });
  return {
    open() {
      if (!dialog.isConnected) document.body.append(dialog);
      dialog.showModal();
    },
    close,
  };
}

/** @param {unknown} error @param {string} fallback */
const messageOf = (error, fallback) => (error instanceof ApiError && error.message) || fallback;

/** Whether XO can restart a server run this way: one in a terminal is restarted there. @param {string} mode */
export const canRestart = (mode) => RESTARTABLE.has(mode);

/** Restarts and waits for a new instance: "" once one answers or scope ends, else why not. @param {Scope} scope @param {string} before */
export async function restartAndWait(scope, before) {
  const { signal } = scope;
  try {
    await spaceServerApi.restart(signal);
  } catch (failure) {
    if (signal.aborted) return "";
    if (!(failure instanceof ApiError && DROPPED.has(failure.code))) return messageOf(failure, "Couldn’t restart the server.");
  }
  return new Promise((resolve) => wait(scope, before, POLLS, resolve));
}

/** @param {Scope} scope @param {string} before @param {number} left @param {(failed: string) => void} done */
function wait(scope, before, left, done) {
  scope.timeout(async () => {
    try {
      const next = await spaceServerApi.status(scope.signal, POLL_MS);
      if (next.instance_id !== before) { done(""); return; }
    } catch {
      if (scope.signal.aborted) return;
    }
    if (left > 1) wait(scope, before, left - 1, done);
    else done("The restart is taking longer than expected. Check the server log.");
  }, POLL_MS);
}

/** @param {string} label @param {string} value @param {string} [tone] */
const stat = (label, value, tone = "") =>
  `<div class="set-stat"><dt>${label}</dt><dd${tone ? ` class="is-${tone}"` : ""}>${esc(value)}</dd></div>`;

/** Settings › Updates & server › Server: whether it runs, since when, and Restart. @param {HTMLElement} root @param {Scope} scope */
export function mountServer(root, scope) {
  const { signal } = scope;
  /** @type {ServerStatus | null} */
  let server = null;
  /** @type {number | null} */
  let turns = null;
  let error = "", loading = false, restarting = false;
  const confirm = createRestartConfirm(scope, () => { void restart(); });

  const restartable = () => !!server && canRestart(server.restart_mode);

  function draw() {
    const since = server && startedAt(server);
    const [state, tone] = restarting ? ["Restarting…", "warn"] : server ? ["Running", "ok"]
      : error ? ["Not answering", "bad"] : ["—", ""];
    const stats = stat("Status", state, tone) + stat("Up since", since ? `${dayOf(since)} ${clock(since)}` : "—")
      + stat("Threads working", turns === null ? "—" : String(turns));
    const note = restarting ? "Waiting for the server to come back. Threads pick up again then."
      : server && !restartable() ? "This server runs in a terminal. Restart it there."
        : "Working threads stop while the server restarts, then pick up again.";
    redraw(root, `<h3>Server</h3>
      <div class="set-row is-stack">
        <dl class="set-stats">${stats}</dl>
        <div class="set-update-actions">
          <p class="set-note" role="status" data-server="note">${note}</p>
          <div class="set-fa"><button type="button" class="btn" data-server="restart" aria-busy="${restarting}"
            aria-disabled="${restarting || !restartable()}">${ICON.power}Restart</button></div>
          ${error ? `<div class="set-err" role="alert" data-server="error">${esc(error)}</div>` : ""}
        </div>
      </div>`);
  }

  async function load() {
    if (loading || restarting) return;
    loading = true;
    try {
      server = await spaceServerApi.status(signal);
      error = "";
    } catch (failure) {
      if (signal.aborted) return;
      server = null;
      error = messageOf(failure, "Couldn’t read the server’s status.");
    } finally {
      loading = false;
    }
    try {
      turns = (await api.active({ signal })).turns.length;
    } catch {
      if (signal.aborted) return;
      turns = null;
    }
    draw();
  }

  async function restart() {
    if (restarting || !server || !restartable()) return;
    restarting = true;
    error = "";
    draw();
    const failed = await restartAndWait(scope, server.instance_id);
    if (signal.aborted) return;
    restarting = false;
    if (!failed) { void load(); return; }
    error = failed;
    draw();
  }

  scope.listen(root, "click", (event) => {
    const button = event.target instanceof Element ? event.target.closest('[data-server="restart"]') : null;
    if (button && !restarting && restartable()) confirm.open();
  });
  draw();
  return { open: () => { void load(); }, closeConfirm: confirm.close, dispose: () => root.replaceChildren() };
}
