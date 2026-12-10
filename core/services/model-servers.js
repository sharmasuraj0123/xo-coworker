// @ts-check
// Which runtimes use local model servers. xo-space says so itself: a runtime without its `model_servers`
// capability answers 404 `no_model_servers`; one with it lists its servers. No runtime is named here.
import { ApiError } from "../platform/http.js";
import { modelServersOf } from "../platform/model-servers.js";

/** @type {Map<string, boolean>} what each runtime answered; a failed read isn't an answer, so it is asked again */
const known = new Map();
/** @type {Map<string, Promise<boolean | undefined>>} */
const asking = new Map();

/** Whether a runtime uses model servers: true, false, or undefined while nobody has asked yet. @param {string} runtime */
export const usesModelServers = (runtime) => known.get(runtime);

/** Ask once per runtime; later calls get the same answer. Undefined when xo-space didn't say (try again later).
 * @param {string} runtime @param {AbortSignal} [signal] @returns {Promise<boolean | undefined>} */
export function learnModelServers(runtime, signal) {
  if (known.has(runtime)) return Promise.resolve(known.get(runtime));
  let ask = asking.get(runtime);
  if (!ask) {
    ask = modelServersOf(runtime).list().then(() => true, (error) => {
      if (error instanceof ApiError && error.code === "no_model_servers") return false;
      return undefined;
    }).then((answer) => {
      asking.delete(runtime);
      if (answer !== undefined) known.set(runtime, answer);
      return answer;
    });
    asking.set(runtime, ask);
  }
  if (!signal) return ask;
  return new Promise((resolve, reject) => {
    if (signal.aborted) { reject(signal.reason); return; }
    const stop = () => reject(signal.reason);
    signal.addEventListener("abort", stop, { once: true });
    ask.then((answer) => { signal.removeEventListener("abort", stop); resolve(answer); });
  });
}
