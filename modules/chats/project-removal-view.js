// @ts-check

// Project settings › Project drawn from its state: where the project lives, then removing it from this Space in three steps.

import { esc } from "../../core/platform/util.js";
import { count } from "../../core/platform/words.js";
import { xi } from "../../core/ui/icons/icon.js";
import { head, section } from "./project-settings-view.js";

/** @import { RemovalWorktree } from "../../core/platform/project-sharing-types.js" */

/** @import { RemovalView } from "./project-settings-types.js" */

/** @typedef {{ busy?: boolean, off?: boolean, icon?: string, key?: string }} Look */

/** @param {string} act @param {string} label @param {Look} [look] */
function button(act, label, { busy, off, icon, key } = {}) {
  const state = busy ? ' aria-busy="true" aria-disabled="true"' : off ? ' aria-disabled="true"' : "";
  return `<button type="button" class="btn" data-psr="${act}"${key ? ` data-key="${esc(key)}"` : ""}`
    + `${state}>${icon ? xi(icon) : ""}${esc(label)}</button>`;
}

/** Only the project's name, typed, lets Remove project through, and only once nothing blocks it. @param {RemovalView} v */
export const canRemove = (v) => !!v.removal?.can_remove && v.typed.trim() === v.project && !v.busy;

/** @param {string} icon @param {string} label @param {string} value @param {string} [action] */
const about = (icon, label, value, action = "") => `<div class="set-row ps-row"><span class="ps-tone">${xi(icon)}</span>`
  + `<div class="set-l"><b>${esc(label)}</b><span>${esc(value)}</span></div>${action ? `<div class="set-fa">${action}</div>` : ""}</div>`;

/** The folder, the repo and the ID, each only when it's known. @param {RemovalView} v */
function aboutHtml(v) {
  const repo = v.removal?.repo;
  const open = repo?.startsWith("github.com/")
    ? `<a class="btn" href="https://${esc(repo)}" target="_blank" rel="noopener noreferrer">${xi("external-link")}Open</a>` : "";
  return section("about", "About", (v.path ? about("folder", "Folder", v.path, button("copy", "Copy path", { icon: "copy" })) : "")
    + (repo ? about("github", "Repository", repo, open) : "") + about("tag", "Project ID", v.project));
}

/** @param {number} n @param {boolean} done @param {string} body */
const step = (n, done, body) => `<li class="ps-step${done ? " is-done" : ""}">`
  + `<span class="ps-n">${done ? xi("check", "", "xs") : n}</span><div class="ps-step-b">${body}</div></li>`;

/** @param {RemovalWorktree} t */
const where = (t) => `<b>${esc(t.path)}</b>${t.branch ? `<span class="wt-s">${esc(t.branch)}</span>` : ""}`;

/** An XO worktree that holds nothing to lose: removable here. @param {RemovalWorktree} t @param {RemovalView} v */
function removableRow(t, v) {
  const key = `${t.chat_id}/${t.thread_ts}`;
  return `<li class="wt-row"><div class="wt-main">${where(t)}</div>`
    + `${button("worktree", "Remove", { key, busy: v.busy === `wt:${key}`, off: !!v.busy })}</li>`;
}

/** @param {RemovalWorktree} t */
const blockingRow = (t) => `<li class="wt-row"><div class="wt-main">${where(t)}`
  + `<span class="wt-s is-warn">${esc(t.reason ?? "")}</span></div></li>`;

const OPEN_SHARING = `<button type="button" class="btn" data-ps-page="sharing">${xi("share")}Open Sharing</button>`;
const OPEN_WORKTREES = `<button type="button" class="btn" data-set-open="worktrees">${xi("branch")}Open Worktrees</button>`;

/** Other Spaces keep their copy; the check doesn't block on them, so this only says so. @param {RemovalView} v */
function spaces(v) {
  if (!v.others) return "";
  const one = v.others === 1;
  return `<p>${esc(count(v.others, "other Space"))} still ${one ? "has" : "have"} access. Removing it here doesn't revoke `
    + `${one ? "it" : "them"}: ${one ? "it keeps its" : "they keep their"} copy and ${one ? "stops" : "stop"} getting yours.</p>`;
}

/** Step 1: what the removal check blocks on, each with a way to clear it. @param {RemovalView} v */
function blockers(v) {
  const again = button("recheck", "Check again", { icon: "sync", busy: v.busy === "check", off: !!v.busy });
  if (v.error) return step(1, false, `<p class="set-err" role="alert">${esc(v.error)}</p><div class="set-fa">${again}</div>`);
  const r = v.removal;
  if (!r) return step(1, false, `<span>Checking what stands in the way…</span>`);
  const share = v.others ? OPEN_SHARING : "";
  if (!r.blockers.length) {
    const ok = `<span>Nothing stands in the way.</span>${spaces(v)}`;
    return step(1, true, share ? `${ok}<div class="set-fa">${share}</div>` : ok);
  }
  const { removable, blocking } = r.worktrees;
  const trees = removable.length ? `<p>These threads' worktrees hold nothing that isn't kept elsewhere, so they can go:</p>`
    + `<ul class="wt-list">${removable.map((t) => removableRow(t, v)).join("")}</ul>` : "";
  const held = blocking.length ? `<p>These hold work or aren't XO's, so XO won't remove them here:</p>`
    + `<ul class="wt-list">${blocking.map(blockingRow).join("")}</ul>` : "";
  const peers = r.peers.length ? `<ul class="wt-list">${r.peers.map((p) => `<li class="wt-row"><div class="wt-main">`
    + `<b>${esc(p.label || p.user_id)}</b><span class="wt-s">${esc(p.role)}</span></div></li>`).join("")}</ul>` : "";
  const said = r.blockers.map((b) => `<p>${esc(b.message)}</p>`).join("");
  const open = blocking.some((t) => t.xo) ? OPEN_WORKTREES : "";
  return step(1, false, said + peers + trees + held + spaces(v) + `<div class="set-fa">${share}${open}${again}</div>`);
}

/** Step 2: what goes with the folder, and what stays. @param {RemovalView} v */
function goes(v) {
  const r = v.removal;
  if (!r) return "";
  const trees = r.worktrees.removable.length + r.worktrees.blocking.length;
  const stays = r.repo ? ` ${esc(r.repo)} stays where it is, and sharing won't clone it back here.`
    : " It has no repository, so this may be its only copy.";
  return step(2, true, `<span>The folder${v.path ? ` ${esc(v.path)}` : ""} goes, with its threads, memory and files`
    + `${trees ? ` and ${esc(count(trees, "worktree"))}` : ""}.${stays}</span>`);
}

/** Step 3: type the project's name. @param {RemovalView} v */
const typeStep = (v) => step(3, false, `<label for="psr-name">Type <b>${esc(v.project)}</b> to confirm.</label>`
  + `<span class="field"><input id="psr-name" autocomplete="off" spellcheck="false" autocapitalize="off"`
  + ` placeholder="${esc(v.project)}" value="${esc(v.typed)}"></span>`);

/** @param {RemovalView} v */
function removeButton(v) {
  const state = v.busy === "remove" ? ' aria-busy="true" aria-disabled="true"' : canRemove(v) ? "" : ' disabled aria-disabled="true"';
  return `<div class="set-fa"><button type="button" class="btn btn-danger" data-psr="remove"${state}>`
    + `${xi("delete")}Remove project</button></div>`;
}

/** The whole page. @param {RemovalView} v @param {string} name */
export function removalHtml(v, name) {
  const note = v.failed ? `<p class="set-err" role="alert">${esc(v.failed)}</p>`
    : v.note ? `<p class="set-note" role="status">${esc(v.note)}</p>` : "";
  const lead = `<p class="wt-q"><b>This deletes the project folder on this machine, with its threads and memory.</b>`
    + (v.removal?.repo ? " Its repository and the copies in other Spaces stay." : "") + `</p>`;
  return head("Project", `Where ${esc(name)} lives, and removing it from this Space.`) + aboutHtml(v)
    + section("remove", "Remove from this Space", `<div class="wt-confirm" role="group" aria-labelledby="ps-remove-h">${lead}`
      + `<ol class="ps-steps">${blockers(v)}${goes(v)}${typeStep(v)}</ol>${removeButton(v)}${note}</div>`);
}
