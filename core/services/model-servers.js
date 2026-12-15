// @ts-check

// Which runtimes use model servers: xo-space answers 404 for one without the capability, or one it doesn't know.
import { ApiError } from "../platform/http.js";
import { modelServersOf } from "../platform/model-servers.js";

/** @type {Map<string, boolean>} what each runtime answered; a failed read isn't an answer, so it is asked again */
const known = new Map();
/** @type {Map<string, Promise<boolean | undefined>>} */
const asking = new Map();

/** Whether a runtime uses model servers: true, false, or undefined while nobody has asked yet. @param {string} runtime */
export const usesModelServers = (runtime) => known.get(runtime);

/** Ask once per runtime. @param {string} runtime @param {AbortSignal} [signal] @returns {Promise<boolean | undefined>} unsure: undefined */
export function learnModelServers(runtime, signal) {
  if (known.has(runtime)) return Promise.resolve(known.get(runtime));
  let ask = asking.get(runtime);
  if (!ask) {
    ask = modelServersOf(runtime).list().then(() => true, (error) => {
      if (error instanceof ApiError && error.status === 404) return false; // no_model_servers, or a runtime it doesn't know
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
