// @ts-check

import { modelFor } from "../../core/services/runtimes.js";

/** @param {import("./setup-types").Model[]} models @param {string | null} id */
export function modelName(models, id) {
  const model = id ? modelFor(models, id) : models.find((m) => m.is_default);
  if (!model) return id || "Agent's choice";
  if (model.is_default && /^default\b/i.test(model.name || "")) {
    const named = models.find((m) => !m.is_default && m.name &&
      (model.description === m.name || model.description?.startsWith(m.name + " ·")));
    if (named) return named.name || named.id;
  }
  return model.name || model.id;
}
