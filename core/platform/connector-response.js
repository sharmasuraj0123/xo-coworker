// @ts-check

import { isResponseObject } from "./http.js";
import { optionalFlag, optionalText } from "./response-fields.js";
import { requestChecked } from "./response.js";

/** @import * as Connector from "./connector-response-types.d.ts" */

const VERCEL = "/connectors/vercel";
const MAGICPATH = "/connectors/magicpath";
// The server's set-up runs two installs of up to five minutes each, and serve.py waits eleven minutes for it.
const SETUP_MS = 665000;
const LOGIN_MS = 75000;

const VERCEL_STATES = new Set(["connected", "needs_auth", "failed"]);
const SESSION_STATES = new Set(["pending", "awaiting_oauth", "completed", "failed", "cancelled"]);

/** @param {unknown} v @returns {v is Connector.VercelStatus} */
const isVercelStatus = (v) => isResponseObject(v) && typeof v.status === "string" && VERCEL_STATES.has(v.status)
  && optionalFlag(v.valid) && [v.auth_method, v.username, v.name, v.email, v.avatar_url, v.error].every(optionalText);

/** @param {unknown} v @returns {v is Connector.VercelStatus} */
const isVercelConnected = (v) => isVercelStatus(v) && v.status === "connected";

/** @param {unknown} v @returns {v is Connector.VercelSignIn} */
const isVercelSignIn = (v) => isResponseObject(v) && typeof v.auth_url === "string" && typeof v.state === "string"
  && typeof v.redirect_uri === "string" && typeof v.reachable_callback === "boolean"
  && optionalText(v.instructions) && optionalText(v.exchange_url);

/** @param {unknown} v @returns {v is Connector.MagicPathUser} */
const isMagicPathUser = (v) => isResponseObject(v)
  && typeof v.id === "string" && typeof v.name === "string" && typeof v.email === "string";

/** @param {unknown} v @returns {v is Connector.MagicPathStatus} */
const isMagicPathStatus = (v) => isResponseObject(v) && typeof v.skill_installed === "boolean"
  && typeof v.cli_installed === "boolean" && typeof v.logged_in === "boolean"
  && (v.cli_version === null || typeof v.cli_version === "string") && (v.user === null || isMagicPathUser(v.user));

/** @param {unknown} v @returns {v is Connector.MagicPathSetup} */
const isMagicPathSetup = (v) => isResponseObject(v) && typeof v.ok === "boolean" && typeof v.summary === "string";

/** @param {unknown} v @returns {v is Connector.MagicPathLogin} */
const isMagicPathLogin = (v) => isResponseObject(v) && typeof v.login_url === "string" && optionalText(v.instructions);

/** @param {unknown} v @returns {v is Connector.MagicPathLoggedIn} */
const isMagicPathLoggedIn = (v) => isResponseObject(v) && v.ok === true && (v.user === null || isMagicPathUser(v.user));

/** @param {unknown} v @returns {v is Connector.MagicPathLoggedOut} */
const isMagicPathLoggedOut = (v) => isResponseObject(v) && v.ok === true && v.logged_in === false;

/** @param {unknown} v @returns {v is Connector.DriveRemote} */
const isDriveRemote = (v) => isResponseObject(v) && typeof v.name === "string" && typeof v.type === "string"
  && typeof v.complete === "boolean";

/** @param {unknown} v @returns {v is Connector.DriveRemotes} */
const isDriveRemotes = (v) => isResponseObject(v) && Array.isArray(v.remotes) && v.remotes.every(isDriveRemote);

/** @param {unknown} v @returns {v is Connector.DriveSessionStarted} */
const isDriveStarted = (v) => isResponseObject(v) && typeof v.session_id === "string" && v.status === "pending";

/** @param {unknown} v @returns {v is Connector.DriveSession} */
const isDriveSession = (v) => isResponseObject(v) && typeof v.status === "string" && SESSION_STATES.has(v.status)
  && optionalText(v.auth_url) && optionalFlag(v.needs_manual_code) && optionalText(v.remote_name) && optionalText(v.error);

/** @param {unknown} v @returns {v is Connector.Done} */
const isDone = (v) => isResponseObject(v) && v.ok === true;

/** A removal answers 204, with no body. @param {unknown} v @returns {v is null} */
const isEmpty = (v) => v === null;

export const vercelApi = {
  /** @param {AbortSignal} [signal] */
  status: (signal) => requestChecked(VERCEL + "/status", isVercelStatus, { signal }),
  /** @param {string} token @param {AbortSignal} [signal] */
  saveToken: (token, signal) => requestChecked(VERCEL + "/token", isVercelConnected, { method: "POST", body: { token }, signal }),
  /** @param {AbortSignal} [signal] */
  signIn: (signal) => requestChecked(VERCEL + "/oauth/start", isVercelSignIn, { signal }),
  /** @param {string} address the page Vercel sent the browser back to @param {AbortSignal} [signal] */
  finish: (address, signal) =>
    requestChecked(VERCEL + "/oauth/exchange", isVercelConnected, { method: "POST", body: { callback_url: address }, signal }),
  /** @param {AbortSignal} [signal] */
  signOut: (signal) => requestChecked(VERCEL + "/disconnect", isVercelStatus, { method: "POST", signal }),
};

export const magicPathApi = {
  /** @param {AbortSignal} [signal] */
  status: (signal) => requestChecked(MAGICPATH + "/status", isMagicPathStatus, { signal }),
  /** @param {AbortSignal} [signal] */
  setup: (signal) => requestChecked(MAGICPATH + "/setup", isMagicPathSetup, { method: "POST", signal, timeout: SETUP_MS }),
  /** @param {AbortSignal} [signal] */
  signIn: (signal) => requestChecked(MAGICPATH + "/login", isMagicPathLogin, { method: "POST", body: {}, signal }),
  /** @param {string} code @param {AbortSignal} [signal] */
  finish: (code, signal) =>
    requestChecked(MAGICPATH + "/login", isMagicPathLoggedIn, { method: "POST", body: { code }, signal, timeout: LOGIN_MS }),
  /** @param {AbortSignal} [signal] */
  signOut: (signal) => requestChecked(MAGICPATH + "/logout", isMagicPathLoggedOut, { method: "POST", signal }),
};

/** Drive accounts are rclone remotes, added through a sign-in session. @param {Connector.DriveKind} kind */
export function driveApi(kind) {
  const base = `/connectors/${kind}`;
  /** @param {string} id */
  const session = (id) => `${base}/sessions/${encodeURIComponent(id)}`;
  return {
    /** @param {AbortSignal} [signal] */
    remotes: (signal) => requestChecked(base + "/remotes", isDriveRemotes, { signal }),
    /** @param {string} name @param {AbortSignal} [signal] */
    add: (name, signal) => requestChecked(base + "/remotes", isDriveStarted, { method: "POST", body: { name }, signal }),
    /** @param {string} id @param {AbortSignal} [signal] */
    session: (id, signal) => requestChecked(session(id), isDriveSession, { signal }),
    /** @param {string} id @param {string} code the code, or the address the browser ended on @param {AbortSignal} [signal] */
    submit: (id, code, signal) => requestChecked(session(id) + "/submit", isDone, { method: "POST", body: { code }, signal }),
    /** @param {string} id @param {AbortSignal} [signal] */
    cancel: (id, signal) => requestChecked(session(id) + "/cancel", isDone, { method: "POST", signal }),
    /** @param {string} name @param {AbortSignal} [signal] */
    remove: (name, signal) =>
      requestChecked(`${base}/remotes/${encodeURIComponent(name)}`, isEmpty, { method: "DELETE", signal }),
  };
}
