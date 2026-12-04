// @ts-check
import { projectUsage } from "../../core/platform/project-usage-response.js";
import { createLru } from "../../core/platform/cache.js";
import { projectUsageHtml } from "./project-usage-view.js";

/** @param {() => void} changed */
export function createProjectUsage(changed) {
  /** @type {ReturnType<typeof createLru<string, import("../../core/platform/project-usage-types").ProjectUsage>>} */
  const cache = createLru({ max: 12 });
  /** @type {AbortController | null} */
  let request = null;
  /** @type {import("../../core/platform/project-usage-types").ProjectUsage | null} */
  let data = null;
  let days = 7, loading = false, failed = false;
  const stop = () => { request?.abort(); request = null; loading = false; };
  /** @param {string} project @param {number} period */
  async function select(project, period) {
    stop();
    days = period;
    const key = `${project}:${days}`;
    data = cache.get(key) || null;
    loading = true; failed = false;
    const current = new AbortController();
    request = current;
    changed();
    try {
      const answer = await projectUsage(project, days, current.signal);
      if (request !== current) return;
      data = answer; cache.set(key, answer);
    } catch {
      if (current.signal.aborted) return;
      failed = true;
    } finally {
      if (request === current) { loading = false; request = null; changed(); }
    }
  }
  return { select, stop, get days() { return days; }, html: () => projectUsageHtml({ data, days, loading, failed }) };
}
