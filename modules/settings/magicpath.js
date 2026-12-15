// @ts-check

// MagicPath: Set up installs its skill and command line; Sign in ends with the code MagicPath's page shows.

import { magicPathApi } from "../../core/platform/connector-response.js";
import { ApiError } from "../../core/platform/http.js";
import { esc } from "../../core/platform/util.js";
import { xi } from "../../core/ui/icons/icon.js";
import { confirmHtml, connectorRow, failureText, httpsUrl, openLink, pasteForm } from "./connector-row.js";

/** @import { Connector, ConnectorOptions, RowAction } from "./connectors-types" */

/** @import { MagicPathStatus, MagicPathUser } from "../../core/platform/connector-response-types.d.ts" */

const WHO = "magicpath";
const SLOW = new Set(["timeout", "http_504"]);

/** @param {MagicPathUser | null} user */
const who = (user) => user?.email || user?.name || "";

/** @param {ConnectorOptions} options @returns {Connector} */
export function createMagicPath({ scope, announce, draw, focus }) {
  const { signal } = scope;
  const state = {
    /** @type {MagicPathStatus | null} */ st: null,
    down: "", form: false, url: "", busy: "", err: "", confirm: false,
  };
  /** @param {Partial<typeof state>} patch */
  const set = (patch) => { Object.assign(state, patch); draw(); };

  async function read() {
    try {
      const st = await magicPathApi.status(signal);
      set({ st, down: "" });
    } catch (error) {
      if (!signal.aborted) set({ down: failureText(error, "Couldn't check MagicPath.") });
    }
  }

  async function setup() {
    set({ busy: "setup", err: "" });
    try {
      const done = await magicPathApi.setup(signal);
      if (signal.aborted) return;
      set({ busy: "", err: done.ok ? "" : `Setup didn’t finish: ${done.summary}.` });
      if (done.ok) announce("MagicPath is set up.");
    } catch (error) {
      if (signal.aborted) return;
      const slow = error instanceof ApiError && SLOW.has(error.code);
      set({ busy: "", err: slow ? "Setup is taking a while. It keeps going on this machine: check again in a minute."
        : failureText(error, "MagicPath's setup didn't run.") });
    }
    await read();
  }

  async function signIn() {
    set({ busy: "in", err: "" });
    try {
      const url = httpsUrl((await magicPathApi.signIn(signal)).login_url);
      if (!url) { set({ busy: "", err: "MagicPath sent a sign-in link XO won't open." }); return; }
      set({ busy: "", form: true, url });
      focus('[data-conn-link="magicpath"]');
    } catch (error) {
      if (!signal.aborted) set({ busy: "", err: failureText(error, "MagicPath didn't start a sign-in.") });
    }
  }

  /** @param {string} code */
  async function finish(code) {
    if (state.busy || !code) return;
    set({ busy: "finish", err: "" });
    try {
      const done = await magicPathApi.finish(code, signal);
      set({ busy: "", form: false, url: "" });
      announce(`MagicPath signed in${who(done.user) ? ` as ${who(done.user)}` : ""}.`);
      await read();
      focus('[data-conn="magicpath:out"]');
    } catch (error) {
      if (!signal.aborted) set({ busy: "", err: failureText(error, "MagicPath didn't take that code. Sign in again for a new one.") });
    }
  }

  async function signOut() {
    set({ busy: "out", err: "" });
    try {
      await magicPathApi.signOut(signal);
      set({ busy: "", confirm: false });
      announce("Signed out of MagicPath.");
      await read();
      focus('[data-conn="magicpath:in"]');
    } catch (error) {
      if (!signal.aborted) set({ busy: "", err: failureText(error, "Couldn't sign out of MagicPath.") });
    }
  }

  function more() {
    if (state.confirm) {
      return confirmHtml(WHO, "Sign out of MagicPath? Agents stop designing with it until you sign in again.",
        { id: "keep", label: "Stay signed in" }, { id: "out-yes", label: "Sign out", busy: state.busy === "out" });
    }
    if (!state.form) return "";
    return pasteForm(WHO, { form: "code", label: "Code", submit: "Finish", secret: true, busy: state.busy === "finish",
      lead: "Approve XO on MagicPath. It then shows a code: copy it here.", link: openLink(WHO, state.url, "Open MagicPath") });
  }

  /** @param {MagicPathStatus} st @returns {[string, RowAction[]]} */
  function stateOf(st) {
    const setting = state.busy === "setup";
    /** @type {RowAction} */
    const setUp = { id: "setup", label: setting ? "Setting up…" : "Set up", busy: setting, pri: !st.cli_installed };
    const installed = st.skill_installed && st.cli_installed;
    if (st.logged_in) {
      const name = who(st.user);
      const line = `Connected${name ? ` as ${esc(name)}` : ""}. ` +
        (installed ? "Its skill and command line are installed." : "Its skill isn’t installed: Set up adds it.");
      return [line, [...(installed ? [] : [setUp]), { id: "out", label: "Sign out" }]];
    }
    if (!st.cli_installed) return ["Not set up. Set up installs its skill and command line; then you sign in.", [setUp]];
    const signingIn = state.busy === "in";
    return ["Not signed in. Sign in so agents can design with MagicPath.",
      [...(installed ? [] : [setUp]), { id: "in", label: signingIn ? "Signing in…" : "Sign in", pri: true, busy: signingIn }]];
  }

  function html() {
    const base = { who: WHO, icon: xi("wand"), name: "MagicPath", err: state.err, more: more() };
    if (state.down) return connectorRow({ ...base, tone: "bad", line: esc(state.down), actions: [{ id: "check", label: "Check again" }] });
    if (!state.st) return connectorRow({ ...base, line: "Checking…", checking: true, actions: [] });
    const [line, actions] = stateOf(state.st);
    return connectorRow({ ...base, tone: state.st.logged_in ? "ok" : "", line, actions: state.form || state.confirm ? [] : actions });
  }

  return {
    html,
    read,
    act(action) {
      if (action === "check") { set({ st: null, down: "", err: "" }); void read(); }
      else if (action === "setup") void setup();
      else if (action === "in") void signIn();
      else if (action === "close" || action === "keep") {
        set({ form: false, url: "", confirm: false, err: "" });
        focus(state.st?.logged_in ? '[data-conn="magicpath:out"]' : '[data-conn="magicpath:in"]');
      } else if (action === "out") { set({ confirm: true, err: "" }); focus('[data-conn="magicpath:keep"]'); }
      else if (action === "out-yes") void signOut();
    },
    submit(form, value) {
      if (form === "code") void finish(value);
    },
  };
}
