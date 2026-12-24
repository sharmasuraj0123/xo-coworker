// @ts-check

// Apps you use, from its state: the Composio key's row, then one tile per app.

import { esc } from "../../core/platform/util.js";
import { count } from "../../core/platform/words.js";
import { xi } from "../../core/ui/icons/icon.js";
import { appMark } from "./app-marks.js";
import { confirmHtml, connButton, connectorRow, openLink, pasteForm } from "./connector-row.js";

/** @import { AppsState, RowAction } from "./connectors-types" */

/** @import { ComposioToolkit, ComposioToolkits } from "../../core/platform/composio-response-types.d.ts" */

export const WHO = "composio";
/** The server lists no descriptions: these are XO's words for each app. @type {Record<string, string>} */
const ABOUT = {
  gmail: "Email and inbox",
  googlecalendar: "Events and calendars",
  notion: "Notes, pages and databases",
  googlesheets: "Spreadsheets and data",
  googledocs: "Documents and text",
  googleslides: "Presentations and slides",
  googlemeet: "Meetings and recordings",
  figma: "Design files and comments",
  slack: "Channels and team messages",
  telegram: "Bot messages and chats",
};

/** @param {ComposioToolkit} t */
export const connected = (t) => t.status.toUpperCase() === "ACTIVE";
/** @param {string} id */
const about = (id) => ABOUT[id] || "";

/** @param {AppsState} state @param {ComposioToolkits} data */
function keyRow(state, data) {
  const base = { who: WHO, icon: xi("key"), name: "Composio key", err: state.err };
  if (state.keyForm) {
    return connectorRow({ ...base, line: data.key_configured ? "Saved on this machine." : "Not set.", actions: [],
      more: pasteForm(WHO, { form: "key", label: "Composio API key", submit: "Save key", secret: true, busy: state.busy === "key",
        hint: 'Find it in <a href="https://platform.composio.dev" target="_blank" rel="noopener noreferrer">Composio’s settings</a>.' }) });
  }
  if (data.key_source === "env") return connectorRow({ ...base, tone: "ok", line: "Set by the server’s environment.", actions: [] });
  if (!data.key_configured) {
    return connectorRow({ ...base, tone: "warn", line: "Not set. Add your Composio API key to connect the apps below.",
      actions: [{ id: "add", label: "Add key", pri: true }] });
  }
  const more = state.confirm
    ? confirmHtml(WHO, "Remove the Composio key? Agents lose every app below until a key is saved again.",
      { id: "keep", label: "Keep it" }, { id: "remove-yes", label: "Remove", busy: state.busy === "remove" })
    : "";
  return connectorRow({ ...base, tone: "ok", line: "Saved on this machine.", more,
    actions: state.confirm ? [] : [{ id: "add", label: "Replace", icon: "replace" }, { id: "remove", label: "Remove" }] });
}

/** @param {AppsState} state @param {ComposioToolkit} t @param {boolean} keyed */
function tile(state, t, keyed) {
  const name = esc(t.display_name);
  const going = state.connecting[t.id];
  /** @type {RowAction[]} */
  let actions;
  let line;
  if (!keyed) {
    line = esc(about(t.id));
    actions = [{ id: "connect", label: "Connect", off: true }];
  } else if (going) {
    line = `<i class="spin" aria-hidden="true"></i> Waiting for ${name}…`;
    actions = [{ id: "stop", label: "Cancel" }];
  } else if (connected(t) && t.workspace_enabled) {
    line = `<span class="t-ok">On here</span> · ${count(Math.max(t.account_count, 1), "account")}`;
    actions = [{ id: "open", label: "Actions" }];
  } else if (connected(t)) {
    line = `<span class="t-off">Off here</span> · Connected on your Composio account, not used in this Space`;
    actions = [{ id: "on", label: state.turning === t.id ? "Turning on…" : "Turn on here", busy: state.turning === t.id }];
  } else {
    line = esc(about(t.id));
    actions = [{ id: "connect", label: "Connect", pri: true }];
  }
  const link = going && going.url ? openLink(WHO, going.url, `Open ${t.display_name}`) : "";
  const err = state.tileErr[t.id] ? `<p class="set-err" role="alert">${esc(state.tileErr[t.id])}</p>` : "";
  return `<li class="rt-card app-tile" data-key="app:${esc(t.id)}"${keyed ? "" : ' aria-disabled="true"'}>` +
    `<div class="rt-hd">${appMark(t.id, t.display_name)}<b>${name}</b></div><p class="rt-sub" role="status">${line}</p>` +
    `<div class="set-fa">${actions.map((a) => connButton(WHO, { ...a, name: t.id })).join("")}${link}</div>${err}</li>`;
}

/** @param {AppsState} state */
export function appsHtml(state) {
  const head = `<section class="set-sec" aria-labelledby="acct-apps-h"><h3 id="acct-apps-h">Apps you use</h3>` +
    `<p class="set-lead">Gmail, Slack, Notion and the rest, through Composio. Agents use only the actions you allow.</p>`;
  const { data } = state;
  if (!data) {
    const line = state.down ? esc(state.down) : "Checking…";
    const actions = state.down ? [{ id: "check", label: "Check again" }] : [];
    return head + connectorRow({ who: WHO, icon: xi("key"), name: "Composio key", tone: state.down ? "bad" : "", line,
      checking: !state.down, actions }) + `</section>`;
  }
  const note = data.key_configured ? "" : `<p class="set-lead apps-note">These apps can be picked once a Composio key is saved.</p>`;
  const tiles = data.toolkits.map((t) => tile(state, t, data.key_configured)).join("");
  return head + keyRow(state, data) + note + `<ul class="apps" aria-label="Apps">${tiles}</ul></section>`;
}
