// @ts-check
import { api } from "../../core/platform/api.js";
import { modelStatus, nativeModel } from "../../core/platform/model-servers.js";
import { learnModelServers } from "../../core/services/model-servers.js";
import { rtName } from "../../core/services/runtimes.js";

/** @typedef {import("./intel-types").IntelModel} PickerModel */

/** A runtime's models for the picker. For a runtime that uses model servers, its saved servers' models carry their
 * live status: one that can't run now shows why, and one the runtime didn't list still shows, unavailable.
 * @param {string} runtime @param {AbortSignal} [signal] @returns {Promise<PickerModel[]>} */
export async function readRuntimeModels(runtime, signal) {
  const catalog = api.models(runtime, { signal });
  const status = learnModelServers(runtime, signal).then((uses) => uses ? modelStatus(runtime, signal) : null);
  const [list, read] = await Promise.allSettled([catalog, status]);
  signal?.throwIfAborted();
  if (read.status === "fulfilled" && read.value === null) {
    if (list.status === "rejected") throw list.reason;
    return list.value.models;
  }
  // The servers' models are the ones a saved server provides, named `xo-<server>/<model>` (the contract).
  const rows = read.status === "fulfilled" && read.value ? read.value.models : [];
  const local = new Map(rows.map((row) => /** @type {const} */ ([nativeModel(runtime, row.id), row]))
    .filter(([id]) => id.startsWith("xo-")));

  /** @type {PickerModel[]} */
  const result = [];
  if (list.status === "fulfilled") for (const model of list.value.models) {
    const row = local.get(model.id);
    local.delete(model.id);
    const unavailable = row?.status === "error" ? row.fix : model.id.startsWith("xo-") && !row ? "Model status unavailable." : "";
    result.push(unavailable ? { ...model, unavailable } : model);
  }
  for (const [id, row] of local) result.push({ id, name: id.slice(id.indexOf("/") + 1),
    unavailable: row.status === "error" ? row.fix : `${rtName(runtime)} did not list this model.` });
  if (!result.length && list.status === "rejected") throw list.reason;
  return result;
}
