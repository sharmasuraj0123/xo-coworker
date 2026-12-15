// @ts-check

// A drive's row from its state: its accounts, then the step of an Add account under way or the list to remove from.

import { esc } from "../../core/platform/util.js";
import { count } from "../../core/platform/words.js";
import { appMark } from "./app-marks.js";
import { connButton, confirmHtml, connectorRow, openLink, pasteForm, waitingHtml } from "./connector-row.js";

/** @import { DriveMeta, DriveState, RowAction } from "./connectors-types" */

/** @import { DriveKind, DriveRemote } from "../../core/platform/connector-response-types.d.ts" */

/** @param {DriveRemote[]} remotes */
function summary(remotes) {
  if (!remotes.length) return "Not connected.";
  const names = remotes.map((r) => `<b>${esc(r.name)}</b>${r.complete ? "" : " (not finished)"}`).join(", ");
  return `${count(remotes.length, "account")}: ${names}. Agents read and write files through ${remotes.length === 1 ? "it" : "them"}.`;
}

/** @param {DriveKind} kind @param {DriveMeta} meta @param {DriveState} state @param {DriveRemote} r */
function accountRow(kind, meta, state, r) {
  const ask = state.confirm === r.name
    ? confirmHtml(kind, `Remove ${r.name}? Agents lose it here; its files stay in ${meta.name}.`,
      { id: "keep", label: "Keep it" }, { id: "remove-yes", label: "Remove", name: r.name, busy: state.busy === "remove" })
    : "";
  const remove = ask ? "" : `<div class="set-fa">${connButton(kind, { id: "remove", label: "Remove", name: r.name })}</div>`;
  return `<li class="acct-item" data-key="${kind}:${esc(r.name)}"><div class="acct-top"><span class="set-l"><b>${esc(r.name)}</b>` +
    (r.complete ? "" : `<span>Not finished: remove it and add it again.</span>`) + `</span>${remove}</div>${ask}</li>`;
}

/** @param {DriveKind} kind @param {DriveMeta} meta @param {DriveState} state */
function more(kind, meta, state) {
  const { provider } = meta;
  const s = state.session;
  if (s && s.sent) return waitingHtml(kind, `Finishing the ${provider} sign-in…`);
  if (s && s.url) {
    return pasteForm(kind, { form: "finish", label: "Address it ended on", submit: "Finish", busy: state.busy === "finish",
      lead: `Sign in to ${provider} in the page that opens. It ends on a page that doesn’t load: copy that page’s address here.`,
      link: openLink(kind, s.url, `Open ${provider}`) });
  }
  if (s) return waitingHtml(kind, `Getting a sign-in link from ${provider}…`);
  if (state.naming) {
    return pasteForm(kind, { form: "name", label: "A name for this account", submit: "Continue", pattern: "[a-z0-9_\\-]{1,32}",
      placeholder: "work", busy: state.busy === "add", hint: "Lowercase letters, digits, - or _. Agents know the drive by it." });
  }
  if (!state.manage || !state.remotes?.length) return "";
  return `<ul class="acct-list">${state.remotes.map((r) => accountRow(kind, meta, state, r)).join("")}</ul>`;
}

/** @param {DriveState} state @returns {RowAction[]} */
function actions(state) {
  if (state.session || state.naming || !state.remotes) return [];
  const manage = state.remotes.length ? [{ id: "manage", label: state.manage ? "Done" : "Manage" }] : [];
  return [...manage, { id: "add", label: "Add account" }];
}

/** @param {DriveKind} kind @param {DriveMeta} meta @param {DriveState} state */
export function driveHtml(kind, meta, state) {
  const base = { who: kind, icon: appMark(kind, meta.name), name: meta.name, err: state.err, more: more(kind, meta, state) };
  if (state.down) return connectorRow({ ...base, tone: "bad", line: esc(state.down), actions: [{ id: "check", label: "Check again" }] });
  if (!state.remotes) return connectorRow({ ...base, line: "Checking…", checking: true, actions: [] });
  return connectorRow({ ...base, tone: state.remotes.length ? "ok" : "", line: summary(state.remotes), actions: actions(state) });
}
