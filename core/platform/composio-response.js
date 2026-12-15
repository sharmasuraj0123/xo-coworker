// @ts-check

import { isResponseObject } from "./http.js";
import { optionalFlag, optionalNullableText } from "./response-fields.js";
import { requestChecked } from "./response.js";

/** @import * as Composio from "./composio-response-types.d.ts" */

const BASE = "/connectors/composio";
// Saving a key checks it with Composio and installs the agents' gateway before it answers.
const SAVE_KEY_MS = 60000;

/** @param {unknown} v */
const nullableText = (v) => v === null || typeof v === "string";
/** @param {unknown} v */
const texts = (v) => Array.isArray(v) && v.every((item) => typeof item === "string");
/** @param {unknown} v */
const count = (v) => typeof v === "number" && Number.isInteger(v) && v >= 0;

/** @param {unknown} v @returns {v is Composio.ComposioKeyState} */
const isKeyState = (v) => isResponseObject(v) && typeof v.key_configured === "boolean"
  && (v.key_source === null || v.key_source === "file" || v.key_source === "env");

/** @param {unknown} v @returns {v is Composio.ComposioToolkit} */
const isToolkit = (v) => isResponseObject(v) && typeof v.id === "string" && typeof v.slug === "string"
  && typeof v.display_name === "string" && texts(v.schemes) && typeof v.status === "string"
  && [v.connected_account_id, v.scheme, v.alias].every(nullableText) && typeof v.supports_action_prefs === "boolean"
  && count(v.account_count) && typeof v.workspace_enabled === "boolean" && texts(v.pinned_account_ids);

/** @param {unknown} v @returns {v is Composio.ComposioToolkits} */
const isToolkits = (v) => isKeyState(v) && isResponseObject(v) && Array.isArray(v.toolkits) && v.toolkits.every(isToolkit)
  && count(v.max_accounts_per_toolkit);

/** @param {unknown} v @returns {v is Composio.ComposioConnectStarted} */
const isConnectStarted = (v) => isResponseObject(v) && typeof v.auth_url === "string"
  && typeof v.connection_request_id === "string" && nullableText(v.alias);

/** @param {unknown} v @returns {v is Composio.ComposioConnectStatus} */
const isConnectStatus = (v) => isResponseObject(v) && typeof v.status === "string"
  && optionalNullableText(v.connected_account_id) && optionalNullableText(v.error);

/** @param {unknown} v @returns {v is Composio.ComposioAccount} */
const isAccount = (v) => isResponseObject(v) && typeof v.connected_account_id === "string" && typeof v.status === "string"
  && optionalNullableText(v.alias) && optionalNullableText(v.created_at) && optionalFlag(v.is_disabled)
  && typeof v.pinned === "boolean" && typeof v.is_default === "boolean";

/** @param {unknown} v @returns {v is Composio.ComposioAccounts} */
const isAccounts = (v) => isResponseObject(v) && Array.isArray(v.accounts) && v.accounts.every(isAccount)
  && typeof v.workspace_enabled === "boolean" && count(v.max_accounts_per_toolkit);

/** @param {unknown} v @returns {v is Composio.ComposioScope} */
const isScope = (v) => isResponseObject(v) && typeof v.toolkit === "string" && typeof v.workspace_enabled === "boolean"
  && texts(v.pinned_account_ids);

/** @param {unknown} v @returns {v is Composio.ComposioTool} */
const isTool = (v) => isResponseObject(v) && typeof v.slug === "string" && typeof v.name === "string"
  && typeof v.description === "string" && typeof v.enabled === "boolean" && (v.category === undefined || typeof v.category === "string");

/** @param {unknown} v @returns {v is Composio.ComposioTools} */
const isTools = (v) => isResponseObject(v) && Array.isArray(v.tools) && v.tools.every(isTool);

/** @param {unknown} v @returns {v is Composio.ComposioPrefs} */
const isPrefs = (v) => isResponseObject(v) && isResponseObject(v.actions)
  && Object.values(v.actions).every((on) => typeof on === "boolean");

/** @param {string} toolkit */
const at = (toolkit) => `${BASE}/${encodeURIComponent(toolkit)}`;

export const composioApi = {
  /** @param {AbortSignal} [signal] */
  toolkits: (signal) => requestChecked(BASE + "/toolkits", isToolkits, { signal }),
  /** @param {string} key @param {AbortSignal} [signal] */
  saveKey: (key, signal) =>
    requestChecked(BASE + "/api-key", isKeyState, { method: "PUT", body: { api_key: key }, signal, timeout: SAVE_KEY_MS }),
  /** @param {AbortSignal} [signal] */
  removeKey: (signal) => requestChecked(BASE + "/api-key", isKeyState, { method: "DELETE", signal }),
  /** @param {string} toolkit @param {string} scheme @param {AbortSignal} [signal] */
  connect: (toolkit, scheme, signal) =>
    requestChecked(at(toolkit) + "/connect", isConnectStarted, { method: "POST", body: { auth_scheme: scheme }, signal }),
  /** @param {string} toolkit @param {string} request the connection_request_id connect gave @param {AbortSignal} [signal] */
  connectStatus: (toolkit, request, signal) =>
    requestChecked(at(toolkit) + "/status", isConnectStatus, { query: { connection_request_id: request }, signal }),
  /** @param {string} toolkit @param {AbortSignal} [signal] */
  accounts: (toolkit, signal) => requestChecked(at(toolkit) + "/accounts", isAccounts, { signal }),
  /** Stops using one account in this Space; it stays connected. @param {string} toolkit @param {string} id @param {AbortSignal} [signal] */
  unlink: (toolkit, id, signal) =>
    requestChecked(`${at(toolkit)}/accounts/${encodeURIComponent(id)}/unlink`, isScope, { method: "POST", signal }),
  /** @param {string} toolkit @param {boolean} enabled @param {AbortSignal} [signal] */
  useHere: (toolkit, enabled, signal) =>
    requestChecked(at(toolkit) + "/scope", isScope, { method: "PUT", body: { enabled }, signal }),
  /** @param {string} toolkit @param {AbortSignal} [signal] */
  tools: (toolkit, signal) => requestChecked(at(toolkit) + "/tools", isTools, { signal }),
  /** @param {string} toolkit @param {Record<string, boolean>} actions @param {AbortSignal} [signal] */
  allow: (toolkit, actions, signal) =>
    requestChecked(at(toolkit) + "/prefs", isPrefs, { method: "PUT", body: { actions }, signal }),
};
