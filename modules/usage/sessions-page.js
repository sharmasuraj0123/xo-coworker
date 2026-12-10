// @ts-check

import { copyText } from "../../core/platform/clipboard.js";
import { requestFailureMessage } from "../../core/services/notices/failures.js";
import { sessionsCsv, shownSessions } from "./sessions.js";

/** @import {createScope} from "../../core/kernel/scope.js" @import {UsageSource, UsageState} from "./types" */

/** @typedef {ReturnType<typeof createScope>} Scope */

export const ROWS = 100;

/** @param {unknown} error */
const aborted = (error) => error instanceof Error && error.name === "AbortError";

/** Read once, kept across tabs. @param {UsageState} state @param {UsageSource} source @param {Scope} scope @param {() => void} render */
export function createSessionsTabs(state, source, scope, render) {
  const sessions = state.sessions;
  /** @type {AbortController | null} */
  let reading = null;

  async function read() {
    reading?.abort();
    const ctl = reading = new AbortController(), signal = AbortSignal.any([scope.signal, ctl.signal]);
    sessions.error = "";
    render();
    try {
      sessions.report = await source.sessions(signal);
    } catch (error) {
      if (signal.aborted || aborted(error)) return;
      sessions.error = requestFailureMessage(error, "XO didn't answer.");
    } finally {
      if (reading === ctl) reading = null;
    }
    render();
  }

  /** @param {string} name @param {string} text */
  function download(name, text) {
    const url = URL.createObjectURL(new Blob([`﻿${text}`], { type: "text/csv;charset=utf-8" }));
    scope.timeout(() => URL.revokeObjectURL(url), 60000);
    const a = document.createElement("a");
    a.setAttribute("href", url);
    a.setAttribute("download", name);
    a.click();
  }

  function exportCsv() {
    const report = sessions.report;
    if (!report) return;
    const now = Date.now(), rows = shownSessions(report, state.days, sessions.query, now);
    if (rows.length) download(`sessions-${new Date(now).toISOString().slice(0, 10)}.csv`, sessionsCsv(report, rows));
  }

  /** @param {string} key */
  async function copyId(key) {
    const row = sessions.report?.sessions.find((s) => s.key === key);
    if (!row) return;
    const ok = await copyText(row.id);
    if (scope.signal.aborted) return;
    Object.assign(sessions, { copied: key, copyRefused: !ok });
    render();
  }

  return {
    read,
    /** The tab was chosen: read the sessions the first time, else show what was read. */
    show() {
      if (!sessions.report && !reading) void read();
      else render();
    },
    /** @param {Element} target */
    click(target) {
      if (target.closest("[data-us-reread]")) { void read(); return true; }
      if (target.closest("[data-us-csv]")) { exportCsv(); return true; }
      if (target.closest("[data-us-more]")) { sessions.limit += ROWS; render(); return true; }
      const copy = target.closest("[data-us-copy]")?.getAttribute("data-us-copy");
      if (copy) { void copyId(copy); return true; }
      const view = target.closest("[data-us-trend]")?.getAttribute("data-us-trend");
      if (view) { sessions.table = view === "table"; render(); return true; }
      const row = target.closest("[data-us-row]")?.getAttribute("data-us-row");
      if (row) { sessions.open = sessions.open === row ? "" : row; render(); return true; }
      return false;
    },
    /** @param {Element} target */
    input(target) {
      if (target.id !== "us-q") return;
      Object.assign(sessions, { query: /** @type {HTMLInputElement} */ (target).value, limit: ROWS });
      render();
    },
  };
}
