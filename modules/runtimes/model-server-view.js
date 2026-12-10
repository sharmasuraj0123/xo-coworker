// @ts-check
import { esc } from "../../core/platform/util.js";

/** @import { FoundServer, SavedServer, CheckedServer, TriedModel, ModelStatus } from "../../core/platform/model-server-types" */

/** @param {string} action @param {string} label @param {{id?: string, primary?: boolean, disabled?: boolean}} [options] */
const button = (action, label, { id = "", primary = false, disabled = false } = {}) =>
  `<button type="button" class="btn btn-lg${primary ? " btn-pri" : ""}" data-ms-action="${action}" ` +
  `data-ms-id="${esc(id)}"${disabled ? ' aria-disabled="true"' : ""}>${label}</button>`;

/** @param {string} value */
const fixHtml = (value) => `<p class="ms-fix" role="status">${esc(value)}</p>`;

/** @param {string} value */
const note = (value) => `<p class="set-note">${value}</p>`;

/** @param {number | null} window */
const windowText = (window) => window === null ? "Window unknown" : `${window.toLocaleString()} tokens`;

/** @param {SavedServer} server @param {Map<string, ModelStatus>} statuses @param {boolean} reading */
function health(server, statuses, reading) {
  const rows = server.models.map((model) => ({ ...model, status: statuses.get(`${server.provider_id}/${model.id}`) }));
  const first = rows[0]?.status;
  const sharedFix = first?.status === "error" && rows.every(({ status }) => status?.status === "error" && status.fix === first.fix);
  let summary = "";
  if (sharedFix) summary = fixHtml(first.fix);
  else if (rows.length && rows.every(({ status }) => status?.status === "ok")) summary = '<p class="ms-ready">Ready</p>';
  else if (!rows.some(({ status }) => status?.status === "error")) summary = note(reading ? "Checking status…" : "Status unavailable");
  const models = rows.map(({ id, window, status }) => `<li><span class="ms-model-id">${esc(id)}</span> · ${windowText(window)}` +
    (!sharedFix && status?.status === "error" ? fixHtml(status.fix) : "") + '</li>').join("");
  return summary + (models ? `<ul class="ms-models" role="list" aria-label="Saved models">${models}</ul>` : "");
}

/** @param {string} id @param {string} title @param {string} inner */
const section = (id, title, inner) =>
  `<section class="set-sec ms-section" aria-labelledby="${id}"><h3 id="${id}">${title}</h3>${inner}</section>`;

/** @param {CheckedServer | null} checked @param {string} selected @param {TriedModel | null} tried */
function previewHtml(checked, selected, tried) {
  const model = checked?.models.find((m) => m.id === selected);
  if (!checked || !model) return { choice: "", status: "", fix: "" };
  const preview = tried?.model === selected ? tried : null;
  const window = preview?.window ?? model.window;
  const choice = '<label>Model to try<select name="ms-model">' + checked.models.map(({ id }) =>
    `<option value="${esc(id)}"${id === selected ? " selected" : ""}>${esc(id)}</option>`).join("") + '</select></label>';
  const status = note(windowText(window) +
    (preview?.tools && !preview.fix ? ' <span class="ms-ready">Tool calling passed</span>' : ""));
  return { choice, status, fix: (preview ? preview.fix : model.fix) || "" };
}

/** @param {import("./model-server-view-types").ViewState} state */
export function modelServerHtml({ saved, found, statuses, checked, tried, selected, listError, statusError,
  actionError, errorRow, busy, busyRow, reading }) {
  /** @param {FoundServer} server @param {string} action @param {string} id @param {string} [details] */
  function row(server, action, id, details = "") {
    const label = action === "found" ? "Connect" : "Remove";
    return `<div class="set-row" data-key="ms:${esc(id)}"><div class="set-l">` +
      `<b>${esc(server.title)}</b><code>${esc(server.base_url)}</code>${details}` +
      (errorRow === id && actionError ? fixHtml(actionError) : "") +
      (busyRow === id ? `<p role="status">${busy}</p>` : "") + "</div>" +
      button(action, label, { id, primary: action === "found", disabled: !!busy }) + "</div>";
  }
  const existing = saved?.find((server) => server.base_url === checked?.base_url);
  const preview = previewHtml(checked, selected, tried);
  const actions = '<div class="ms-actions">' + button("check", "Check", { disabled: !!busy }) +
    button("try", "Try", { disabled: !!busy || !preview.choice }) +
    button("connect", "Connect", { primary: true, disabled: !!busy || !saved || !checked || !!checked.fix && !existing?.has_key }) +
    '</div>';
  const form = '<div class="set-row ms-form"><div class="ms-fields">' +
    '<label>Server URL<input name="ms-url" type="url" placeholder="http://127.0.0.1:8000/v1"></label>' +
    '<label><span>API key <small>(optional)</small></span>' +
    '<input name="ms-key" type="password" autocomplete="off" placeholder="If required"></label></div>' +
    (checked?.fix ? fixHtml(checked.fix) : "") +
    (existing?.has_key ? note("Enter the API key to check or try this server.") : "") +
    (checked && !checked.fix && !checked.models.length ? note("The server listed no models.") : "") +
    `<div class="ms-controls">${preview.choice}${preview.status}${actions}</div>` +
    (preview.fix ? fixHtml(preview.fix) : "") + (!errorRow && actionError ? fixHtml(actionError) : "") +
    (busy && !busyRow ? `<p role="status">${busy}</p>` : "") + "</div>";
  const discovery = found.map((server) => row(server, "found", server.base_url)).join("") ||
    note(saved ? "No servers found." : reading ? "Looking for model servers…" : "Discovery unavailable.");
  const connected = saved?.map((server) => row(server, "remove", server.name, health(server, statuses, reading))).join("") ||
    note(saved ? "No connected servers." : reading ? "Reading connected servers…" : "Saved servers unavailable.");
  const error = listError || statusError;
  return '<div class="ms-view"><header class="set-ph">' +
    '<button type="button" class="btn ms-back" data-ms-action="back"><span aria-hidden="true">←</span> Runtimes</button>' +
    '<h2>Connect OpenCode</h2><p class="set-intro">Connect model servers running on the machine that hosts this Space.</p></header>' +
    (error ? `<p class="set-err" role="alert">${esc(error)}</p>${button("retry", "Retry", { disabled: reading || !!busy })}` : "") +
    section("ms-found", "Found on this machine", discovery) + section("ms-connected", "Connected", connected) +
    section("ms-add", "Add a model server", form) + '</div>';
}
