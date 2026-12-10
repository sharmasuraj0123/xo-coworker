// @ts-check

// Vercel: a pasted token, or Sign in finished by pasting the address Vercel's page ends on (its callback is xo-space's own).

import { vercelApi } from "../../core/platform/connector-response.js";
import { esc } from "../../core/platform/util.js";
import { xi } from "../../core/ui/icons/icon.js";
import { confirmHtml, connectorRow, failureText, httpsUrl, openLink, pasteForm } from "./connector-row.js";

/** @import { Connector, ConnectorOptions, VercelState } from "./connectors-types" */

/** @import { VercelStatus } from "../../core/platform/connector-response-types.d.ts" */

const WHO = "vercel";
const WATCH_MS = 3000;
// How long xo-space keeps a started sign-in.
const SIGN_IN_MS = 30 * 60 * 1000;
const TOKENS = "https://vercel.com/account/settings/tokens";

/** @param {VercelStatus} st */
const who = (st) => st.name || st.username || st.email || "";

/** @param {ConnectorOptions} options @returns {Connector} */
export function createVercel({ scope, announce, draw, focus }) {
  const { signal } = scope;
  /** @type {VercelState} */
  const state = { st: null, form: "", url: "", until: 0, busy: "", err: "", confirm: false };
  let stopWatch = () => {};
  /** @param {Partial<VercelState>} patch */
  const set = (patch) => { Object.assign(state, patch); draw(); };

  async function read() {
    try {
      const st = await vercelApi.status(signal);
      set({ st });
    } catch (error) {
      if (signal.aborted) return;
      set({ st: { status: "failed", error: failureText(error, "Couldn't reach Vercel.") } });
    }
  }

  /** @param {VercelStatus} st */
  function connected(st) {
    stopWatch();
    set({ st, form: "", url: "", busy: "", err: "" });
    announce(`Vercel connected${who(st) ? ` as ${who(st)}` : ""}.`);
    focus('[data-conn="vercel:out"]');
  }

  /** While the user signs in on Vercel, its callback may reach xo-space directly: the status then says so. */
  function watch() {
    stopWatch();
    if (Date.now() > state.until) return;
    stopWatch = scope.timeout(async () => {
      if (state.form !== "browser") return;
      try {
        const st = await vercelApi.status(signal);
        if (state.form === "browser" && st.status === "connected") { connected(st); return; }
      } catch {
        if (signal.aborted) return;
      }
      if (state.form === "browser") watch();
    }, WATCH_MS);
  }

  async function signIn() {
    set({ busy: "in", err: "" });
    try {
      const url = httpsUrl((await vercelApi.signIn(signal)).auth_url);
      if (!url) { set({ busy: "", err: "Vercel sent a sign-in link XO won't open." }); return; }
      set({ busy: "", form: "browser", url, until: Date.now() + SIGN_IN_MS });
      focus('[data-conn-link="vercel"]');
      watch();
    } catch (error) {
      if (!signal.aborted) set({ busy: "", err: failureText(error, "Vercel didn't start a sign-in.") });
    }
  }

  /** @param {"token" | "finish"} step @param {string} value */
  async function send(step, value) {
    if (state.busy || !value) return;
    set({ busy: step, err: "" });
    try {
      connected(step === "token" ? await vercelApi.saveToken(value, signal) : await vercelApi.finish(value, signal));
    } catch (error) {
      const fallback = step === "token" ? "Vercel didn't take that token." : "Vercel didn't finish the sign-in.";
      if (!signal.aborted) set({ busy: "", err: failureText(error, fallback) });
    }
  }

  async function signOut() {
    set({ busy: "out", err: "" });
    try {
      const st = await vercelApi.signOut(signal);
      set({ st, busy: "", confirm: false });
      announce("Signed out of Vercel.");
      focus('[data-conn="vercel:in"]');
    } catch (error) {
      if (!signal.aborted) set({ busy: "", err: failureText(error, "Couldn't sign out of Vercel.") });
    }
  }

  function close() {
    stopWatch();
    set({ form: "", url: "", err: "", confirm: false });
    focus(state.st?.status === "connected" ? '[data-conn="vercel:out"]' : '[data-conn="vercel:in"]');
  }

  function more() {
    if (state.confirm) {
      return confirmHtml(WHO, "Sign out of Vercel? Agents stop deploying previews until you connect it again.",
        { id: "keep", label: "Stay signed in" }, { id: "out-yes", label: "Sign out", busy: state.busy === "out" });
    }
    if (state.form === "token") {
      return pasteForm(WHO, { form: "token", label: "Vercel token", submit: "Save token", secret: true, busy: state.busy === "token",
        hint: `Make one in <a href="${TOKENS}" target="_blank" rel="noopener noreferrer">Vercel's account settings</a>.` });
    }
    if (state.form === "browser") {
      return pasteForm(WHO, { form: "finish", label: "Address it ended on", submit: "Finish", busy: state.busy === "finish",
        lead: "Approve XO on Vercel. If the page it ends on doesn’t load, copy that page’s address here.",
        link: openLink(WHO, state.url, "Open Vercel") });
    }
    return "";
  }

  function html() {
    const { st } = state;
    const base = { who: WHO, icon: xi("project-deploy"), name: "Vercel", err: state.err, more: more() };
    if (!st) return connectorRow({ ...base, line: "Checking…", checking: true, actions: [] });
    if (st.status === "failed") {
      const line = esc(st.error || "Couldn't reach Vercel.");
      return connectorRow({ ...base, tone: "bad", line, actions: [{ id: "check", label: "Check again" }] });
    }
    if (st.status === "connected") {
      const name = who(st);
      return connectorRow({ ...base, tone: "ok", line: `Connected${name ? ` as ${esc(name)}` : ""}. Agents deploy previews with it.`,
        actions: state.confirm ? [] : [{ id: "out", label: "Sign out" }] });
    }
    const signingIn = state.busy === "in";
    return connectorRow({ ...base, line: "Not connected. Sign in, or paste a token, to let agents deploy previews.",
      actions: state.form ? [] : [{ id: "token", label: "Paste a token" },
        { id: "in", label: signingIn ? "Signing in…" : "Sign in", pri: true, busy: signingIn }] });
  }

  return {
    html,
    read,
    act(action) {
      if (action === "check") { set({ st: null, err: "" }); void read(); }
      else if (action === "token") { set({ form: "token", err: "" }); focus("#vercel-token"); }
      else if (action === "in") void signIn();
      else if (action === "close") close();
      else if (action === "out") { set({ confirm: true, err: "" }); focus('[data-conn="vercel:keep"]'); }
      else if (action === "keep") close();
      else if (action === "out-yes") void signOut();
    },
    submit(form, value) {
      if (form === "token" || form === "finish") void send(form, value);
    },
  };
}
