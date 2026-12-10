// @ts-check

import { esc } from "../../core/platform/index.js";
import { xi } from "../../core/ui/icons/icon.js";
import { rtName } from "../../core/services/runtimes.js";

/** @import { IntelWorld } from "./intel-types.js" */

/** A project's and a thread's permission modes (XO's own, not plain Chat's per-request ones). */
const PERM_MODES = [
  { id: "auto", name: "Auto", danger: false },
  { id: "auto_xo", name: "Auto + XO", danger: false },
  { id: "skip", name: "Dangerously Skip", danger: true },
];
const MODE = new Map(PERM_MODES.map((m) => [m.id, m]));
/** Each mode as the runtimes list it in their permissions.mode. @type {Record<string, string>} */
const WIRE = { auto: "auto", auto_xo: "auto_reviewed", skip: "bypass" };
/** @param {string | null | undefined} id */
export const permMode = (id) => MODE.get(id || "auto") || PERM_MODES[0];

/** @typedef {{ kind: "project" | "thread", own: string | null, project: string, on: string } & Takes} PermOf */

/** @typedef {{ agent?: string | null, offers?: string[] | null }} Takes */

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
    const agent = t.session?.agent || null, rt = (world.state.runtimes || []).find((r) => r.name === agent);
    const values = rt?.features?.features?.["permissions.mode"]?.values;
    // the modes its runtime takes; a runtime that lists none is offered all three
    const offers = values ? PERM_MODES.map((m) => m.id).filter((id) => values.includes(WIRE[id])) : null;
    return /** @type {PermOf} */ ({ kind: "thread", own, project, on: own || project, agent, offers });
  }
  return null;
}

/** What the root row shows: the mode in effect, "(project default)" when a thread follows its project. @param {PermOf} pm */
export function permWords(pm) {
  const m = permMode(pm.on);
  const lacks = pm.offers && !pm.offers.includes(pm.on) ? ` (not on ${rtName(pm.agent)})` : "";
  const note = lacks || (pm.kind === "thread" && !pm.own ? " (project default)" : "");
  const inherited = note ? `<span class="iq-pv">${esc(note)}</span>` : "";
  return `<span${m.danger ? ' class="is-danger"' : ""}>${esc(m.name)}</span>${inherited}`;
}

const CHECK = xi("check", "iq-ck");
/** @param {string} value @param {string} name @param {boolean} sel @param {boolean} danger @param {string} wait */
const row = (value, name, sel, danger, wait) => `<button type="button" class="iq-opt${sel ? " is-sel" : ""}" role="radio"` +
  ` aria-checked="${sel}" data-lperm="${esc(value)}"${wait}>` +
  `<span class="iq-n${danger ? " is-danger" : ""}">${esc(name)}</span>${CHECK}</button>`;

/** The modes, one row each (a thread's: those its runtime takes); it can follow its project. @param {PermOf} pm @param {string} wait */
export function permPage(pm, wait) {
  const follow = pm.kind === "thread" ? row("", "Use project setting", !pm.own, false, wait) : "";
  const sel = (/** @type {string} */ id) => (pm.kind === "thread" ? pm.own === id : pm.on === id);
  const offered = PERM_MODES.filter((m) => !pm.offers || pm.offers.includes(m.id) || sel(m.id));
  const rows = follow + offered.map((m) => row(m.id, m.name, sel(m.id), m.danger, wait)).join("");
  return `<div class="iq-opts" data-key="opts-perm" role="radiogroup" aria-labelledby="iq-hh">${rows}</div>`;
}
