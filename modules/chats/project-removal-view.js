// @ts-check

// Project settings › Project drawn from its state: where the project lives, then removing it from this Space: type its name, and it goes.

import { esc } from "../../core/platform/util.js";
import { xi } from "../../core/ui/icons/icon.js";
import { head, section } from "./project-settings-view.js";

/** @import { RemovalView } from "./project-settings-types.js" */

/** Only the project's name, typed, lets Remove project through; what stands in the way is the server's to say. @param {RemovalView} v */
export const canRemove = (v) => v.typed.trim() === v.project && !v.busy;

/** @param {string} icon @param {string} label @param {string} value @param {string} [action] */
const about = (icon, label, value, action = "") => `<div class="set-row ps-row"><span class="ps-tone">${xi(icon)}</span>`
  + `<div class="set-l"><b>${esc(label)}</b><span>${esc(value)}</span></div>${action ? `<div class="set-fa">${action}</div>` : ""}</div>`;

const COPY_PATH = `<button type="button" class="btn" data-psr="copy">${xi("copy")}Copy path</button>`;

/** The folder, the repo and the ID, each only when it's known. @param {RemovalView} v */
function aboutHtml(v) {
  const repo = v.repo;
  const open = repo?.startsWith("github.com/")
    ? `<a class="btn" href="https://${esc(repo)}" target="_blank" rel="noopener noreferrer">${xi("external-link")}Open</a>` : "";
  return section("about", "About", (v.path ? about("folder", "Folder", v.path, COPY_PATH) : "")
    + (repo ? about("github", "Repository", repo, open) : "") + about("tag", "Project ID", v.project));
}

const OPEN_WORKTREES = `<div class="set-fa"><button type="button" class="btn" data-set-open="worktrees">${xi("branch")}`
  + `Open Worktrees</button></div>`;

/** @param {RemovalView} v */
function removeButton(v) {
  const busy = v.busy === "remove";
  const state = busy ? ' aria-busy="true" aria-disabled="true"' : canRemove(v) ? "" : ' disabled aria-disabled="true"';
  return `<div class="set-fa"><button type="button" class="btn btn-danger" data-psr="remove"${state}>`
    + `${xi("delete")}${busy ? "Removing…" : "Remove project"}</button></div>`;
}

/** The whole page. @param {RemovalView} v @param {string} name */
export function removalHtml(v, name) {
  const note = v.failed ? `<p class="set-err" role="alert">${esc(v.failed)}</p>${v.code === "linked_worktree" ? OPEN_WORKTREES : ""}`
    : v.note ? `<p class="set-note" role="status">${esc(v.note)}</p>` : "";
  return head("Project", `Where ${esc(name)} lives, and removing it from this Space.`) + aboutHtml(v)
    + section("remove", "Remove from this Space", `<div class="wt-confirm" role="group" aria-labelledby="ps-remove-h">`
      + `<p class="wt-q"><b>This deletes the project folder on this machine, with its threads, memory and files.</b>`
      + ` Its remote repository and the copies in other Spaces stay, if it has any.</p>`
      + `<label for="psr-name">Type <b>${esc(v.project)}</b> to confirm.</label>`
      + `<span class="field"><input id="psr-name" autocomplete="off" spellcheck="false" autocapitalize="off"`
      + ` placeholder="${esc(v.project)}" value="${esc(v.typed)}"></span>${removeButton(v)}${note}</div>`);
}
