// @ts-check

import { isResponseObject } from "./http.js";
import { optionalNullableText } from "./response-fields.js";
import { requestChecked } from "./response.js";

/** @import * as Inbox from "./inbox-types.d.ts" */

const STATUSES = new Set(["new", "seen", "done"]);
/** xo-space takes at most this many ids in one PATCH. */
const INBOX_BATCH = 500;

/** @param {unknown} v */
const text = (v) => typeof v === "string";
/** @param {unknown} v */
const nullableText = (v) => v === null || text(v);
/** @param {unknown} v */
const count = (v) => typeof v === "number" && Number.isSafeInteger(v) && v >= 0;

/** @param {unknown} v @returns {v is Inbox.InboxLink | null} */
const isLink = (v) => v === null || (isResponseObject(v) && [v.view, v.project, v.path].every((f) => f === undefined || text(f)));

/** @param {unknown} v @returns {v is Inbox.InboxItem} */
const isItem = (v) => isResponseObject(v) && [v.id, v.ts, v.source, v.kind, v.title, v.body].every(text)
  && nullableText(v.project_id) && optionalNullableText(v.pid) && isLink(v.link) && nullableText(v.url)
  && STATUSES.has(/** @type {string} */ (v.status)) && nullableText(v.key) && (v.auto_closed === undefined || v.auto_closed === true);

/** @param {unknown} v @returns {v is Inbox.InboxList} */
const isList = (v) => isResponseObject(v) && count(v.schema) && nullableText(v.updated_at) && isResponseObject(v.counts)
  && [v.counts.new, v.counts.seen, v.counts.done].every(count) && Array.isArray(v.items) && v.items.every(isItem);

/** @param {unknown} v @returns {v is Inbox.InboxUpdated} */
const isUpdated = (v) => isResponseObject(v) && count(v.updated) && Array.isArray(v.missing);

/** @param {unknown} v @returns {v is Inbox.InboxDeleted} */
const isDeleted = (v) => isResponseObject(v) && text(v.item_id) && typeof v.deleted === "boolean";

/** @param {string} id */
const at = (id) => `/inbox/${encodeURIComponent(id)}`;

export const inboxApi = {
  /** Reading also has xo-space take in what arrived since its last look. @param {"open" | "done"} status @param {AbortSignal} [signal] */
  list: (status, signal) => requestChecked("/inbox", isList, { query: { status, limit: INBOX_BATCH }, signal }),
  /** @param {string[]} ids 1 to INBOX_BATCH @param {Inbox.InboxStatus} status @param {AbortSignal} [signal] */
  setMany: (ids, status, signal) => requestChecked("/inbox", isUpdated, { method: "PATCH", body: { ids, status }, signal }),
  /** @param {string} id @param {Inbox.InboxStatus} status @param {AbortSignal} [signal] */
  set: (id, status, signal) => requestChecked(at(id), isItem, { method: "PATCH", body: { status }, signal }),
  /** @param {string} id @param {AbortSignal} [signal] */
  remove: (id, signal) => requestChecked(at(id), isDeleted, { method: "DELETE", signal }),
};
