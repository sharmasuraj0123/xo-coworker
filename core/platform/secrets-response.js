// @ts-check

import { isResponseObject } from "./http.js";
import { requestChecked } from "./response.js";

/** preview is a fixed mask, no part of the value. @typedef {{ key: string, is_set: boolean, preview: string | null }} Secret */

/** @typedef {{ items: Secret[], total: number }} SecretList */

/** @param {unknown} v @returns {v is Secret} */
const isSecret = (v) => isResponseObject(v) && typeof v.key === "string" && typeof v.is_set === "boolean"
  && (v.preview === null || typeof v.preview === "string");
/** @param {unknown} v @returns {v is SecretList} */
const isList = (v) => isResponseObject(v) && Array.isArray(v.items) && v.items.every(isSecret) && Number.isInteger(v.total);
/** @param {unknown} v @returns {v is { key: string, deleted: boolean }} */
const isDeleted = (v) => isResponseObject(v) && typeof v.key === "string" && typeof v.deleted === "boolean";

/** Names an agent reads from its environment: capitals, digits and underscores, not starting with a digit. */
export const SECRET_NAME = /^[A-Z_][A-Z0-9_]*$/;

const enc = encodeURIComponent;

export const secretsApi = {
  /** @param {AbortSignal} [signal] */
  list: (signal) => requestChecked("/secrets", isList, { signal }),
  /** Saves or replaces a value; the answer holds only its mask. @param {string} key @param {string} value @param {AbortSignal} [signal] */
  set: (key, value, signal) => requestChecked(`/secrets/${enc(key)}`, isSecret, { method: "PATCH", body: { value }, signal }),
  /** @param {string} key @param {AbortSignal} [signal] */
  remove: (key, signal) => requestChecked(`/secrets/${enc(key)}`, isDeleted, { method: "DELETE", signal }),
};
