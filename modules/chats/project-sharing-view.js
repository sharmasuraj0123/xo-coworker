// @ts-check

// Project settings › Sharing drawn from its state: what's waiting, who has access, sharing it, and what the relay saw.

import { esc } from "../../core/platform/util.js";
import { clockWords } from "../../core/platform/time.js";
import { count } from "../../core/platform/words.js";
import { xi } from "../../core/ui/icons/icon.js";
import { head, section } from "./project-settings-view.js";

/** @import { SharingEvent, SharingRepo, SharingStatus } from "../../core/platform/project-sharing-types.js" */

/** @import { SharingView } from "./project-settings-types.js" */

const ACTIVITY_SHOWN = 10;
const NOBODY = "No other Space has access yet. Share it below, and they get the project and its history.";

/** The relay's entry for a project, with its repo, or null. @param {SharingStatus | null} status @param {string} project */
export function sharedEntry(status, project) {
  const found = Object.entries(status?.repos ?? {}).find(([, entry]) => entry.project === project);
  return found ? { repo: found[0], entry: found[1] } : null;
}

/** Other Spaces that can see the repo; this Space's own row stays at the swarm after every revoke. @param {SharingRepo} entry */
export const othersOf = (entry) => (typeof entry.members === "number" ? Math.max(0, entry.members - 1) : null);

/** shared, solo, parked, waiting (not checked yet) or failed. @param {SharingStatus} status @param {string} project */
export function sharingState(status, project) {
  if (status.cadence === "parked") return "parked";
  if (!status.last_poll_at) return "waiting";
  if (status.last_poll_ok === false) return "failed";
  const found = sharedEntry(status, project);
  return found?.entry.shared && othersOf(found.entry) !== 0 ? "shared" : "solo";
}

/** @typedef {{ pri?: boolean, danger?: boolean, busy?: boolean, off?: boolean, icon?: string, ws?: string }} Look */

/** @param {string} act @param {string} label @param {Look} [look] */
function button(act, label, { pri, danger, busy, off, icon, ws } = {}) {
  const state = busy ? ' aria-busy="true" aria-disabled="true"' : off ? ' aria-disabled="true"' : "";
  const tone = danger ? " btn-danger" : pri ? " btn-pri" : "";
  return `<button type="button" class="btn${tone}" data-shr="${act}"${ws ? ` data-ws="${esc(ws)}"` : ""}${state}>`
    + `${icon ? xi(icon) : ""}${esc(label)}</button>`;
}

/** @param {string} words */
const err = (words) => `<p class="set-err" role="alert">${esc(words)}</p>`;

const OPEN_WORKSPACE = `<button type="button" class="btn" data-set-open="workspace">Open Workspace</button>`;

/** @type {Record<string, string>} */
const PARKED = {
  disabled: "Sharing is switched off on this Space.",
  no_workspace_id: "This Space has no Space ID yet, so it can't share or be shared with.",
  no_auth: "Sign in to your XO account to share projects.",
};

/** @param {SharingStatus} status */
function lastCheck(status) {
  const state = sharingState(status, ""), at = esc(clockWords(status.last_poll_at ?? ""));
  const warn = (/** @type {string} */ words) => `<span class="ps-tone t-warn">${xi("warning")}</span>${words}`;
  if (state === "parked") return warn(esc(PARKED[status.reason ?? ""] ?? "Sharing is paused."));
  if (state === "waiting") return "Sharing hasn't checked yet.";
  if (state === "failed") return warn(`The last check didn't reach XO, at ${at}.`);
  return `<span class="ps-tone t-ok">${xi("check-circle")}</span>Checked ${at}`;
}

/** The relay's last check, and Check now; Check again when the status couldn't be read. @param {SharingView} v */
function statusBar(v) {
  const { status } = v, busy = v.busy === "check";
  const check = button("check", v.errors.status ? "Check again" : "Check now", { icon: "sync", busy, off: !!v.busy && !busy });
  const said = status ? lastCheck(status) : v.errors.status ? "" : "Reading…";
  const fix = status?.cadence === "parked" && status.reason !== "disabled" ? OPEN_WORKSPACE : "";
  return `<div class="ps-bar"><span class="set-note" role="status">${said}</span><div class="set-fa">${fix}${check}</div>`
    + `${v.errors.status ? err(v.errors.status) : ""}</div>`;
}

/** Commits fetched from origin and not applied yet, then Apply. @param {SharingView} v */
function waiting(v) {
  if (v.errors.commits) return section("wait", "Waiting to apply", err(v.errors.commits));
  const c = v.commits;
  if (!c || !c.behind) return "";
  const n = c.behind, busy = v.busy === "apply";
  const rows = c.commits.slice(0, n).map((k) => `<li>${xi("branch")}<span class="ps-sub">${esc(k.subject)}</span>`
    + `<span class="wt-s">${esc(k.author)} · ${esc(clockWords(k.date))}</span></li>`).join("");
  const more = n > c.commits.length ? `<li class="wt-s">and ${n - c.commits.length} more</li>` : "";
  return section("wait", "Waiting to apply", `<div class="set-row is-stack"><div class="acct-top"><div class="set-l">`
    + `<b>${esc(count(n, "new commit"))} on origin/${esc(c.branch)}</b>`
    + `<span>Fetched, not in your copy yet. Apply moves your copy forward to them; it never merges.</span></div>`
    + `<div class="set-fa">${button("apply", `Apply ${n}`, { pri: true, busy, off: !!v.busy && !busy })}</div></div>`
    + `<ul class="ps-commits">${rows}${more}</ul></div>`);
}

/** Who else has access, each with Revoke, which asks first. @param {SharingView} v @param {string} project */
function access(v, project) {
  if (v.errors.members) return section("who", "Spaces with access", err(v.errors.members));
  const state = v.status ? sharingState(v.status, project) : "", m = v.members;
  if (!m) {
    if (state !== "solo" && state !== "shared") return "";
    return section("who", "Spaces with access", `<p class="set-note">${state === "solo" ? NOBODY : "Reading…"}</p>`);
  }
  const own = m.own_workspace_id;
  const owner = m.members.some((x) => x.role === "owner" && x.workspace_id === own);
  const others = m.members.filter((x) => x.status === "active" && x.workspace_id !== own);
  if (!others.length) return section("who", "Spaces with access", `<p class="set-note">${NOBODY}</p>`);
  const rows = others.map((x) => {
    const ws = x.workspace_id, asking = v.asking === ws, busy = v.busy === `revoke:${ws}`;
    const line = [x.role === "owner" ? "Owner" : "Has access", x.bound === false ? "hasn't checked in yet" : ""]
      .filter(Boolean).join(" · ");
    const revoke = `<div class="set-fa">${button("revoke", "Revoke", { ws, off: !!v.busy })}</div>`;
    const act = !owner || x.role === "owner" || asking ? "" : revoke;
    const ask = asking ? `<div class="wt-confirm" role="group" aria-label="Revoke ${esc(ws)}"><p class="wt-q">Revoke ${esc(ws)}? `
      + `It keeps the copy it has and gets nothing new from you.</p><div class="set-fa">${button("keep", "Keep access")}`
      + `${button("revoke-yes", "Revoke", { ws, danger: true, busy })}</div></div>` : "";
    return `<li class="wt-row" data-key="shr:${esc(ws)}"><div class="wt-main"><b>${esc(ws)}</b>`
      + `<span class="wt-s">${esc(line)}</span></div>${act}${ask}</li>`;
  }).join("");
  return section("who", `Spaces with access · ${others.length}`, `<ul class="wt-list">${rows}</ul>`);
}

/** Paste a Space ID, then Share. @param {SharingView} v */
function shareForm(v) {
  if (v.status?.cadence === "parked") return "";
  const busy = v.busy === "share" ? ' aria-busy="true" aria-disabled="true"' : v.busy ? ' aria-disabled="true"' : "";
  return section("share", "Share with another Space", `<div class="set-row ps-share"><form class="ps-share-f" data-shr-form>`
    + `<label class="field" for="shr-id"><span class="sr-only">Their Space ID</span><input id="shr-id" name="space"`
    + ` autocomplete="off" spellcheck="false" placeholder="Paste their Space ID" value="${esc(v.draft)}"`
    + `${v.shareErr ? ' aria-invalid="true" aria-describedby="shr-id-err"' : ""}></label>`
    + `<div class="set-fa"><button type="submit" class="btn btn-pri"${busy}>${xi("share")}Share</button></div></form></div>`
    + (v.shareErr ? `<p class="set-err" id="shr-id-err" role="alert">${esc(v.shareErr)}</p>` : "")
    + `<p class="set-note">They get the project and its history. Their Space ID is on their Settings › Workspace.</p>`);
}

/** @param {SharingEvent} e @returns {[string, string, string]} icon, tone, words */
function eventWords(e) {
  const fetched = /^(\d+) commit/.exec(e.detail);
  const got = fetched ? `Fetched ${count(Number(fetched[1]), "commit")}` : "Fetched new commits";
  if (e.kind === "fetched") return ["download", "t-ok", got];
  if (e.kind === "error") return ["warning", "t-warn", `A check failed: ${e.detail}`];
  if (e.kind === "clone_failed") return ["warning", "t-warn", `Cloning it here failed: ${e.detail}`];
  if (e.kind === "revoked") return ["share", "", "No other Space has access any more"];
  if (e.kind === "shared_with_you") return ["share", "", "Shared with this Space"];
  if (e.kind === "cloned") return ["download", "t-ok", e.detail ? e.detail[0].toUpperCase() + e.detail.slice(1) : "Cloned here"];
  return ["share", "", e.detail || e.kind];
}

/** What the relay saw for the repo since the server started, newest first. @param {SharingView} v @param {string} project */
function activity(v, project) {
  const found = sharedEntry(v.status, project);
  const events = found ? (v.status?.recent ?? []).filter((e) => e.repo === found.repo).slice(-ACTIVITY_SHOWN).reverse() : [];
  if (!events.length) return "";
  return section("seen", "Recent activity", `<ul class="wt-list">${events.map((e) => {
    const [icon, tone, words] = eventWords(e);
    return `<li class="wt-row"><span class="ps-tone ${tone}">${xi(icon)}</span><div class="wt-main"><b>${esc(words)}</b>`
      + `<span class="wt-s">${esc(clockWords(e.at))}</span></div></li>`;
  }).join("")}</ul>`);
}

/** The whole page. @param {SharingView} v @param {string} project */
export function sharingHtml(v, project) {
  const note = v.failed ? err(v.failed) : v.note ? `<p class="set-note" role="status">${esc(v.note)}</p>` : "";
  const intro = `Other Spaces that work on ${esc(v.name)}, and the commits they send you. Nothing of yours changes until you apply.`;
  return head("Sharing", intro) + statusBar(v) + note + waiting(v) + access(v, project) + shareForm(v) + activity(v, project);
}
