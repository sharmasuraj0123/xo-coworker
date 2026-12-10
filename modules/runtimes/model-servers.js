// @ts-check
import { createScope } from "../../core/kernel/scope.js";
import { ApiError, interruptedRequest } from "../../core/platform/http.js";
import { modelServersOf, modelStatus, nativeModel } from "../../core/platform/model-servers.js";
import { rtName } from "../../core/services/runtimes.js";
import { redraw } from "../../core/ui/redraw.js";
import { radioKeys } from "../../core/ui/a11y/keynav.js";
import { modelServerHtml, TESTING } from "./model-server-view.js";

/** @import { Address, CheckedServer, FoundServer, SavedServer, TriedModel, ModelStatus } from "../../core/platform/model-server-types" */

/** @param {FoundServer} checked @param {SavedServer[]} saved */
function nameFor(checked, saved) {
  const current = saved.find((server) => server.base_url === checked.base_url);
  if (current) return current.name;
  const url = new URL(checked.base_url);
  const base = `${checked.kind}-${url.port || (url.protocol === "https:" ? "443" : "80")}`;
  const names = new Set(saved.map((server) => server.name));
  let name = base;
  for (let i = 2; names.has(name); i++) name = `${base}-${i}`;
  return name;
}

/** @param {unknown} e */
const message = (e) => e instanceof Error ? e.message : "XO could not read the model servers.";

/** A runtime's model servers page; the runtime is the one whose row opened it.
 * @param {{host: Element, runtime: string, back: () => void, announce: (words: string) => void, changed: () => void, signal: AbortSignal}} deps */
export function mountModelServers({ host, runtime, back, announce, changed, signal }) {
  const view = createScope();
  const modelServers = modelServersOf(runtime), runtimeName = rtName(runtime);
  /** @type {[SavedServer[] | null, FoundServer[], Map<string, ModelStatus>, CheckedServer | null, TriedModel | null]} */
  let [saved, found, statuses, checked, tried] = [null, [], new Map(), null, null];
  let listError = "", statusError = "", actionError = "", errorRow = "", busy = "", busyRow = "", selected = "", confirming = "";
  let reading = false, inputs = 0, reads = 0;

  /** @param {string} name */
  function input(name) {
    const field = host.querySelector(`[name="${name}"]`);
    return field instanceof HTMLInputElement ? field : null;
  }

  /** @returns {Address} */
  const address = () => {
    const key = input("ms-key")?.value || "";
    return { base_url: input("ms-url")?.value.trim() || "", ...(key ? { key } : {}) };
  };
  function draw() {
    if (view.signal.aborted) return;
    redraw(host, modelServerHtml({ runtimeName, saved, found, statuses, checked, tried, selected, listError, statusError,
      actionError, errorRow, busy, busyRow, reading, confirming }));
  }
  async function refresh() {
    if (view.signal.aborted) return;
    const revision = ++reads;
    const current = () => revision === reads && !view.signal.aborted;
    listError = statusError = "";
    reading = true;
    draw();
    await Promise.all([
      modelServers.list(view.signal).then((list) => {
        if (current()) { saved = list.servers; found = list.found; draw(); }
      }, (e) => { if (current()) { listError = message(e); draw(); } }),
      modelStatus(runtime, view.signal).then(({ models }) => {
        if (current()) { statuses = new Map(models.map((model) => [nativeModel(runtime, model.id), model])); draw(); }
      }, (e) => { if (current()) { statuses.clear(); statusError = message(e); draw(); } }),
    ]);
    if (!current()) return;
    reading = false;
    draw();
  }
  /** @param {string} action @param {string} id */
  async function run(action, id) {
    if (busy || reading && action === "retry") return;
    if (action === "retry") { await refresh(); return; }
    const discovered = action === "found" ? found.find((server) => server.base_url === id) : null;
    const body = discovered ? { base_url: discovered.base_url } : address();
    const revision = inputs;
    const model = selected;
    actionError = "";
    errorRow = id;
    busyRow = id;
    busy = action === "remove" ? "Removing…" : action === "try" ? TESTING : "Checking…";
    let writing = false;
    draw();
    try {
      if (action === "try") {
        const result = await modelServers.try({ ...body, model }, view.signal);
        if (revision === inputs && model === selected) tried = result;
      } else if (action === "remove") {
        writing = true;
        await modelServers.remove(id, signal);
        confirming = "";
        saved = saved?.filter((server) => server.name !== id) ?? null;
        changed();
        announce("Model server removed.");
        await refresh();
      } else {
        const result = action === "connect" ? checked : await modelServers.check(body, view.signal);
        if (!result || revision !== inputs) return;
        if (action === "check") {
          checked = result;
          selected = result.models[0]?.id ?? "";
          tried = null;
        } else if (discovered && result.fix) {
          actionError = result.fix;
          checked = null;
          tried = null;
          const url = input("ms-url"), key = input("ms-key");
          if (url) url.value = result.base_url;
          if (key) { key.value = ""; key.focus(); }
        } else {
          writing = true;
          const { base_url } = result;
          busy = "Testing models and connecting… This can take up to 100 seconds.";
          draw();
          const server = await modelServers.connect(nameFor(result, saved ?? []), { ...body, base_url }, signal);
          saved = [...(saved ?? []).filter((item) => item.name !== server.name), server];
          found = found.filter((item) => item.base_url !== server.base_url);
          if (action === "connect" && revision === inputs && !view.signal.aborted) {
            const key = input("ms-key");
            if (key) key.value = "";
            checked = tried = null;
          }
          changed();
          announce(`${server.title} connected. ${server.models.length} ${server.models.length === 1 ? "model" : "models"} saved.`);
          busy = "Refreshing model servers…";
          await refresh();
        }
      }
    } catch (e) {
      if (!view.signal.aborted && (writing || revision === inputs)) actionError = message(e);
      if (writing && !signal.aborted && interruptedRequest(e)) changed();
      if (writing && (interruptedRequest(e) || e instanceof ApiError && (e.status === 409 || e.code === "not_found"))) await refresh();
    } finally {
      busy = busyRow = "";
      draw();
    }
  }
  view.listen(host, "click", (e) => {
    const target = e.target instanceof Element ? e.target.closest("[data-ms-action]") : null;
    if (!(target instanceof HTMLElement) || target.getAttribute("aria-disabled") === "true") return;
    const action = target.dataset.msAction, id = target.dataset.msId || "";
    if (action === "back") back();
    else if (action === "model") choose(id);
    else if (action === "ask-remove" || action === "keep") ask(action === "keep" ? "" : id, id);
    else if (action) void run(action, id);
  });
  /** Remove asks first, as Routing's Disconnect does. @param {string} name @param {string} from */
  function ask(name, from) {
    if (busy) return;
    confirming = name;
    if (name) actionError = "";
    draw();
    const to = [...host.querySelectorAll(name ? '[data-ms-action="keep"]' : '[data-ms-action="ask-remove"]')]
      .find((el) => el instanceof HTMLElement && el.dataset.msId === from);
    if (to instanceof HTMLElement) to.focus();
  }
  /** @param {string} id */
  function choose(id) {
    if (busy || id === selected) return;
    selected = id;
    tried = null;
    draw();
  }
  view.effect(() => radioKeys(host));
  view.listen(host, "input", (e) => {
    if (!(e.target instanceof HTMLInputElement)) return;
    inputs++;
    checked = tried = null;
    if (!errorRow) actionError = "";
    draw();
  });
  void refresh();
  return { dispose: view.dispose, refresh };
}
