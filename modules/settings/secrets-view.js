// @ts-check

// Settings › Secrets drawn from its state. A value is only ever typed into a password field; nothing here draws one back.

import { esc } from "../../core/platform/util.js";
import { xi } from "../../core/ui/icons/icon.js";

/** @import { Secret } from "../../core/platform/secrets-response.js" */

/** For a saved name, or "" for a new secret whose name is typed. @typedef {{ key: string, busy: boolean, err: string }} SecretForm */

/** asking: whose Remove is being confirmed. @typedef {{ asking: string, removing: string, rowErr: Record<string, string> }} RowState */

/** @typedef {RowState & { items: Secret[], query: string, form: SecretForm | null }} SecretsState */

/** Who reads a well-known name, from the runtimes' manifests and the Space's own code. @type {Record<string, string>} */
const READS = {
  ANTHROPIC_API_KEY: "Claude Code, Hermes and OpenClaw read it",
  ANTHROPIC_AUTH_TOKEN: "Claude Code reads it",
  CLAUDE_CODE_OAUTH_TOKEN: "Claude Code reads it",
  OPENAI_API_KEY: "Codex, Hermes and OpenClaw read it",
  CODEX_API_KEY: "Codex reads it",
  OPENROUTER_API_KEY: "Hermes and OpenClaw read it",
  GEMINI_API_KEY: "Antigravity reads it",
  XO_API_KEY: "This Space signs in to your XO account with it",
  GITHUB_PAT: "Projects sync with GitHub through it when Connectors has no GitHub sign-in",
  COMPOSIO_API_KEY: "Connectors › Apps you use reads it",
};

/** @typedef {{ name?: string, pri?: boolean, danger?: boolean, busy?: boolean, off?: boolean }} ButtonLook */

/** @type {Record<string, string>} */
const ICON_OF = { add: "plus", replace: "edit", remove: "delete" };

/** @param {string} act @param {string} label @param {ButtonLook} [look] */
function button(act, label, { name, pri, danger, busy, off } = {}) {
  const state = busy ? ' aria-busy="true" aria-disabled="true"' : off ? ' disabled aria-disabled="true"' : "";
  const tone = danger ? " btn-danger" : pri ? " btn-pri" : "";
  return `<button type="button" class="btn${tone}" data-sec="${act}"${name ? ` data-name="${esc(name)}"` : ""}${state}>`
    + `${ICON_OF[act] ? xi(ICON_OF[act]) : ""}${label}</button>`;
}

const WORDS = ["No", "One", "Two", "Three", "Four", "Five", "Six", "Seven", "Eight", "Nine"];
/** @param {number} n */
const count = (n) => `${WORDS[n] ?? n} secret${n === 1 ? "" : "s"} saved.`;

/** The form for one value: a new secret's name and value, or a new value for a saved name. @param {SecretForm} f */
function formHtml(f) {
  const name = f.key ? "" : `<label class="field" for="sec-name"><span>Name</span><input id="sec-name" name="name"`
    + ` autocomplete="off" spellcheck="false" autocapitalize="characters" required></label>`;
  const value = `<label class="field" for="sec-value"><span>${f.key ? `New value for ${esc(f.key)}` : "Value"}</span>`
    + `<input id="sec-value" name="value" type="password" autocomplete="new-password" spellcheck="false" required`
    + ` placeholder="Paste the value; it is hidden once saved"></label>`;
  const busy = f.busy ? ' aria-busy="true" aria-disabled="true"' : "";
  return `<form class="set-form" data-sec-form="${esc(f.key)}"><div class="sec-pair">${name}${value}</div>`
    + (f.key ? "" : `<p class="set-note">Capitals, digits and underscores. Agents read it as an environment variable.</p>`)
    + (f.err ? `<p class="set-err" role="alert">${esc(f.err)}</p>` : "")
    + `<div class="set-fa">${button("close", "Cancel")}`
    + `<button type="submit" class="btn btn-pri"${busy}>${f.key ? "Save" : "Save secret"}</button></div></form>`;
}

/** @param {Secret} item @param {SecretsState} s */
function secretRow(item, s) {
  const { key } = item, reads = READS[key];
  const line = item.is_set ? [`Saved ${esc(item.preview ?? "")}`.trim(), reads].filter(Boolean).join(" · ")
    : ["Not set", reads].filter(Boolean).join(" · ");
  const editing = s.form?.key === key, asking = s.asking === key, removing = s.removing === key;
  const actions = editing || asking ? "" : item.is_set
    ? button("replace", "Replace", { name: key }) + button("remove", "Remove", { name: key, busy: removing })
    : button("replace", "Add value", { name: key, pri: true });
  const ask = asking ? `<p class="acct-q">Remove ${esc(key)}? Agents that read it stop getting it.</p><div class="set-fa">`
    + `${button("keep", "Keep it")}${button("yes", "Remove", { name: key, danger: true, busy: removing })}</div>` : "";
  const err = s.rowErr[key] ? `<p class="set-err" role="alert">${esc(s.rowErr[key])}</p>` : "";
  return `<div class="set-row acct" data-key="sec:${esc(key)}"><div class="acct-top"><div class="set-l"><b>${esc(key)}</b>`
    + `<span class="acct-s t-${item.is_set ? "none" : "warn"}">${line}</span></div>`
    + (actions ? `<div class="set-fa">${actions}</div>` : "")
    + `</div>${editing && s.form ? formHtml(s.form) : ""}${ask}${err}</div>`;
}

/** @param {string} id @param {string} title @param {string} body */
const section = (id, title, body) => `<section class="set-sec" aria-labelledby="${id}"><h3 id="${id}">${title}</h3>${body}</section>`;

/** The whole page once the list is read. @param {SecretsState} s */
export function secretsHtml(s) {
  const q = s.query.trim().toUpperCase();
  const shown = s.items.filter((item) => item.key.includes(q));
  const saved = shown.filter((item) => item.is_set), expected = shown.filter((item) => !item.is_set);
  const set = s.items.filter((item) => item.is_set).length;
  const find = s.items.length ? `<label class="field" for="sec-q"><span class="sr-only">Find a secret</span>`
    + `<input id="sec-q" type="search" placeholder="Find a secret" autocomplete="off" spellcheck="false"`
    + ` value="${esc(s.query)}"></label>` : "";
  const adding = s.form?.key === "";
  const bar = `<div class="sec-bar"><p class="set-lead">${count(set)}</p>${find}`
    + `<div class="set-fa">${button("add", "Add secret", { pri: true, off: adding })}</div></div>`;
  const none = q && !shown.length ? `<p class="set-note" role="status">No secret’s name has “${esc(s.query.trim())}” in it.</p>` : "";
  return bar + (adding && s.form ? section("sec-new-h", "Add a secret", formHtml(s.form)) : "") + none
    + (saved.length ? section("sec-saved-h", "Saved", saved.map((item) => secretRow(item, s)).join("")) : "")
    + (expected.length ? section("sec-expected-h", "Expected, not set", expected.map((item) => secretRow(item, s)).join("")) : "");
}
