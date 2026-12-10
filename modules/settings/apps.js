// @ts-check

// Apps you use: the Composio key, each app's tile, Turn on here, and the dialog of a connected app.

import { composioApi } from "../../core/platform/composio-response.js";
import { createAppDialog } from "./app-dialog.js";
import { createAppConnect } from "./apps-connect.js";
import { WHO, appsHtml, connected } from "./apps-view.js";
import { failureText } from "./connector-row.js";

/** @import { AppsState, Connector, ConnectorOptions } from "./connectors-types" */

/** @param {ConnectorOptions} options @returns {Connector} */
export function createApps({ scope, announce, draw, focus }) {
  const { signal } = scope;
  /** @type {AppsState} */
  const state = { data: null, down: "", keyForm: false, confirm: false, busy: "", err: "", connecting: {}, turning: "", tileErr: {} };
  /** @param {Partial<AppsState>} patch */
  const set = (patch) => { Object.assign(state, patch); draw(); };
  /** @param {string} id */
  const toolkit = (id) => state.data?.toolkits.find((t) => t.id === id);
  /** @param {string} id @param {string} text */
  const tileErr = (id, text) => set({ tileErr: { ...state.tileErr, [id]: text } });
  /** @param {string} id */
  const tileControl = (id) => `[data-key="app:${id}"] [data-conn]`;
  const { connect, stop } = createAppConnect({ scope, announce, state, set, read: () => read(), focus, toolkit, tileControl });
  const dialog = createAppDialog({
    scope, announce,
    changed: () => { void read(); },
    closed: (id) => focus(tileControl(id)),
  });

  async function read() {
    try {
      set({ data: await composioApi.toolkits(signal), down: "" });
    } catch (error) {
      if (!signal.aborted) set({ down: failureText(error, "Couldn't read the apps from Composio.") });
    }
  }

  /** @param {string} key */
  async function saveKey(key) {
    if (state.busy || !key) return;
    set({ busy: "key", err: "" });
    try {
      await composioApi.saveKey(key, signal);
      set({ busy: "", keyForm: false });
      announce("Composio key saved.");
      await read();
      focus(`[data-conn="${WHO}:add"]`);
    } catch (error) {
      if (!signal.aborted) set({ busy: "", err: failureText(error, "Composio didn't take that key.") });
    }
  }

  async function removeKey() {
    set({ busy: "remove", err: "" });
    try {
      await composioApi.removeKey(signal);
      set({ busy: "", confirm: false });
      announce("Composio key removed.");
      await read();
      focus(`[data-conn="${WHO}:add"]`);
    } catch (error) {
      if (!signal.aborted) set({ busy: "", err: failureText(error, "Couldn't remove the Composio key.") });
    }
  }

  /** @param {string} id */
  async function turnOn(id) {
    const t = toolkit(id);
    if (!t || state.turning) return;
    set({ turning: id, tileErr: { ...state.tileErr, [id]: "" } });
    try {
      await composioApi.useHere(id, true, signal);
      set({ turning: "" });
      announce(`${t.display_name} is on here.`);
      await read();
      focus(tileControl(id));
    } catch (error) {
      if (!signal.aborted) { set({ turning: "" }); tileErr(id, failureText(error, `Couldn't turn ${t.display_name} on here.`)); }
    }
  }

  return {
    html: () => appsHtml(state),
    read,
    act(action, control) {
      const id = control.getAttribute("data-name") || "";
      const t = toolkit(id);
      if (action === "check") { set({ down: "" }); void read(); }
      else if (action === "add") { set({ keyForm: true, confirm: false, err: "" }); focus(`#${WHO}-key`); }
      else if (action === "close") { set({ keyForm: false, err: "" }); focus(`[data-conn="${WHO}:add"]`); }
      else if (action === "remove") { set({ confirm: true, err: "" }); focus(`[data-conn="${WHO}:keep"]`); }
      else if (action === "keep") { set({ confirm: false }); focus(`[data-conn="${WHO}:remove"]`); }
      else if (action === "remove-yes") void removeKey();
      else if (action === "connect") void connect(id);
      else if (action === "stop") { stop(id, ""); focus(tileControl(id)); }
      else if (action === "on") void turnOn(id);
      else if (action === "open" && t && connected(t)) dialog.open(t);
    },
    submit(form, value) {
      if (form === "key") void saveKey(value);
    },
  };
}
