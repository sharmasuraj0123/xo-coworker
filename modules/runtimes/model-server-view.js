// @ts-check
import { esc } from "../../core/platform/util.js";
import { ICON } from "../../core/ui/icons/names.js";

/** @import { FoundServer, SavedServer, CheckedServer, TriedModel, ModelStatus } from "../../core/platform/model-server-types" */

const SPIN = '<i class="spin" aria-hidden="true"></i>';

/** @param {string} action @param {string} label @param {{id?: string, cls?: string, disabled?: boolean, busy?: boolean}} [options] */
const button = (action, label, { id = "", cls = "", disabled = false, busy = false } = {}) =>
  `<button type="button" class="btn${cls ? ` ${cls}` : ""}" data-ms-action="${action}" data-ms-id="${esc(id)}"` +
  `${disabled || busy ? ' aria-disabled="true"' : ""}${busy ? ' aria-busy="true"' : ""}>${busy ? SPIN : ""}${label}</button>`;

/** A fix, word for word as the server wrote it. @param {string} value */
const fixHtml = (value) => `<p class="rt-why ms-fix" role="status">${esc(value)}</p>`;

/** @param {string} words */
const busyHtml = (words) => `<p class="rt-sub ms-busy" role="status">${SPIN}${esc(words)}</p>`;

/** @param {number | null} window */
const windowText = (window) => window === null ? "Window unknown" : `${window.toLocaleString()} tokens`;

/** @param {string} text @param {string} tone */
const pill = (text, tone) => `<span class="rt-pill${tone ? ` t-${tone}` : ""}">${text}</span>`;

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
  const chips = rows.map(({ id, window, status }) =>
    `<li class="ms-chip${status?.status === "error" ? " is-warn" : ""}"><span class="ms-model-id">${esc(id)}</span>` +
    `<span class="ms-win">${windowText(window)}</span></li>`).join("");
  const fixes = shared && firstFix !== null ? fixHtml(firstFix)
    : failing.map(({ id, status }) => `<div class="ms-model-fix"><span class="ms-model-id">${esc(id)}</span>` +
      fixHtml(status?.status === "error" ? status.fix : "") + "</div>").join("");
  return { state, body: (chips ? `<ul class="ms-chips" role="list" aria-label="Saved models">${chips}</ul>` : "") + fixes };
}

// keyed, so a section appearing above another (Connected, once the list arrives) never redraws the form beneath it
/** @param {string} id @param {string} title @param {string} inner @param {string} [hint] */
const section = (id, title, inner, hint = "") =>
  `<section class="set-sec ms-section" data-key="${id}" aria-labelledby="${id}"><h3 id="${id}">${title}</h3>` +
  (hint ? `<p class="ms-hint">${hint}</p>` : "") + inner + "</section>";

/** @param {CheckedServer} checked @param {string} selected @param {TriedModel | null} tried @param {string} busy */
function modelsHtml(checked, selected, tried, busy) {
  if (!checked.models.length) return checked.fix ? "" : '<p class="ms-hint">The server listed no models.</p>';
  const rows = checked.models.map((model) => {
    const on = model.id === selected;
    const preview = on && tried?.model === selected ? tried : null;
    const fix = (preview ? preview.fix : model.fix) || "";
    const passed = preview?.tools && !preview.fix;
    const trying = on && busy === "Testing tool calling…";
    const test = on ? `<span class="ms-pick-act">${passed ? `<span class="ms-ok">${ICON.check}Tool calling passed</span>`
      : button("try", trying ? "Testing…" : "Test tool calling", { cls: "ms-quiet", busy: trying, disabled: !!busy })}</span>` : "";
    return `<li class="ms-pick${on ? " is-on" : ""}"><label><input type="radio" name="ms-model" value="${esc(model.id)}"` +
      `${on ? " checked" : ""}><span class="ms-model-id">${esc(model.id)}</span>` +
      `<span class="ms-win">${windowText(preview?.window ?? model.window)}</span></label>${test}` +
      (fix ? fixHtml(fix) : "") + "</li>";
  }).join("");
  return `<div class="ms-picked"><p class="ms-sub">Models on this server</p>` +
    `<ul class="ms-picks" role="list" aria-label="Models on this server">${rows}</ul>` +
    '<p class="ms-hint">Connect tests the models and adds the ones that are ready to the model picker.</p></div>';
}

/** @param {import("./model-server-view-types").ViewState} state */
export function modelServerHtml({ saved, found, statuses, checked, tried, selected, listError, statusError,
  actionError, errorRow, busy, busyRow, reading }) {
  /** @param {FoundServer} server @param {string} action @param {string} id @param {{state?: string, body?: string}} [extra] */
  // the same card as a runtime's row (rows.js): name and address, then pill and buttons on the right
  function row(server, action, id, { state = "", body = "" } = {}) {
    const mine = busyRow === id && !!busy;
    const act = action === "found"
      ? button("found", mine ? "Connecting…" : "Connect", { id, cls: "btn-lg btn-pri", busy: mine, disabled: !!busy })
      : button("remove", mine ? "Removing…" : "Remove", { id, cls: "btn-lg", busy: mine, disabled: !!busy });
    return `<li class="rt-card ms-card" data-key="ms:${esc(id)}"><div class="rt-top">` +
      `<div class="rt-hd"><b>${esc(server.title)}</b><span class="rt-v ms-url">${esc(server.base_url)}</span></div>` +
      `<div class="rt-acts">${state}${act}</div></div>` + body +
      (errorRow === id && actionError ? fixHtml(actionError) : "") +
      (mine && action === "found" ? busyHtml(busy) : "") + "</li>";
  }
  /** @param {string} cards */
  const list = (cards) => `<ul class="rt-list">${cards}</ul>`;
  const existing = saved?.find((server) => server.base_url === checked?.base_url);
  const formBusy = !!busy && !busyRow;
  const ready = !!saved && !!checked && !(checked.fix && !existing?.has_key);
  const primary = checked && checked.models.length
    ? button("connect", formBusy && busy !== "Testing tool calling…" ? "Connecting…" : "Connect",
      { cls: "btn-lg btn-pri", disabled: !!busy || !ready, busy: formBusy && busy !== "Testing tool calling…" })
    : button("check", busy === "Checking…" && formBusy ? "Checking…" : "Check server",
      { cls: checked ? "btn-lg" : "btn-lg btn-pri", disabled: !!busy, busy: busy === "Checking…" && formBusy });
  const recheck = checked && checked.models.length ? button("check", "Check again", { cls: "btn-lg", disabled: !!busy }) : "";
  const footNote = formBusy && busy !== "Testing tool calling…" && busy !== "Checking…" ? busyHtml(busy)
    : !errorRow && actionError ? fixHtml(actionError) : "";
  const form = '<div class="rt-card ms-form" data-key="ms-form"><div class="ms-fields">' +
    '<label class="field"><span>Server address</span><input name="ms-url" type="url" spellcheck="false" ' +
    'placeholder="http://127.0.0.1:8000/v1"></label>' +
    '<label class="field"><span>API key <em>optional</em></span>' +
    '<input name="ms-key" type="password" autocomplete="off" placeholder="Only if the server asks for one"></label></div>' +
    (checked?.fix ? fixHtml(checked.fix) : "") +
    (existing?.has_key ? '<p class="ms-hint">Enter the API key to check or test this server.</p>' : "") +
    (checked ? modelsHtml(checked, selected, tried, busy) : "") +
    `<div class="ms-foot">${footNote}<div class="ms-actions">${recheck}${primary}</div></div></div>`;

  const discovery = found.length ? list(found.map((server) => row(server, "found", server.base_url)).join(""))
    : reading && !saved ? busyHtml("Looking for model servers…")
    : saved ? `<div class="set-empty ms-empty"><b>No ${saved.length ? "other " : ""}model servers running on this machine</b>` +
      `Start LM Studio, Ollama or llama.cpp, then ${button("retry", "look again", { cls: "ms-link", disabled: reading || !!busy })}. ` +
      "Or add a server by its address below.</div>"
    : '<p class="ms-hint">Discovery unavailable.</p>';
  const connected = saved?.length ? section("ms-connected", "Connected",
    list(saved.map((server) => row(server, "remove", server.name, health(server, statuses, reading))).join(""))) : "";
  const error = listError || statusError;
  return '<div class="ms-view"><header class="set-ph ms-ph">' +
    `<button type="button" class="ms-back" data-ms-action="back">${ICON.back}Runtimes</button>` +
    '<h2>Connect OpenCode</h2><p class="set-intro">Use models from servers like LM Studio, Ollama and llama.cpp. ' +
    'XO looks for them on the machine that hosts this Space.</p></header>' +
    (error ? `<div class="ms-alert" role="alert"><p>${esc(error)}</p>` +
      `${button("retry", "Retry", { cls: "btn-lg", disabled: reading || !!busy })}</div>` : "") +
    connected + section("ms-found", "Found on this machine", discovery) +
    section("ms-add", "Add by address", form, "For a server on another port, or one XO didn't find.") + "</div>";
}
