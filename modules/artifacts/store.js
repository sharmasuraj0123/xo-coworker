// @ts-check

import { read, write } from "../../core/platform/storage.js";
import { createMadeReads } from "./made-reads.js";
import { madeFromServer, madeItems } from "./model.js";
import { createMadePins } from "./pins.js";
import { requestFailureMessage } from "../../core/services/notices/failures.js";

/** @import {Made, MadeThread} from "./types" */
/** @import {MadeStoreOptions} from "./read-types.d.ts" */

const PINS = "xo-made-pins";
/** How long a removal can be undone before it is saved. */
const UNDO_MS = 6000;

/** @param {string} raw */
function parsePins(raw) {
  const value = /** @type {unknown} */ (JSON.parse(raw));
  return Array.isArray(value) ? value.filter((entry) => typeof entry === "string") : [];
}

/** @param {MadeStoreOptions} options */
export function createMadeStore(options) {
  const { world, api, scope, schedule, announce, notify = null, canUndo = () => true, leaving = () => {}, undoMs = UNDO_MS } = options;
  const pins = new Set(read(PINS, parsePins, []));
  const reads = createMadeReads(api.made, scope.signal, schedule, schedule);
  const toggleRemotePin = createMadePins(api.pinMade, reads.setPin, scope.signal, (message) => {
    announce(message);
    schedule();
  });
  // every chat's, the Workspace chat's too: its threads can hand things over like a project's
  const projectsMade = () => (world.state.projects || []).filter(Boolean);
  let settled = false;
  let pinsVersion = 0;
  /** Removals waiting out their Undo on their own card. @type {Map<string, {until: number, undo(): void}>} */
  const undos = new Map();
  let undosVersion = 0;

  /** @param {string | null} pid */
  function madePending(pid) {
    const projects = pid ? [world.project(pid)] : projectsMade();
    let pending = false;
    for (const project of projects) {
      if (project?.chatId && reads.pending(reads.newest(project.chatId))) pending = true;
    }
    if (!pid && !pending && projects.length) settled = true;
    return pending && !(settled && !pid);
  }

  /** @param {boolean} [retry] */
  function olderPages(retry = false) {
    let started = false;
    for (const project of projectsMade()) {
      if (project.chatId && reads.older(project.chatId, retry)) started = true;
    }
    return started;
  }

  /** @type {MadeThread[] | null} */
  let titlesOf = null;
  /** @type {Map<string, string>} */
  let titles = new Map();
  /** @type {Map<string, {key: string, source?: symbol, titles: Map<string, string>, threads: MadeThread[], items: Made[]}>} */
  const memo = new Map();
  /** @type {{parts: Made[][], items: Made[]}} */
  let allMemo = { parts: [], items: [] };

  /** @param {string} pid */
  function madeIn(pid) {
    const chat = world.project(pid)?.chatId;
    const entry = chat ? reads.newest(chat) : null;
    const kept = entry && !entry.off ? entry.rows : null;
    const rows = kept && entry?.hidden.size ? kept.filter((row) => !entry.hidden.has(row.id)) : kept;
    const threads = world.state.threads;
    if (titlesOf !== threads) {
      titlesOf = threads;
      titles = new Map(threads.map((thread) => [thread.id, thread.title || ""]));
    }
    const key = rows ? `s|${entry?.version}|${kept?.length}|${undosVersion}` : `f|${pinsVersion}`;
    const previous = memo.get(pid);
    const source = entry?.key;
    if (previous?.key === key && previous.source === source && previous.titles === titles) {
      if (rows || previous.threads === threads) return previous.items;
    }
    const items = rows
      ? madeFromServer(rows, { project: pid, threadTitle: (id) => titles.get(id) || "" })
        .map((item) => ({ ...item, chat, ...(undos.has(item.key) ? { removing: undos.get(item.key)?.until } : {}) }))
      : madeItems(threads.filter((thread) => thread.project === pid), { pins });
    memo.set(pid, { key, source, titles, threads, items });
    return items;
  }

  /** @param {string | null} pid */
  function madeOf(pid) {
    if (pid) return madeIn(pid);
    const parts = projectsMade().map((project) => madeIn(project.id));
    if (parts.length === allMemo.parts.length && parts.every((items, index) => items === allMemo.parts[index])) return allMemo.items;
    allMemo = { parts, items: parts.flat().sort((a, b) => b.at - a.at) };
    return allMemo.items;
  }

  /** @param {string} key */
  function togglePin(key) {
    if (scope.signal.aborted) return;
    const item = madeOf(null).find((entry) => entry.key === key);
    const on = item ? !item.pinned : !pins.has(key);
    if (item?.server && item.chat && item.id) {
      toggleRemotePin(item.chat, item.id, !!item.pinned);
    } else {
      if (on) pins.add(key); else pins.delete(key);
      pinsVersion++;
      write(PINS, JSON.stringify([...pins]));
    }
    announce(on ? "Pinned" : "Unpinned");
    schedule();
  }

  /** Take a Space item off the list (never its file) once its Undo, on the notice line or its own card, has passed. @param {string} key */
  function remove(key) {
    const item = madeOf(null).find((entry) => entry.key === key);
    if (scope.signal.aborted || !item?.server || !item.chat || !item.id || undos.has(key)) return Promise.resolve();
    const { chat, id } = item;
    const save = async () => {
      try {
        await api.removeMade(chat, id);
      } catch (error) {
        if (scope.signal.aborted) return;
        if (error instanceof Error && "code" in error && error.code === "made_not_found") return; // already off the list
        reads.hide(chat, id, false);
        announce(`Couldn't remove it: ${requestFailureMessage(error, "Couldn't remove it.")}`);
        schedule();
      }
    };
    const inLine = !!notify && canUndo();
    const settle = (/** @type {boolean} */ on) => { if (undos.delete(key)) undosVersion++; reads.hide(chat, id, on); schedule(); };
    if (!undoMs) { settle(true); announce("Removed from Artifacts"); return save(); }
    if (inLine) settle(true);
    return new Promise((resolve) => {
      const until = Date.now() + undoMs;
      const cancel = scope.timeout(() => { if (!inLine) leaving(key); settle(true); resolve(save()); }, undoMs);
      const undo = () => { cancel(); resolve(undefined); settle(false); announce("Back in Artifacts"); };
      const sub = item.kind === "link" ? "Only the list entry: the link itself still works"
        : "Only the list entry: the file stays where it is";
      if (inLine) notify?.({ kind: "done", text: "Removed from Artifacts", sub, ownFocus: true, undoUntil: until, undo }, undoMs);
      else {
        undos.set(key, { until, undo }); undosVersion++;
        announce(`Removed from Artifacts. ${sub}. Undo is on its card.`); schedule();
      }
    });
  }

  /** The Undo on a removed item's own card. @param {string} key */
  const undoRemove = (key) => undos.get(key)?.undo();

  /** @param {"reading" | "retry"} state */
  const hasOlder = (state) => projectsMade().some((project) => project.chatId && reads.olderStatus(project.chatId) === state);

  return {
    madeOf, madePending, olderPages, projectsMade, togglePin, remove, undoRemove,
    olderLeft: () => hasOlder("reading"),
    olderFailed: () => hasOlder("retry"),
  };
}
