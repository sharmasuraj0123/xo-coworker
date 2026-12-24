// @ts-check

// Settings › Workspace drawn from its state: This Space's rows, then the folders and what saving them does.

import { esc } from "../../core/platform/util.js";
import { ICON } from "../../core/ui/icons/names.js";
import { canRestart } from "./server.js";

/** @import { SpaceSetup } from "../../core/platform/space-setup-response.js" */

/** @import { Roots, RuntimeConfig } from "../../core/platform/runtime-config-types.d.ts" */

/** @typedef {{ config: RuntimeConfig, draft: Roots | null, phase: "" | "saving" | "restarting", err: string }} FoldersState */

/** @type {[keyof Roots, string, string][]} */
const FOLDERS = [
  ["xo_projects_root", "Projects folder", "New and cloned projects go here."],
  ["quirq_state_root", "Space data folder", "Threads, memory, jobs and the Inbox live here."],
];
const GITHUB_FROM = { connector: " · from the saved connection in Connectors", env: " · from GITHUB_PAT in Secrets" };
const OPEN_CONNECTORS = `<button type="button" class="btn" data-set-open="accounts">Open Connectors</button>`;

/** @param {string} label @param {string} line @param {string} [action] @param {string} [tone] */
const row = (label, line, action = "", tone = "") => `<div class="set-row acct"><div class="acct-top"><div class="set-l"><b>${label}</b>`
  + `<span class="acct-s t-${tone || "none"}">${line}</span></div>${action ? `<div class="set-fa">${action}</div>` : ""}</div></div>`;

/** @param {SpaceSetup["xo"]} xo @returns {[string, string]} */
const xoWords = (xo) => (xo.status === "connected" ? ["Signed in. Usage is reported to your XO account.", "ok"]
  : xo.status === "not_configured" ? ["Not signed in.", ""]
    : xo.status === "rejected" ? ["XO no longer accepts this Space’s sign-in.", "bad"] : ["Couldn’t check just now.", "warn"]);

/** The Space's id, owner and XO account; GitHub only once it's verified a login. @param {SpaceSetup} setup */
export function spaceRows({ space, xo, github }) {
  const id = space.status === "configured" && space.id;
  const idRow = id ? row("Space ID", `<b>${esc(id)}</b> · others paste it to share a project with you`,
    `<button type="button" class="btn" data-ws="copy">${ICON.copy}Copy ID</button>`)
    : row("Space ID", space.status === "not_configured" ? "Not set up yet." : "Couldn’t read it just now.", "", "warn");
  const [account, tone] = xoWords(xo);
  const from = github.source === "connector" || github.source === "env" ? GITHUB_FROM[github.source] : "";
  const gh = github.status === "connected" && github.username ? row("GitHub", `@${esc(github.username)}${from}`, OPEN_CONNECTORS) : "";
  return idRow + row("Owner", space.owner ? esc(space.owner) : "Not set.") + row("XO account", account, "", tone) + gh;
}

/** What's in the fields: what's typed, else what's saved. @param {FoldersState} s */
export const typed = (s) => s.draft ?? s.config.roots.configured;
/** @param {FoldersState} s */
export const dirty = (s) => !!s.draft && FOLDERS.some(([key]) => s.draft?.[key].trim() !== s.config.roots.configured[key]);
/** A restart moves the server to saved folders, unless it runs in a terminal or the installer mounts them. @param {RuntimeConfig} c */
export const restartMoves = (c) => canRestart(c.restart_mode) && !c.managed_container;

/** @param {[keyof Roots, string, string]} folder @param {FoldersState} s */
function folderRow([key, label, line], s) {
  const using = s.config.roots.applied[key];
  const now = using !== s.config.roots.configured[key] ? ` In use until the server restarts: ${esc(using)}.` : "";
  return `<div class="set-row is-stack"><div class="set-l"><b id="ws-${key}-l">${label}</b><span>${line}${now}</span></div>`
    + `<label class="field"><input id="ws-${key}" data-ws-root="${key}" value="${esc(typed(s)[key])}" spellcheck="false"`
    + ` autocomplete="off" aria-labelledby="ws-${key}-l"${s.phase ? " readonly" : ""}></label></div>`;
}

/** @param {FoldersState} s @param {boolean} waiting */
function saveWords(s, waiting) {
  const moves = restartMoves(s.config);
  if (dirty(s)) {
    return ["Save folders", moves ? "The server restarts to use a new folder. Open threads pick up where they were."
      : "Saved folders are used once the server restarts."];
  }
  if (waiting) return ["Waiting for a restart", "The saved folders are used once the server restarts."];
  return ["Nothing to save", "Change a folder and XO restarts its server to use it. Open threads pick up where they were."];
}

/** How to move to saved folders when XO can't restart into them. @param {RuntimeConfig} c */
const moveHint = (c) => (c.managed_container
  ? `<p class="set-note">Run the installer again on this machine to move to them: <code>${esc(c.roots.apply_command)}</code></p>`
  : `<p class="set-note">This server runs in a terminal. Restart it there to use them.</p>`);

/** @param {FoldersState} s */
function saveRow(s) {
  const waiting = !dirty(s) && s.config.roots.change_required, moves = restartMoves(s.config);
  const [title, line] = saveWords(s, waiting);
  const label = s.phase === "saving" ? "Saving…" : s.phase === "restarting" ? "Restarting…"
    : waiting ? "Restart" : moves ? "Save and restart" : "Save";
  const can = dirty(s) || (waiting && moves);
  const state = s.phase ? ' aria-busy="true" aria-disabled="true"' : can ? "" : ' disabled aria-disabled="true"';
  const button = `<button type="button" class="btn${can || s.phase ? " btn-pri" : ""}" data-ws="save"${state}>${label}</button>`;
  const hint = (dirty(s) || waiting) && !moves ? moveHint(s.config) : "";
  return `<div class="set-row acct" data-key="ws:save"><div class="acct-top"><div class="set-l"><b>${title}</b>`
    + `<span role="status">${line}</span></div><div class="set-fa">${button}</div></div>`
    + hint + (s.err ? `<p class="set-err" role="alert">${esc(s.err)}</p>` : "") + `</div>`;
}

/** @param {FoldersState} s */
export const foldersHtml = (s) => FOLDERS.map((f) => folderRow(f, s)).join("") + saveRow(s);
