// @ts-check

// The Inbox's reads and writes: xo-space's items, the command jobs, and, while the page is open, the connectors.

import { brokenConnectors, failingJobs, isNoise, itemEntry, openEntries } from "./model.js";

/** @import { ConnectorReads, InboxItem, JobReads } from "./types" */

/** @import { InboxStore, InboxState, StoreDeps } from "./store-types" */

/** A page shown again within this long isn't read again. */
const FRESH_MS = 60_000;
/** The runs that say whether a failing job failed before. */
const RUNS_READ = 5;
/** xo-space takes at most this many ids in one PATCH. */
const BATCH = 500;

/** @param {unknown} error */
const aborted = (error) => error instanceof DOMException && error.name === "AbortError";

/** @param {StoreDeps} deps @returns {InboxStore} */
export function createInboxStore(deps) {
  const now = deps.now ?? Date.now;
  /** @type {InboxState} */
  let state = { open: null, done: null, connectors: {}, jobs: { jobs: [], runs: new Map() }, failed: "", checking: false, busy: new Set() };
  let readAt = -Infinity;
  /** @type {Set<() => void>} */
  const watchers = new Set();

  /** @param {Partial<InboxState>} next */
  function set(next) {
    state = { ...state, ...next };
    for (const watch of watchers) watch();
  }

  /** @param {AbortSignal} signal @returns {Promise<JobReads>} */
  async function readJobs(signal) {
    const { jobs } = await deps.api.schedules.schedules(signal);
    const failing = failingJobs({ jobs, runs: new Map() }).map((e) => e.id.slice("job:".length));
    const reads = await Promise.allSettled(failing.map((id) => deps.api.schedules.scheduleRuns(id, { limit: RUNS_READ }, signal)));
    return { jobs, runs: new Map(reads.flatMap((r) => r.status === "fulfilled" ? [[r.value.job_id, r.value]] : [])) };
  }

  /** @param {AbortSignal} signal @returns {Promise<ConnectorReads>} */
  async function readConnectors(signal) {
    const { github, vercel, drive, apps } = deps.api.connectors;
    const [gh, vc, gd, od, ap] = await Promise.allSettled([
      github(signal), vercel(signal), drive("gdrive", signal), drive("onedrive", signal), apps(signal),
    ]);
    /** @template T @param {PromiseSettledResult<T>} r */
    const got = (r) => r.status === "fulfilled" ? r.value : undefined;
    return { github: got(gh), vercel: got(vc), gdrive: got(gd), onedrive: got(od), apps: got(ap) };
  }

  /** The items and the jobs; with connectors, what the page asks for. @param {{ connectors?: boolean, done?: boolean }} what */
  async function read(what) {
    const signal = deps.signal;
    try {
      const [open, jobs, connectors, doneItems] = await Promise.all([
        deps.api.inbox.list("open", signal), readJobs(signal).catch(() => state.jobs),
        what.connectors ? readConnectors(signal) : Promise.resolve(state.connectors),
        what.done ? deps.api.inbox.list("done", signal).then((l) => l.items) : Promise.resolve(state.done),
      ]);
      if (what.connectors) readAt = now();
      set({ open: open.items, jobs, connectors, done: doneItems, failed: "" });
    } catch (error) {
      if (aborted(error) || signal.aborted) return;
      set({ failed: deps.failure(error, "Couldn't read the Inbox.") });
    }
  }

  /** @param {string} toolkit */
  const appName = (toolkit) => state.connectors.apps?.toolkits.find((t) => t.id === toolkit)?.display_name ?? toolkit;
  /** @param {InboxItem[] | null} items */
  const entriesOf = (items) => (items ?? []).filter((item) => !isNoise(item)).map((item) => itemEntry(item, appName));

  /** @param {string} id @param {boolean} on */
  function busy(id, on) {
    const next = new Set(state.busy);
    if (on) next.add(id); else next.delete(id);
    set({ busy: next });
  }

  /** One write for an item, its button waiting. @param {string} id @param {() => Promise<unknown>} work @param {string} words */
  async function act(id, work, words) {
    if (state.busy.has(id)) return false;
    busy(id, true);
    try { await work(); return true; } catch (error) {
      if (!aborted(error)) deps.announce(deps.failure(error, words));
      return false;
    } finally { busy(id, false); }
  }

  /** @param {string} id */
  function moveToDone(id) {
    const item = state.open?.find((i) => i.id === id);
    set({ open: state.open?.filter((i) => i.id !== id) ?? null,
      done: item && state.done ? [{ ...item, status: "done" }, ...state.done] : state.done });
  }

  /** @param {string} id */
  async function done(id) {
    if (await act(id, () => deps.api.inbox.set(id, "done", deps.signal), "Couldn't mark it done.")) moveToDone(id);
  }

  return {
    get state() { return state; },
    watch(fn) { watchers.add(fn); return () => watchers.delete(fn); },
    entries(view) {
      if (view === "done") return entriesOf(state.done);
      return openEntries([...brokenConnectors(state.connectors), ...failingJobs(state.jobs), ...entriesOf(state.open)], now());
    },
    readBadge: () => read({}),
    fresh(withDone) {
      if (now() - readAt < FRESH_MS && (!withDone || state.done)) return;
      void read({ connectors: true, done: withDone });
    },
    async check(withDone) {
      if (state.checking) return;
      set({ checking: true });
      try { await read({ connectors: true, done: withDone }); } finally { set({ checking: false }); }
    },
    done,
    async remove(id) {
      if (await act(id, () => deps.api.inbox.remove(id, deps.signal), "Couldn't remove it.")) {
        set({ done: state.done?.filter((i) => i.id !== id) ?? null });
      }
    },
    async doneAll(ids) {
      if (!ids.length) return;
      const ok = await act("all", async () => {
        for (let at = 0; at < ids.length; at += BATCH) await deps.api.inbox.setMany(ids.slice(at, at + BATCH), "done", deps.signal);
      }, "Couldn't mark them done.");
      if (ok) for (const id of ids) moveToDone(id);
    },
    async apply(id, project) {
      if (await act(id, () => deps.api.sharing.apply(project, deps.signal), "Couldn't apply the commits.")) {
        deps.announce("Applied.");
        await done(id);
      }
    },
    async recheck(id) {
      if (await act(id, () => deps.api.sharing.check(deps.signal), "Couldn't ask Sharing to check.")) {
        deps.announce("Sharing will check again now.");
        await done(id);
      }
    },
  };
}
