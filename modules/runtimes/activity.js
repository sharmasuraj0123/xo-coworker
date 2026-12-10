// @ts-check

// Settings › Runtimes › Activity collection: whether XO reads the runtimes' session files, from which ones, and what each holds.

import { runtimeConfigApi } from "../../core/platform/runtime-config-response.js";
import { esc } from "../../core/platform/util.js";
import { rtMark, rtName } from "../../core/services/runtimes.js";
import { rovingTab } from "../../core/ui/a11y/keynav.js";

/** @import { RuntimeConfig, RuntimeSettings, RuntimeSource } from "../../core/platform/runtime-config-types.d.ts" */

/** @import { ModuleContext } from "../../core/kernel/types.d.ts" */

/** The most session files xo-space counts in one folder. */
const COUNT_CAP = 10000;
const MODES = /** @type {const} */ ([["all", "Every runtime"], ["active", "New chats’ runtime"]]);

/** @param {number} n */
const sessions = (n) => (n >= COUNT_CAP ? `At least ${COUNT_CAP.toLocaleString("en")} sessions`
  : `${n.toLocaleString("en")} session${n === 1 ? "" : "s"}`);
/** @param {number} s */
const every = (s) => (s === 1 ? "every second" : `every ${s.toLocaleString("en")} seconds`);
/** @param {RuntimeSettings} a @param {RuntimeSettings} b */
const sameWatch = (a, b) => a.watcher_enabled === b.watcher_enabled && a.watcher_source_mode === b.watcher_source_mode
  && a.watcher_interval_seconds === b.watcher_interval_seconds;

/** A runtime worth a row: installed, with a folder, or read. One with none of these has nothing to show. @param {RuntimeSource} src */
const present = (src) => src.binary_available === true || src.home.exists || src.watched;

/** One runtime's folder as the running server reads it. @param {RuntimeSource} src @param {RuntimeSettings} applied */
function sourceRow(src, applied) {
  const name = rtMark(src.name, { withName: true }) ?? esc(rtName(src.name));
  const folder = esc(src.home.host_path || src.home.container_path);
  const line = !src.home.exists ? `<span class="acct-s t-warn">No session folder found</span> · ${folder}`
    : `${applied.watcher_enabled && src.watched ? "Collecting" : "Not read"} · ${sessions(src.session_files)} · ${folder}`;
  return `<div class="set-row" data-key="act:${esc(src.name)}"><div class="set-l"><b>${name}</b><span>${line}</span></div></div>`;
}

/** @param {{ config: RuntimeConfig, saving: string, err: string }} s */
function activityRows({ config, saving, err }) {
  const { configured: c, applied } = config, busy = saving ? ' aria-busy="true" aria-disabled="true"' : "";
  const waiting = config.restart_reasons.includes("runtime") && !sameWatch(c, applied);
  const note = err ? `<p class="rt-ferr" role="alert">${esc(err)}</p>`
    : saving ? `<span class="rt-saved is-saving" role="status">Saving…</span>` : "";
  const toggle = `<button type="button" class="switch" role="switch" aria-checked="${c.watcher_enabled}" aria-labelledby="act-on"`
    + ` data-act-on${busy}><span class="th-track" aria-hidden="true"><span class="th-knob"></span></span></button>`;
  const seg = MODES.map(([v, label]) => `<button type="button" role="radio" aria-checked="${c.watcher_source_mode === v}"`
    + ` data-act-mode="${v}"${rovingTab(c.watcher_source_mode === v)}${busy}>${label}</button>`).join("");
  const restart = waiting ? `<div class="set-row"><div class="set-l"><b>Waiting for a restart</b>`
    + `<span role="status">The server collects this way once it restarts.</span></div>`
    + `<button type="button" class="btn" data-set-open="updates">Updates &amp; server</button></div>` : "";
  return `<div class="set-row rt-def"><div class="set-l"><b id="act-on">Collect automatically</b>`
    + `<span>Checks for new activity ${every(c.watcher_interval_seconds)}.</span>${note}</div>${toggle}</div>`
    + `<div class="set-row rt-def"><div class="set-l"><b id="act-from">Collect from</b>`
    + `<span>Every runtime, or only the one new chats use.</span></div>`
    + `<div class="rt-seg" role="radiogroup" aria-labelledby="act-from">${seg}</div></div>`
    + restart + config.agents.filter(present).map((src) => sourceRow(src, applied)).join("");
}

/** @param {{ scope: Pick<ModuleContext, "signal">, announce: (text: string) => void, changed: () => void }} deps */
export function createActivity({ scope, announce, changed }) {
  const { signal } = scope;
  /** @type {RuntimeConfig | null} */
  let config = null;
  let readErr = "", saving = "", err = "";

  async function read() {
    try { config = await runtimeConfigApi.read(signal); readErr = ""; }
    catch (failure) {
      if (signal.aborted) return;
      readErr = failure instanceof Error && failure.message ? failure.message : "Couldn’t read how activity is collected.";
    }
    changed();
  }

  /** Sends what's saved with one field changed, so nothing else moves. @param {Partial<RuntimeSettings>} change @param {string} words */
  async function save(change, words) {
    if (!config || saving) return;
    saving = "watch";
    err = "";
    changed();
    try {
      config = (await runtimeConfigApi.save({ ...config.configured, ...change }, signal)).status;
      announce(sameWatch(config.configured, config.applied) ? "Saved. The server already collects this way." : words);
    } catch (failure) {
      if (signal.aborted) return;
      err = failure instanceof Error && failure.message ? failure.message : "Couldn’t save it.";
    }
    saving = "";
    changed();
  }

  return {
    html() {
      const reading = `<p class="set-note"><i class="spin" aria-hidden="true"></i> Reading…</p>`;
      const failed = readErr ? `<p class="set-err" role="alert">${esc(readErr)}</p>` : reading;
      const body = config ? activityRows({ config, saving, err }) : failed;
      return `<section class="set-sec" aria-labelledby="act-h"><h3 id="act-h">Activity collection</h3>`
        + `<p class="set-lead">XO reads each runtime’s own session files to keep Usage, sessions and project activity current.</p>`
        + `<div class="rt-defs">${body}</div></section>`;
    },
    /** @param {Element | null} target @returns {boolean} whether it was this section's */
    click(target) {
      const on = target?.closest("[data-act-on]"), mode = target?.closest("[data-act-mode]");
      if (!on && !mode) return false;
      if (!config || saving || (on ?? mode)?.getAttribute("aria-disabled") === "true") return true;
      if (on) {
        const next = !config.configured.watcher_enabled;
        void save({ watcher_enabled: next }, next ? "Activity collection turns on when the server restarts."
          : "Activity collection stops when the server restarts.");
        return true;
      }
      const v = mode?.getAttribute("data-act-mode");
      if ((v === "all" || v === "active") && v !== config.configured.watcher_source_mode) {
        void save({ watcher_source_mode: v }, v === "all" ? "XO reads every runtime once the server restarts."
          : "XO reads only new chats’ runtime once the server restarts.");
      }
      return true;
    },
    open: read,
  };
}
