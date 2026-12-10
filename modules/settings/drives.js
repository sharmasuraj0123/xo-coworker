// @ts-check

// Google Drive and OneDrive: the accounts XO holds for each, Add account through a sign-in session, and Remove.

import { driveApi } from "../../core/platform/connector-response.js";
import { ApiError } from "../../core/platform/http.js";
import { reportFailure } from "../../core/platform/util.js";
import { failureText, httpsUrl } from "./connector-row.js";
import { driveHtml } from "./drive-view.js";

/** @import { Connector, ConnectorOptions, DriveMeta, DriveState } from "./connectors-types" */

/** @import { DriveKind } from "../../core/platform/connector-response-types.d.ts" */

const POLL_MS = 2000;
// The server gives up on a sign-in after five minutes.
const SESSION_MS = 6 * 60 * 1000;
/** @type {Record<DriveKind, DriveMeta>} */
const DRIVES = {
  gdrive: { name: "Google Drive", provider: "Google", icon: "folder-shared" },
  onedrive: { name: "OneDrive", provider: "Microsoft", icon: "cloud" },
};

/** @param {DriveKind} kind @param {ConnectorOptions} options @returns {Connector} */
export function createDrive(kind, { scope, announce, draw, focus }) {
  const { signal } = scope;
  const { name, provider } = DRIVES[kind];
  const api = driveApi(kind);
  /** @type {DriveState} */
  const state = { remotes: null, down: "", err: "", manage: false, naming: false, session: null, busy: "", confirm: "" };
  let stopPoll = () => {};
  /** @param {Partial<DriveState>} patch */
  const set = (patch) => { Object.assign(state, patch); draw(); };
  const addControl = `[data-conn="${kind}:add"]`;

  async function read() {
    try {
      const { remotes } = await api.remotes(signal);
      set({ remotes, down: "" });
    } catch (error) {
      if (!signal.aborted) set({ down: failureText(error, `Couldn't read the ${name} accounts.`) });
    }
  }

  /** @param {string} account */
  async function add(account) {
    if (state.busy || !account) return;
    set({ busy: "add", err: "" });
    try {
      const started = await api.add(account, signal);
      set({ busy: "", naming: false, session: { id: started.session_id, url: "", sent: false, until: Date.now() + SESSION_MS } });
      poll();
    } catch (error) {
      if (!signal.aborted) set({ busy: "", err: failureText(error, `${name} didn't start a sign-in.`) });
    }
  }

  function poll() {
    stopPoll();
    stopPoll = scope.timeout(() => { void tick(); }, POLL_MS);
  }

  /** @param {string} err */
  function end(err) {
    const s = state.session;
    stopPoll();
    set({ session: null, busy: "", err });
    if (s) void api.cancel(s.id, signal).catch((error) => { if (!signal.aborted) reportFailure(error); });
  }

  async function tick() {
    const s = state.session;
    if (!s) return;
    if (Date.now() > s.until) { end(`The ${provider} sign-in timed out. Add the account again.`); return; }
    let reply;
    try {
      reply = await api.session(s.id, signal);
    } catch (error) {
      if (signal.aborted || state.session !== s) return;
      if (error instanceof ApiError && error.status === 404) set({ session: null, err: "That sign-in expired. Add the account again." });
      else poll();
      return;
    }
    if (state.session !== s) return;
    if (reply.status === "completed") {
      set({ session: null, err: "" });
      announce(reply.remote_name ? `${name} account ${reply.remote_name} added.` : `${name} account added.`);
      await read();
      focus(addControl);
      return;
    }
    // Its error can quote rclone's output, which can hold the pasted code: it isn't shown.
    if (reply.status === "failed" || reply.status === "cancelled") {
      set({ session: null, err: `${name} didn't connect. Try again.` });
      return;
    }
    if (reply.auth_url && !s.url) {
      const url = httpsUrl(reply.auth_url);
      if (!url) { end(`${provider} sent a sign-in link XO won't open.`); return; }
      s.url = url;
      draw();
      focus(`[data-conn-link="${kind}"]`);
    }
    poll();
  }

  /** @param {string} code */
  async function finish(code) {
    const s = state.session;
    if (!s || state.busy || !code) return;
    set({ busy: "finish", err: "" });
    try {
      await api.submit(s.id, code, signal);
      s.sent = true;
      set({ busy: "" });
    } catch (error) {
      if (!signal.aborted) set({ busy: "", err: failureText(error, `${provider} didn't take that address.`) });
    }
  }

  /** @param {string} account */
  async function remove(account) {
    set({ busy: "remove", err: "" });
    try {
      await api.remove(account, signal);
      set({ busy: "", confirm: "" });
      announce(`${account} removed from ${name}.`);
      await read();
      focus(state.remotes?.length ? `[data-conn="${kind}:manage"]` : addControl);
    } catch (error) {
      if (!signal.aborted) set({ busy: "", err: failureText(error, `Couldn't remove ${account}.`) });
    }
  }

  return {
    html: () => driveHtml(kind, DRIVES[kind], state),
    read,
    act(action, control) {
      const account = control.getAttribute("data-name") || "";
      if (action === "check") { set({ remotes: null, down: "", err: "" }); void read(); }
      else if (action === "manage") set({ manage: !state.manage, confirm: "" });
      else if (action === "add") { set({ naming: true, manage: false, err: "" }); focus(`#${kind}-name`); }
      else if (action === "close") { if (state.session) end(""); else set({ naming: false, err: "" }); focus(addControl); }
      else if (action === "remove") { set({ confirm: account, err: "" }); focus(`[data-conn="${kind}:keep"]`); }
      else if (action === "keep") set({ confirm: "" });
      else if (action === "remove-yes") void remove(account);
    },
    submit(form, value) {
      if (form === "name") void add(value);
      else if (form === "finish") void finish(value);
    },
  };
}
