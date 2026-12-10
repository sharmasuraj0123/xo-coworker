// @ts-check

// What the Inbox shows: xo-space's items without the noise, plus broken connectors and failing command jobs, in two groups.

import { DAY_MS, toMs } from "../../core/platform/time.js";

/** @import { Action, ConnectorReads, Entry, Filter, Group, InboxItem, JobReads, Source } from "./types" */

/** @import { ScheduleResult, ScheduleRun, AgentFire, AgentRun } from "../../core/platform/schedule-response-types" */

/** Threads and Home already show what agents did; the Inbox is what came from outside. */
const NOISE = new Set(["timeline", "todos"]);
/** Worth knowing leaves the Open view after a week, Needs you only once you act. */
const KEEP_KNOWING_MS = 7 * DAY_MS;
/** How a command run fails, in xo-space's words. */
const FAILED = new Set(["failed", "lost", "timed_out", "missing_binary", "error"]);
/** A connected app's account that has to be signed in again. */
const SIGNED_OUT = new Set(["FAILED", "EXPIRED", "INACTIVE"]);

const ICON = /** @type {Record<Source, string>} */ ({
  sharing: "share", github: "github", apps: "plug", automations: "terminal", other: "inbox",
});

/** @param {InboxItem} item */
export const isNoise = (item) => NOISE.has(item.source);

/** @param {string} text */
const firstLine = (text) => text.split("\n").map((line) => line.trim()).find(Boolean) ?? "";

/** @param {InboxItem} item @param {Group} group @param {Source} source @param {Action | null} action @param {string[]} detail */
function entryOf(item, group, source, action, detail) {
  return { id: item.id, stored: true, at: toMs(item.ts), source, icon: ICON[source], title: item.title,
    detail: detail.filter(Boolean), quote: firstLine(item.body), group, action, done: item.status === "done", url: webUrl(item.url) };
}

/** Only a web address opens from a row. @param {string | null | undefined} url */
const webUrl = (url) => (/^https?:\/\//i.test(url ?? "") ? String(url) : "");

/** @param {InboxItem} item @returns {Action | null} */
const opens = (item) => item.url ? { kind: "open", url: item.url } : null;

/** @param {InboxItem} item */
function sharingEntry(item) {
  const where = ["Sharing", item.project_id ?? ""], kind = item.kind.slice("sharing.".length);
  if (kind === "fetched" && item.project_id) return entryOf(item, "need", "sharing", { kind: "apply", project: item.project_id }, where);
  if (kind === "shared_with_you") return entryOf(item, "need", "sharing", { kind: "add" }, where);
  if (kind === "error") return entryOf(item, "need", "sharing", { kind: "check" }, where);
  return entryOf(item, "know", "sharing", null, where);
}

/** The ask a new thread starts from, as the GitHub panel words it. @param {InboxItem} item */
function issueAsk(item) {
  const m = /^Issue #(\d+) in [^:]+: (.*)$/.exec(item.title);
  const what = m ? `Work on issue #${m[1]}, “${m[2]}”` : item.title;
  return item.url ? `${what}: ${item.url}` : what;
}

/** @param {InboxItem} item */
function issueEntry(item) {
  const where = ["GitHub", item.project_id ?? ""];
  if (item.kind === "issue.open" && item.project_id) {
    return entryOf(item, "need", "github", { kind: "thread", project: item.project_id, ask: issueAsk(item) }, where);
  }
  return entryOf(item, "know", "github", opens(item), where);
}

/** @param {InboxItem} item @param {(toolkit: string) => string} appName */
function connectionEntry(item, appName) {
  const toolkit = item.kind.split(".")[0] ?? "";
  return entryOf(item, "know", "apps", opens(item), [appName(toolkit)]);
}

/** One of xo-space's items as the Inbox shows it. @param {InboxItem} item @param {(toolkit: string) => string} appName */
export function itemEntry(item, appName) {
  if (item.source === "sharing") return sharingEntry(item);
  if (item.source === "issues") return issueEntry(item);
  if (item.source === "connections") return connectionEntry(item, appName);
  return entryOf(item, "know", "other", opens(item), []);
}

/** @param {string} id @param {Source} source @param {string} title @param {string[]} detail @param {string} quote @returns {Entry} */
const reconnect = (id, source, title, detail, quote) => ({ id: `connector:${id}`, stored: false, at: NaN, source, icon: ICON[source],
  title, detail, quote, group: "need", action: { kind: "reconnect" }, done: false, url: "" });

/** A connector that was set up and now needs signing in again. @param {ConnectorReads} reads @returns {Entry[]} */
export function brokenConnectors(reads) {
  /** @type {Entry[]} */
  const out = [];
  const gh = reads.github;
  if (gh && (gh.valid === false || (gh.status !== "connected" && !!gh.auth_method))) {
    const why = gh.status !== "connected" ? gh.error ?? "" : "";
    out.push(reconnect("github", "github", "GitHub needs signing in again", ["Connectors", "Services"], why));
  }
  const vercel = reads.vercel;
  if (vercel && vercel.status === "needs_auth" && (vercel.auth_method || vercel.error)) {
    out.push(reconnect("vercel", "apps", "Vercel needs signing in again", ["Connectors", "Services"], vercel.error ?? ""));
  }
  for (const [kind, name] of /** @type {const} */ ([["gdrive", "Google Drive"], ["onedrive", "OneDrive"]])) {
    for (const remote of reads[kind]?.remotes ?? []) {
      const title = `${name} account “${remote.name}” isn't signed in`;
      if (!remote.complete) out.push(reconnect(`${kind}:${remote.name}`, "apps", title, ["Connectors", "Services"], ""));
    }
  }
  for (const app of reads.apps?.toolkits ?? []) {
    if (app.connected_account_id && app.workspace_enabled && SIGNED_OUT.has(app.status.toUpperCase())) {
      out.push(reconnect(`app:${app.id}`, "apps", `${app.display_name} needs signing in again`, ["Connectors", "Apps you use"], ""));
    }
  }
  return out;
}

/** @param {ScheduleResult | ScheduleRun | AgentFire | AgentRun | null | undefined} run */
const failed = (run) => !!run && FAILED.has(run.status ?? "");

/** @param {ScheduleResult | ScheduleRun | AgentFire | AgentRun} run */
const runAt = (run) => toMs("ts" in run ? run.ts : "finished_at" in run ? run.finished_at : "at" in run ? run.at : run.fire_at);

/** How many runs in a row failed, newest first. @param {(ScheduleRun | AgentRun | ScheduleResult | AgentFire)[]} history */
function streakOf(history) {
  const ok = history.findIndex((run) => !failed(run));
  return Math.max(1, ok === -1 ? history.length : ok);
}

/** @param {number} n */
const failedWords = (n) => n === 1 ? "failed" : n === 2 ? "failed twice in a row" : `failed ${n} times in a row`;

/** A failed command job, no action (Automations lists agents): twice in a row needs you. @param {JobReads} reads @returns {Entry[]} */
export function failingJobs({ jobs, runs }) {
  /** @type {Entry[]} */
  const out = [];
  for (const job of jobs) {
    const last = job.last_result;
    if (job.kind === "agent" || !job.enabled || job.running || !last || !failed(last)) continue;
    const streak = streakOf(runs.get(job.id)?.runs ?? [last]);
    const said = ("reason" in last ? last.reason : "") || firstLine("output_tail" in last ? last.output_tail ?? "" : "");
    out.push({ id: `job:${job.id}`, stored: false, at: runAt(last), source: "automations", icon: ICON.automations,
      title: `${job.name} ${failedWords(streak)}`, detail: ["Automations", job.project_id ?? ""].filter(Boolean), quote: said ?? "",
      group: streak > 1 ? "need" : "know", action: null, done: false, url: "" });
  }
  return out;
}

/** @param {Entry} entry @param {Filter} filter */
const inFilter = (entry, filter) => filter === "all" || entry.source === filter;

/** What the Open view lists: Worth knowing goes after a week. @param {Entry[]} entries @param {number} now */
export const openEntries = (entries, now) => entries.filter((e) => !e.done
  && (e.group === "need" || !Number.isFinite(e.at) || now - e.at < KEEP_KNOWING_MS));

/** Newest first; what has no time of its own (a connector) leads. @param {Entry} a @param {Entry} b */
const newestFirst = (a, b) => (Number.isFinite(b.at) ? b.at : Infinity) - (Number.isFinite(a.at) ? a.at : Infinity);

/** @param {Entry[]} entries @param {Filter} filter @returns {Record<Group, Entry[]>} */
export function grouped(entries, filter) {
  const shown = entries.filter((e) => inFilter(e, filter)).sort(newestFirst);
  return { need: shown.filter((e) => e.group === "need"), know: shown.filter((e) => e.group === "know") };
}

/** Each filter's count over what the view lists. @param {Entry[]} entries @returns {Record<Filter, number>} */
export function sourceCounts(entries) {
  const counts = { all: entries.length, sharing: 0, github: 0, apps: 0, automations: 0 };
  for (const e of entries) if (e.source !== "other") counts[e.source] += 1;
  return counts;
}

/** The rail's badge: Needs you, open. @param {Entry[]} entries */
export const badgeCount = (entries) => entries.filter((e) => !e.done && e.group === "need").length;

/** Mark all done's ids: what Open lists under the filter, never the hidden noise. @param {Entry[]} entries @param {Filter} filter */
export const markable = (entries, filter) => entries.filter((e) => e.stored && !e.done && inFilter(e, filter)).map((e) => e.id);
