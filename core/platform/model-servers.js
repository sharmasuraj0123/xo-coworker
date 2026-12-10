// @ts-check
import { isResponseObject as isRecord } from "./http.js";
import { requestChecked } from "./response.js";

/** @import { Address, FoundServer, Model, SavedServer, CheckedServer, TriedModel, ModelStatus } from "./model-server-types" */

/** Connect and Test tool calling: xo-space answers within 100 s (the contract's deadline); wait a little past it. */
const LONG_WRITE = 110_000;
/** The status read asks each saved server for its models; wait past the default so its own answer arrives. */
const STATUS_READ = 50_000;
/** @param {unknown} v */
const nullableText = (v) => v === null || typeof v === "string";
/** @param {unknown} v */
const windowValue = (v) => v === null || typeof v === "number" && Number.isFinite(v);
/** @param {unknown} v @returns {v is FoundServer} */
const isFound = (v) => isRecord(v) && typeof v.base_url === "string" && typeof v.kind === "string" && typeof v.title === "string";
/** @param {unknown} v @returns {v is Model} */
const isModel = (v) => isRecord(v) && typeof v.id === "string" && windowValue(v.window);
/** @param {unknown} v @returns {v is SavedServer} */
const isSaved = (v) => isRecord(v) && typeof v.name === "string" && typeof v.provider_id === "string"
  && typeof v.has_key === "boolean" && Array.isArray(v.models) && v.models.every(isModel) && isFound(v);
/** @param {unknown} v @returns {v is CheckedServer} */
const isChecked = (v) => isRecord(v) && nullableText(v.fix) && Array.isArray(v.models)
  && v.models.every((m) => isRecord(m) && nullableText(m.fix) && isModel(m)) && isFound(v);
/** @param {unknown} v @returns {v is TriedModel} */
const isTried = (v) => isRecord(v) && typeof v.model === "string" && typeof v.tools === "boolean"
  && windowValue(v.window) && nullableText(v.fix);
/** @param {unknown} v @returns {v is {servers: SavedServer[], found: FoundServer[]}} */
const isList = (v) => isRecord(v) && Array.isArray(v.servers) && v.servers.every(isSaved)
  && Array.isArray(v.found) && v.found.every(isFound);
/** @param {unknown} v @returns {v is {models: ModelStatus[]}} */
const isStatus = (v) => isRecord(v) && Array.isArray(v.models)
  && v.models.every((m) => isRecord(m) && typeof m.id === "string"
  && (m.status === "ok" || m.status === "error" && typeof m.fix === "string"));
/** @param {unknown} v @returns {v is null} */
const isEmpty = (v) => v === null;

/** A runtime's local model servers, for a runtime whose `model_servers` capability xo-space has. @param {string} runtime */
export function modelServersOf(runtime) {
  const base = `/chat/runtimes/${encodeURIComponent(runtime)}/model-servers`;
  return {
    /** @param {AbortSignal} [signal] */
    list: (signal) => requestChecked(base, isList, { signal }),
    /** @param {Address} body @param {AbortSignal} [signal] */
    check: (body, signal) => requestChecked(`${base}/check`, isChecked, { method: "POST", body, signal }),
    /** @param {Address & {model: string}} body @param {AbortSignal} [signal] */
    try: (body, signal) => requestChecked(`${base}/try`, isTried, { method: "POST", body, signal, timeout: LONG_WRITE }),
    /** @param {string} name @param {Address & {models?: string[]}} body @param {AbortSignal} [signal] */
    connect: (name, body, signal) => requestChecked(`${base}/${encodeURIComponent(name)}`, isSaved,
      { method: "PUT", body, signal, timeout: LONG_WRITE }),
    /** @param {string} name @param {AbortSignal} [signal] */
    remove: (name, signal) => requestChecked(`${base}/${encodeURIComponent(name)}`, isEmpty, { method: "DELETE", signal }),
  };
}

/** A runtime's models with their live status (`/models/status?agent=`). @param {string} runtime @param {AbortSignal} [signal] */
export const modelStatus = (runtime, signal) =>
  requestChecked("/models/status", isStatus, { query: { agent: runtime }, signal, timeout: STATUS_READ });

/** A status row's model id as the runtime's own list names it: without the leading `<runtime>/`. @param {string} runtime @param {string} id */
export const nativeModel = (runtime, id) => id.startsWith(`${runtime}/`) ? id.slice(runtime.length + 1) : id;
