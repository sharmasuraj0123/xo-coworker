// @ts-check

// The row every connector draws in Settings › Connectors: its name and state, one or two actions, then what's under way.

import { ApiError } from "../../core/platform/http.js";
import { esc } from "../../core/platform/util.js";
import { xi } from "../../core/ui/icons/icon.js";
import { requestFailureMessage } from "../../core/services/notices/failures.js";

/** @import { ConnectorRow, PasteForm, RowAction } from "./connectors-types" */

/** What a row's own actions draw; the answers to a question (Keep it, Remove) stay words. @type {Record<string, string>} */
export const ACTION_ICON = {
  check: "sync", in: "sign-in", again: "sign-in", out: "sign-out", token: "key", setup: "download",
  add: "plus", replace: "edit", remove: "delete", manage: "settings-general", connect: "plug", on: "plug",
};

/** @param {string} who @param {RowAction} a */
export function connButton(who, a) {
  const tone = a.danger ? " btn-danger" : a.pri ? " btn-pri" : "";
  const off = a.busy ? ' aria-busy="true" aria-disabled="true"' : a.off ? ' disabled aria-disabled="true"' : "";
  const name = a.name ? ` data-name="${esc(a.name)}"` : "";
  const icon = ACTION_ICON[a.icon || a.id];
  return `<button type="button" class="btn${tone}" data-conn="${who}:${a.id}"${name}${off}>${icon ? xi(icon) : ""}${esc(a.label)}</button>`;
}

/** A link that opens a sign-in page in a new tab. @param {string} who @param {string} url @param {string} label */
export const openLink = (who, url, label) =>
  `<a class="btn" href="${esc(url)}" target="_blank" rel="noopener noreferrer" data-conn-link="${who}">` +
  `${esc(label)}${xi("external-link")}</a>`;

/** @param {ConnectorRow} row */
export function connectorRow(row) {
  const more = row.more || "";
  const spin = row.checking ? '<i class="spin" aria-hidden="true"></i> ' : "";
  const actions = row.actions.length ? `<div class="set-fa">${row.actions.map((a) => connButton(row.who, a)).join("")}</div>` : "";
  return `<div class="set-row acct${more ? " is-stack" : ""}" data-key="acct:${row.who}">` +
    `<div class="acct-top"><div class="set-l"><b><span class="acct-ic" aria-hidden="true">${row.icon}</span>${esc(row.name)}</b>` +
    `<span class="acct-s t-${row.tone || "none"}" role="status">${spin}${row.line}</span></div>` +
    actions + `</div>` + more + (row.err ? `<p class="set-err" role="alert">${esc(row.err)}</p>` : "") + `</div>`;
}

/** Asks before a sign-out or a removal. @param {string} who @param {string} question @param {RowAction} keep @param {RowAction} yes */
export const confirmHtml = (who, question, keep, yes) =>
  `<p class="acct-q">${esc(question)}</p><div class="set-fa">${connButton(who, keep)}${connButton(who, { ...yes, danger: true })}</div>`;

/** A one-field form: a token, a code, the address a sign-in ended on, or a name. @param {string} who @param {PasteForm} f */
export function pasteForm(who, f) {
  const field = `${who}-${f.form}`;
  const attrs = (f.pattern ? ` pattern="${f.pattern}" maxlength="32"` : "") + (f.placeholder ? ` placeholder="${esc(f.placeholder)}"` : "");
  const busy = f.busy ? ' aria-busy="true" aria-disabled="true"' : "";
  const type = f.secret ? "password" : "text";
  return `<form class="set-form" data-conn-form="${who}:${f.form}">` + (f.lead ? `<p class="acct-q">${f.lead}</p>` : "") +
    `<label class="field" for="${field}"><span>${esc(f.label)}</span>` +
    `<input id="${field}" name="value" type="${type}" autocomplete="off" spellcheck="false" required${attrs}></label>` +
    (f.hint ? `<p class="set-note">${f.hint}</p>` : "") +
    `<div class="set-fa">${f.link || ""}${connButton(who, { id: "close", label: "Cancel" })}` +
    `<button type="submit" class="btn btn-pri"${busy}>${esc(f.submit)}</button></div></form>`;
}

/** A line with a spinner and a Cancel, while a sign-in finishes on the server. @param {string} who @param {string} text */
export const waitingHtml = (who, text) =>
  `<div class="acct-code"><span class="set-note"><i class="spin" aria-hidden="true"></i> ${esc(text)}</span>` +
  `${connButton(who, { id: "close", label: "Cancel" })}</div>`;

/** Only an https page is opened for a sign-in. @param {unknown} value */
export function httpsUrl(value) {
  if (typeof value !== "string") return "";
  try {
    const url = new URL(value);
    return url.protocol === "https:" && !url.username && !url.password ? url.href : "";
  } catch (error) {
    if (!(error instanceof TypeError)) throw error;
    return "";
  }
}

/** The server's words for a refusal (a bad token), else the fallback. @param {unknown} error @param {string} fallback */
export function failureText(error, fallback) {
  const said = error instanceof ApiError && error.status >= 400 && error.status < 500;
  const text = said ? error.message : requestFailureMessage(error, fallback);
  return /^\d{3} /.test(text) ? fallback : text;
}
