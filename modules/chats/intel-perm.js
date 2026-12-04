// @ts-check

import { esc } from "../../core/platform/index.js";
import { xi } from "../../core/ui/icons/icon.js";

/** @import { IntelWorld } from "./intel-types.js" */

/** A project's and a thread's permission modes (XO's own, not plain Chat's per-request ones). */
const PERM_MODES = [
  { id: "auto", name: "Auto", warn: false,
    help: "The agent's own Auto mode decides. When the agent wants a human, you get a review item." },
  { id: "auto_xo", name: "Auto + XO", warn: false,
    help: "The agent's Auto, plus XO's own checks (protected paths, risky commands)." },
  { id: "skip", name: "Dangerously Skip", warn: true,
    help: "Nothing is checked or asked. The agent acts on its own." },
];
const MODE = new Map(PERM_MODES.map((m) => [m.id, m]));
/** @param {string | null | undefined} id */
export const permMode = (id) => MODE.get(id || "auto") || PERM_MODES[0];

const COORDINATOR_NOTE = "Coordinator: read-only. Writes are handed to a thread.";

/** @typedef {{ kind: "project" | "thread", own: string | null, project: string, on: string }} PermOf */

/** @param {string | null | undefined} v */
const known = (v) => (v && MODE.has(v) ? v : null);

/** A project's own mode, or a thread's own over its project's; the Workspace has none. @param {IntelWorld} world @param {string} s */
export function permOf(world, s) {
  if (s.startsWith("p:")) {
    const c = world.project(s.slice(2));
    if (!c) return null;
    const own = known(c.permissionMode);
    return /** @type {PermOf} */ ({ kind: "project", own, project: own || "auto", on: own || "auto" });
  }
  if (s.startsWith("t:")) {
    const t = world.thread(s.slice(2));
    if (!t) return null;
    const own = known(t.permissionMode), project = known(world.project(t.project)?.permissionMode) || "auto";
    return /** @type {PermOf} */ ({ kind: "thread", own, project, on: own || project });
  }
  return null;
}

/** What the root row shows: the mode in effect, "(project default)" when a thread follows its project. @param {PermOf} pm */
export function permWords(pm) {
  const m = permMode(pm.on);
  const inherited = pm.kind === "thread" && !pm.own ? ` <span class="iq-pv">(project default)</span>` : "";
  return `<span${m.warn ? ' class="is-warn"' : ""}>${esc(m.name)}</span>${inherited}`;
}

const CHECK = xi("check", "iq-ck");
/** @param {string} value @param {string} name @param {string} help @param {boolean} sel @param {boolean} warn @param {string} wait */
const row = (value, name, help, sel, warn, wait) => `<button type="button" class="iq-opt is-tall${sel ? " is-sel" : ""}"` +
  ` role="radio" aria-checked="${sel}" data-lperm="${esc(value)}"${wait}><span class="iq-pm">` +
  `<span class="iq-n${warn ? " is-warn" : ""}">${esc(name)}</span><span class="iq-pd">${esc(help)}</span></span>${CHECK}</button>`;

/** A thread can follow its project; a project says its coordinator only reads. @param {PermOf} pm @param {string} wait */
export function permPage(pm, wait) {
  const follow = pm.kind === "thread"
    ? row("", "Use project setting", `The project's is ${permMode(pm.project).name}.`, !pm.own, false, wait) : "";
  const sel = (/** @type {string} */ id) => (pm.kind === "thread" ? pm.own === id : pm.on === id);
  const rows = follow + PERM_MODES.map((m) => row(m.id, m.name, m.help, sel(m.id), m.warn, wait)).join("");
  return `<div class="iq-opts" data-key="opts-perm" role="radiogroup" aria-labelledby="iq-hh">${rows}</div>` +
    (pm.kind === "project" ? `<p class="iq-rl">${COORDINATOR_NOTE}</p>` : "");
}
