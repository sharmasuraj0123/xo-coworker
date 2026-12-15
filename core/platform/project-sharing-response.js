// @ts-check

import { isResponseObject } from "./http.js";
import { requestChecked } from "./response.js";

/** @import * as Wire from "./project-sharing-types.d.ts" */

/** @param {unknown} v */
const text = (v) => typeof v === "string";
/** @param {unknown} v */
const flag = (v) => typeof v === "boolean";
/** @param {unknown} v */
const count = (v) => typeof v === "number" && Number.isSafeInteger(v) && v >= 0;
/** @param {unknown} v @param {(field: unknown) => boolean} check */
const nullable = (v, check) => v === null || check(v);
/** @param {unknown} v @param {(field: unknown) => boolean} check */
const listOf = (v, check) => Array.isArray(v) && v.every(check);

/** @param {unknown} v @returns {v is Wire.SharingRepo} */
const isRepo = (v) => isResponseObject(v) && nullable(v.project, text) && flag(v.shared) && flag(v.available)
  && (v.members === undefined || nullable(v.members, count)) && nullable(v.last_fetch_at, text) && nullable(v.last_error, text);
/** @param {unknown} v @returns {v is Wire.SharingEvent} */
const isEvent = (v) => isResponseObject(v) && text(v.at) && text(v.repo) && text(v.kind) && text(v.detail);
/** @param {unknown} v @returns {v is Wire.SharingStatus} */
const isStatus = (v) => isResponseObject(v) && flag(v.enabled) && nullable(v.reason, text) && text(v.cadence)
  && nullable(v.last_poll_at, text) && nullable(v.last_poll_ok, flag) && isResponseObject(v.repos)
  && Object.values(v.repos).every(isRepo) && listOf(v.recent, isEvent) && nullable(v.own_workspace_id, text) && text(v.watch_branch);
/** @param {unknown} v @returns {v is Wire.CheckReceipt} */
const isCheck = (v) => isResponseObject(v) && v.ok === true;

/** @param {unknown} v @returns {v is Wire.SharingCommit} */
const isCommit = (v) => isResponseObject(v) && text(v.hash) && text(v.subject) && text(v.author) && text(v.date);
/** @param {unknown} v @returns {v is Wire.ProjectCommits} */
const isCommits = (v) => isResponseObject(v) && text(v.project_id) && text(v.branch) && text(v.source)
  && nullable(v.behind, count) && listOf(v.commits, isCommit) && text(v.path);
/** @param {unknown} v @returns {v is Wire.SharingMember} */
const isMember = (v) => isResponseObject(v) && text(v.workspace_id) && text(v.role) && text(v.status)
  && (v.bound === undefined || flag(v.bound));
/** @param {unknown} v @returns {v is Wire.ProjectMembers} */
const isMembers = (v) => isResponseObject(v) && text(v.project_id) && text(v.repo) && nullable(v.own_workspace_id, text)
  && listOf(v.members, isMember);
/** @param {unknown} v @returns {v is Wire.SharingReceipt} */
const isReceipt = (v) => isResponseObject(v) && v.ok === true && text(v.repo);
/** @param {unknown} v @returns {v is Wire.ApplyReceipt} */
const isApplied = (v) => isResponseObject(v) && text(v.project_id) && text(v.branch) && count(v.applied) && nullable(v.head, text);

/** @param {unknown} v @returns {v is Wire.RemovalWorktree} */
const isWorktree = (v) => isResponseObject(v) && text(v.path) && nullable(v.branch, text) && flag(v.xo)
  && [v.chat_id, v.thread_ts].every((id) => id === undefined || nullable(id, text)) && (v.reason === undefined || text(v.reason));
/** @param {unknown} v @returns {v is Wire.ProjectRemoval} */
const isRemoval = (v) => isResponseObject(v) && text(v.project_id) && flag(v.can_remove)
  && listOf(v.blockers, (b) => isResponseObject(b) && text(b.code) && text(b.message))
  && listOf(v.peers, (p) => isResponseObject(p) && text(p.user_id) && text(p.role) && nullable(p.label, text))
  && nullable(v.repo, text) && isResponseObject(v.worktrees)
  && listOf(v.worktrees.removable, isWorktree) && listOf(v.worktrees.blocking, isWorktree);
/** @param {unknown} v @returns {v is Wire.RemovalReceipt} */
const isRemoved = (v) => isResponseObject(v) && text(v.project_id) && v.removed === true;

/** What xo-space takes as a Space ID: no spaces, at most 100 characters. */
export const SPACE_ID = /^\S{1,100}$/;

const enc = encodeURIComponent;
/** @param {string} project */
const at = (project) => `/xo-projects/${enc(project)}`;

export const projectSharingApi = {
  /** @param {AbortSignal} [signal] */
  status: (signal) => requestChecked("/project-sharing/status", isStatus, { signal }),
  /** Asks the relay to check now instead of at its next minute. @param {AbortSignal} [signal] */
  check: (signal) => requestChecked("/project-sharing/check", isCheck, { method: "POST", body: {}, signal }),
  /** @param {string} project @param {AbortSignal} [signal] */
  commits: (project, signal) => requestChecked(`${at(project)}/commits`, isCommits, { query: { limit: 20 }, signal }),
  /** @param {string} project @param {AbortSignal} [signal] */
  members: (project, signal) => requestChecked(`${at(project)}/members`, isMembers, { signal }),
  /** @param {string} project @param {string} space @param {AbortSignal} [signal] */
  share: (project, space, signal) =>
    requestChecked(`${at(project)}/share`, isReceipt, { method: "POST", body: { workspace_id: space }, signal }),
  /** @param {string} project @param {string} space @param {AbortSignal} [signal] */
  revoke: (project, space, signal) =>
    requestChecked(`${at(project)}/revoke`, isReceipt, { method: "POST", body: { workspace_id: space }, signal }),
  /** Fast-forwards the project to origin/<branch>; never merges. @param {string} project @param {AbortSignal} [signal] */
  apply: (project, signal) => requestChecked(`${at(project)}/apply`, isApplied, { method: "POST", body: {}, signal }),
  /** @param {string} project @param {AbortSignal} [signal] */
  removal: (project, signal) => requestChecked(`${at(project)}/removal`, isRemoval, { signal }),
  /** The server checks everything again first. @param {string} project @param {string} typed @param {AbortSignal} [signal] */
  remove: (project, typed, signal) =>
    requestChecked(at(project), isRemoved, { method: "DELETE", body: { confirm_project_id: typed }, signal }),
};
