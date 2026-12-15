// @ts-check

import { createScope } from "../../core/kernel/scope.js";
import { ApiError } from "../../core/platform/http.js";
import { requestFailureMessage } from "../../core/services/notices/failures.js";
import { ROWS, createSessionsTabs } from "./sessions-page.js";
import { RANGES, usageHtml, usedParts } from "./view.js";

/** @import {UsageHost, UsagePart, UsageSource, UsageState, UsageTab} from "./types" */

const PAGE = "usage";
/** @type {UsageTab[]} */
const TABS = ["overview", "sessions", "trends"];

/** @param {unknown} error */
const aborted = (error) => error instanceof Error && error.name === "AbortError";

/** @param {UsageHost} host @param {UsageSource} source */
export function createUsagePage(host, source) {
  const scope = createScope();
  /** @type {UsageState} */
  const state = {
    tab: "overview", days: 30, shown: 30, refreshing: false, parts: null, failed: [], signInNotes: [], waiting: [], stale: [],
    sessions: { report: null, error: "", query: "", open: "", limit: ROWS, copied: "", copyRefused: false, table: false },
  };

  const render = () => { if (!scope.signal.aborted) host.paint(PAGE, usageHtml(state, Date.now())); };

  const tabs = createSessionsTabs(state, source, scope, render);

  /** @param {UsageTab} tab */
  function showTab(tab) {
    if (tab === state.tab) return;
    state.tab = tab;
    if (tab === "overview" && (!state.parts || state.shown !== state.days)) void load();
    else if (tab !== "overview") tabs.show();
    else render();
  }

  /** @type {AbortController | null} */
  let reading = null;
  /** Each runtime's last answer for a period, kept for when a later read times out. @type {Map<string, UsagePart["usage"]>} */
  const last = new Map();
  /** @param {unknown} error */
  const missing = (error) => error instanceof ApiError && ["not_installed", "cli_missing"].includes(error.code);

  /** @param {Pick<UsageState, "failed">} notes @param {string} name @param {unknown} error */
  function noteFailure(notes, name, error) {
    if (error instanceof ApiError && error.code === "unsupported") return;
    if (name === "codex") {
      notes.failed.push({ name, message: "Codex isn't responding.", action: "retry" });
      return;
    }
    notes.failed.push({ name, message: requestFailureMessage(error, "It didn't answer.") });
  }

  /** Each runtime is drawn as soon as its own answer lands; a board already on screen stays until the first one does. */
  async function load() {
    reading?.abort();
    const ctl = reading = new AbortController(), signal = AbortSignal.any([scope.signal, ctl.signal]);
    const days = state.days, keep = !!state.parts?.length;
    state.codexRetrying = false;
    if (keep) Object.assign(state, { refreshing: true, waiting: [] });
    else Object.assign(state, { parts: null, failed: [], signInNotes: [], waiting: [], stale: [], refreshing: false });
    render();
    /** Held with this read's numbers while the last board stays. @type {Pick<UsageState, "failed" | "signInNotes" | "stale">} */
    const notes = keep ? { failed: [], signInNotes: [], stale: [] } : state;
    /** @type {Awaited<ReturnType<UsageSource["runtimes"]>>} */
    let runtimes;
    try { runtimes = await source.runtimes(signal); } catch (error) {
      if (signal.aborted || aborted(error)) return;
      Object.assign(state, { parts: [], failed: [{ name: "XO", message: requestFailureMessage(error, "Couldn't read the runtimes.") }],
        signInNotes: [], stale: [], shown: days, refreshing: false });
      render();
      return;
    }
    if (signal.aborted) return;
    if (!runtimes.length) {
      Object.assign(state, { parts: [], failed: [], signInNotes: [], stale: [], shown: days, refreshing: false });
      render();
      return;
    }
    state.waiting = runtimes.map(({ name }) => name);
    /** @type {UsagePart[]} */
    const parts = [];
    await Promise.all(runtimes.map(({ name, signedIn }) => source.usage(name, days, signal).catch(async (error) => {
      const code = error instanceof ApiError ? error.code : "";
      const cached = code === "timeout" && last.has(`${name}:${days}`);
      if (name !== "codex" || signal.aborted || aborted(error) || missing(error)
        || signedIn === false || signedIn === null || code === "unsupported" || cached) throw error;
      state.codexRetrying = true;
      render();
      try { return await source.usage(name, days, signal); }
      finally { if (!signal.aborted) state.codexRetrying = false; }
    }).then(
      (usage) => {
        if (signal.aborted) return;
        last.set(`${name}:${days}`, usage); parts.push({ name, usage });
      },
      (error) => {
        if (signal.aborted || aborted(error)) return;
        if (name === "codex" && missing(error)) {
          for (const period of RANGES) last.delete(`${name}:${period}`);
          return;
        }
        if (signedIn === false || signedIn === null) {
          notes.signInNotes.push({ name, signedIn });
          return;
        }
        const kept = error instanceof ApiError && error.code === "timeout" ? last.get(`${name}:${days}`) : undefined;
        if (kept) { parts.push({ name, usage: kept }); notes.stale.push(name); } else noteFailure(notes, name, error);
      },
    ).finally(() => {
      if (signal.aborted) return;
      state.waiting = state.waiting.filter((n) => n !== name);
      if (usedParts(parts).length || !state.waiting.length) {
        const { failed, signInNotes, stale } = notes;
        Object.assign(state, { parts: [...parts], failed, signInNotes, stale, shown: days, refreshing: false });
      }
      render();
    })));
  }

  return {
    open: () => (state.tab === "overview" ? load() : tabs.read()),
    dispose: scope.dispose,
    /** @param {Element} target */
    click(target) {
      if (target.closest("[data-us-retry]")) { void load(); return true; }
      const tab = TABS.find((t) => t === target.closest("[data-us-tab]")?.getAttribute("data-us-tab"));
      if (tab) { showTab(tab); return true; }
      const days = Number(target.closest("[data-us-days]")?.getAttribute("data-us-days"));
      if (!RANGES.includes(days)) return tabs.click(target);
      if (days === state.days) return true;
      state.days = days;
      state.sessions.limit = ROWS;
      if (state.tab === "overview") void load();
      else render();
      return true;
    },
    input: tabs.input,
  };
}
