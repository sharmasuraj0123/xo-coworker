// @ts-check
import { api } from "../../core/platform/api.js";
import { modelServers, nativeOpenCodeModel } from "../../core/platform/model-servers.js";

/** @typedef {import("./intel-types").IntelModel} PickerModel */

/** @param {string} runtime @param {AbortSignal} [signal] @returns {Promise<PickerModel[]>} */
export async function readRuntimeModels(runtime, signal) {
  const catalog = api.models(runtime, { signal });
  if (runtime !== "opencode") return (await catalog).models;
  const [list, status] = await Promise.allSettled([catalog, modelServers.status(signal)]);
  signal?.throwIfAborted();
  const rows = status.status === "fulfilled" ? status.value.models : [];
  const local = new Map(rows.map((row) => /** @type {const} */ ([nativeOpenCodeModel(row.id), row]))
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
    unavailable: row.status === "error" ? row.fix : "OpenCode did not list this model." });
  if (!result.length && list.status === "rejected") throw list.reason;
  return result;
}
