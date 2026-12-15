// @ts-check

// Connect for one app: Composio's page opens, then XO asks Composio every two seconds until it says how it went.

import { composioApi } from "../../core/platform/composio-response.js";
import { ApiError } from "../../core/platform/http.js";
import { failureText, httpsUrl } from "./connector-row.js";

/** @import { AppConnectOptions } from "./connectors-types" */

const POLL_MS = 2000;
const TRIES = 150;
const FAILED = new Set(["FAILED", "EXPIRED", "INACTIVE"]);

/** @param {AppConnectOptions} options */
export function createAppConnect({ scope, announce, state, set, read, focus, toolkit, tileControl }) {
  const { signal } = scope;
  /** @type {Map<string, () => void>} */
  const polls = new Map();

  /** @param {string} id @param {string} err */
  function stop(id, err) {
    polls.get(id)?.();
    polls.delete(id);
    const connecting = { ...state.connecting };
    delete connecting[id];
    set({ connecting, tileErr: { ...state.tileErr, [id]: err } });
  }

  /** Composio's page opens at once, before XO asks for its address: a browser lets only a click open a window. @param {string} id */
  async function connect(id) {
    const t = toolkit(id);
    if (!t || state.connecting[id] || !state.data?.key_configured) return;
    const popup = window.open("", "_blank");
    if (popup) popup.opener = null;
    set({ connecting: { ...state.connecting, [id]: { url: "", request: "", tries: 0 } }, tileErr: { ...state.tileErr, [id]: "" } });
    let started;
    try {
      started = await composioApi.connect(id, t.schemes[0] || "OAUTH2", signal);
    } catch (error) {
      popup?.close();
      if (!signal.aborted) stop(id, failureText(error, `${t.display_name} didn't start a sign-in.`));
      return;
    }
    const url = httpsUrl(started.auth_url);
    if (!url || !state.connecting[id]) {
      popup?.close();
      if (!url) stop(id, `${t.display_name} sent a sign-in link XO won't open.`);
      return;
    }
    if (popup) popup.location.replace(url);
    set({ connecting: { ...state.connecting, [id]: { url: popup ? "" : url, request: started.connection_request_id, tries: 0 } } });
    poll(id);
  }

  /** @param {string} id */
  function poll(id) {
    polls.set(id, scope.timeout(() => { void tick(id); }, POLL_MS));
  }

  /** @param {string} id */
  async function tick(id) {
    const going = state.connecting[id];
    const name = toolkit(id)?.display_name || id;
    if (!going) return;
    if (++going.tries > TRIES) { stop(id, `${name} didn't finish signing in. Connect again.`); return; }
    let reply;
    try {
      reply = await composioApi.connectStatus(id, going.request, signal);
    } catch (error) {
      if (signal.aborted || state.connecting[id] !== going) return;
      if (error instanceof ApiError && error.status === 409) stop(id, failureText(error, ""));
      else poll(id);
      return;
    }
    if (state.connecting[id] !== going) return;
    const status = reply.status.toUpperCase();
    if (status === "ACTIVE") {
      stop(id, "");
      announce(`${name} connected.`);
      await read();
      focus(tileControl(id));
    } else if (FAILED.has(status)) stop(id, `${name} didn't connect. Try again.`);
    else poll(id);
  }

  return { connect, stop };
}
