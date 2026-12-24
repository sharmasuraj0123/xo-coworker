// @ts-check
import { esc } from "../../core/platform/util.js";
import { ICON } from "../../core/ui/icons/names.js";
import { rovingTab } from "../../core/ui/a11y/keynav.js";

/** @import { FoundServer, SavedServer, CheckedServer, TriedModel, ModelStatus } from "../../core/platform/model-server-types" */

// Built from Settings' own parts: a runtime's card (rows.js) for each server, Routing's choices and form for adding one.
const SPIN = '<i class="spin" aria-hidden="true"></i>';
export const TESTING = "Testing tool calling…";

/** @type {Record<string, string>} */
const ICON_OF = { found: ICON.plug, connect: ICON.plug, "ask-remove": ICON.del, retry: ICON.retry, check: ICON.sync, try: ICON.play };

/** @param {string} action @param {string} label @param {{id?: string, cls?: string, disabled?: boolean, busy?: boolean}} [options] */
const button = (action, label, { id = "", cls = "", disabled = false, busy = false } = {}) =>
  `<button type="button" class="btn${cls ? ` ${cls}` : ""}" data-ms-action="${action}" data-ms-id="${esc(id)}"` +
  `${disabled || busy ? ' aria-disabled="true"' : ""}${busy ? ' aria-busy="true"' : ""}>` +
  `${busy ? SPIN : ICON_OF[action] || ""}${label}</button>`;

/** A fix, word for word as the server wrote it. @param {string} value */
const fixHtml = (value) => `<p class="rt-why ms-fix" role="status">${esc(value)}</p>`;

/** @param {string} words */
const workingHtml = (words) => `<p class="set-note" role="status">${SPIN}${esc(words)}</p>`;

/** @param {number | null} window */
const windowText = (window) => window === null ? "Window unknown" : `${window.toLocaleString()} tokens`;

/** A server kind's mark, drawn beside its name like a runtime's; kinds without one show the name alone. @type {Record<string, string>} */
const MARK = { ollama: '<i class="agm agm-ollama" aria-hidden="true"></i>' };
/** @param {string} text @param {string} tone */
const pill = (text, tone) => `<span class="rt-pill t-${tone || "none"}">${text}</span>`;

/** @param {SavedServer} server @param {Map<string, ModelStatus>} statuses @param {boolean} reading */
function health(server, statuses, reading) {
  const rows = server.models.map((model) => ({ ...model, status: statuses.get(`${server.provider_id}/${model.id}`) }));
  const first = rows[0]?.status;
  const failing = rows.filter(({ status }) => status?.status === "error");
  const firstFix = first?.status === "error" ? first.fix : null;
  const shared = firstFix !== null && failing.length === rows.length
    && rows.every(({ status }) => status?.status === "error" && status.fix === firstFix);
  const state = failing.length ? pill("Needs attention", "warn")
    : rows.length && rows.every(({ status }) => status?.status === "ok") ? pill("Ready", "ok")
    : pill(reading ? "Checking…" : "Status unavailable", "");
  const models = rows.map(({ id, window }) => `<li>${esc(id)} <span class="ms-win">· ${windowText(window)}</span></li>`).join("");
  const fixes = shared && firstFix !== null ? fixHtml(firstFix)
    : failing.map(({ id, status }) => `<div class="ms-model-fix"><span class="rt-v">${esc(id)}</span>` +
      fixHtml(status?.status === "error" ? status.fix : "") + "</div>").join("");
  return { state, body: (models ? `<ul class="rt-sub ms-models" role="list" aria-label="Saved models">${models}</ul>` : "") + fixes };
}

/** @param {string} id @param {string} title @param {string} inner @param {string} [lead] */
const section = (id, title, inner, lead = "") =>
  // keyed, so a section appearing above another (Connected, once the list arrives) never redraws the form beneath it
  `<section class="set-sec" data-key="${id}" aria-labelledby="${id}"><h3 id="${id}">${title}</h3>` +
  (lead ? `<p class="set-lead">${lead}</p>` : "") + inner + "</section>";

/** @param {CheckedServer} checked @param {string} selected @param {TriedModel | null} tried @param {boolean} busy */
function modelsHtml(checked, selected, tried, busy) {
  if (!checked.models.length) return checked.fix ? "" : '<p class="set-note">The server listed no models.</p>';
  const choices = checked.models.map((model, i) => {
    const on = model.id === selected;
    const preview = on && tried?.model === selected ? tried : null;
    const fix = (preview ? preview.fix : model.fix) || "";
    const passed = preview?.tools && !preview.fix ? ' · <span class="ms-ok">Tool calling passed</span>' : "";
    return `<button type="button" class="set-choice${on ? " is-on" : ""}" role="radio" aria-checked="${on}" ` +
      `data-ms-action="model" data-ms-id="${esc(model.id)}"${rovingTab(on, !selected && i === 0)}` +
      `${busy ? ' aria-disabled="true"' : ""}><span class="sc-dot" aria-hidden="true"></span>` +
      `<span class="sc-b"><b>${esc(model.id)}</b><span>${windowText(preview?.window ?? model.window)}${passed}</span>` +
      (fix ? `<span class="ms-fix">${esc(fix)}</span>` : "") + "</span></button>";
  }).join("");
  return '<div class="ms-choose"><span class="ms-label" id="ms-models-h">Models on this server</span>' +
    `<div class="set-choices" role="radiogroup" aria-labelledby="ms-models-h">${choices}</div>` +
    '<p class="set-note">Connect tests the models and adds the ones that are ready to the model picker.</p></div>';
}

/** @param {import("./model-server-view-types").ViewState} state */
export function modelServerHtml({ runtimeName, saved, found, statuses, checked, tried, selected, listError, statusError,
  actionError, errorRow, busy, busyRow, reading, confirming }) {
  /** @param {FoundServer} server @param {string} action @param {string} id @param {{state?: string, body?: string}} [extra] */
  function card(server, action, id, { state = "", body = "" } = {}) {
    const mine = busyRow === id && !!busy;
    const asking = action === "remove" && confirming === id;
    const act = action === "found"
      ? button("found", mine ? "Connecting…" : "Connect", { id, cls: "btn-lg btn-pri", busy: mine, disabled: !!busy })
      : asking ? "" : button("ask-remove", "Remove", { id, cls: "btn-lg", disabled: !!busy });
    const confirm = asking ? `<div class="set-confirm" role="alertdialog" aria-labelledby="msc-${esc(id)}">` +
      `<p id="msc-${esc(id)}"><b>Remove ${esc(server.title)}?</b> ` +
      `${esc(runtimeName)} stops offering its models, and its saved key is removed from this machine.</p>` +
      `<div class="set-fa">${button("keep", "Keep it", { id, disabled: !!busy })}` +
      `${button("remove", mine ? "Removing…" : "Remove", { id, cls: "btn-danger", busy: mine, disabled: !!busy })}</div></div>` : "";
    return `<li class="rt-card" data-key="ms:${esc(id)}"><div class="rt-top">` +
      `<div class="rt-hd">${MARK[server.kind] || ""}<b>${esc(server.title)}</b>` +
      `<span class="rt-v ms-url">${esc(server.base_url)}</span></div>` +
      `<div class="rt-acts">${state}${act}</div></div>` + body +
      (mine && action === "found" ? `<p class="rt-sub" role="status">${SPIN}${esc(busy)}</p>` : "") +
      (errorRow === id && actionError ? `<p class="set-err ms-fix" role="alert">${esc(actionError)}</p>` : "") + confirm + "</li>";
  }
  /** @param {string} cards */
  const list = (cards) => `<ul class="rt-list">${cards}</ul>`;

  const existing = saved?.find((server) => server.base_url === checked?.base_url);
  const formBusy = !!busy && !busyRow;
  const testing = formBusy && busy === TESTING;
  const connecting = formBusy && !testing && busy !== "Checking…";
  const hasModels = !!checked && checked.models.length > 0;
  const ready = !!saved && !!checked && !(checked.fix && !existing?.has_key);
  const actions = hasModels
    ? button("try", testing ? "Testing…" : "Test tool calling", { busy: testing, disabled: !!busy || !selected }) +
      button("connect", connecting ? "Connecting…" : "Connect", { cls: "btn-pri", busy: connecting, disabled: !!busy || !ready })
    : button("check", formBusy ? "Checking…" : "Check server", { cls: "btn-pri", busy: formBusy, disabled: !!busy });
  const form = '<div class="set-form ms-form" data-key="ms-form"><div class="ms-fields">' +
    '<label class="field"><span>Server address</span><input name="ms-url" type="url" spellcheck="false" ' +
    'placeholder="http://127.0.0.1:8000/v1"></label>' +
    '<label class="field"><span>API key <em>optional</em></span><input name="ms-key" type="password" ' +
    'autocomplete="off" spellcheck="false" placeholder="Only if the server asks for one"></label></div>' +
    (checked?.fix ? `<p class="set-err ms-fix" role="alert">${esc(checked.fix)}</p>` : "") +
    (existing?.has_key ? '<p class="set-note">Enter the API key to check or test this server.</p>' : "") +
    (checked ? modelsHtml(checked, selected, tried, !!busy) : "") +
    (connecting ? workingHtml(busy) : "") +
    (!errorRow && actionError ? `<p class="set-err ms-fix" role="alert">${esc(actionError)}</p>` : "") +
    `<div class="set-fa">${actions}</div></div>`;

  const discovery = found.length ? list(found.map((server) => card(server, "found", server.base_url)).join(""))
    : reading && !saved ? workingHtml("Looking for model servers…")
    : saved ? `<div class="set-empty"><b>No ${saved.length ? "other " : ""}model servers running on this machine.</b>` +
      "Start LM Studio, Ollama or llama.cpp and look again, or add a server by its address below." +
      `<div class="set-fa ms-again">${button("retry", reading ? "Looking…" : "Look again",
        { busy: reading, disabled: !!busy })}</div></div>`
    : "";
  const connected = saved?.length ? section("ms-connected", "Connected",
    list(saved.map((server) => card(server, "remove", server.name, health(server, statuses, reading))).join(""))) : "";
  const error = listError || statusError;
  return '<div class="ms-view"><header class="set-ph">' +
    `<button type="button" class="ms-back" data-ms-action="back">${ICON.back}Runtimes</button>` +
    `<h2>Local models</h2><p class="set-intro">Use models from servers like LM Studio, Ollama and llama.cpp in ${esc(runtimeName)}. ` +
    'XO looks for them on the machine that hosts this Space.</p></header>' +
    (error ? `<div class="set-err ms-err" role="alert"><span>${esc(error)}</span>` +
      `${button("retry", "Try again", { disabled: reading || !!busy })}</div>` : "") +
    connected + section("ms-found", "Found on this machine", discovery) +
    section("ms-add", "Add by address", form, "For a server on another port, or one XO didn't find.") + "</div>";
}
