// @ts-check
import { nameWith } from "../core/services/comms.js";
import { findHtml } from "../core/platform/dom.js";

/** A page's scroller, by view. @type {Record<string, string>} */
export const PAGE_OF = { inbox: "#inbox", artifacts: "#arts", launchpad: "#lpp", automations: "#auto" };
/** Each view's page entries and their hosts: the Inbox opens with your decisions. @type {Record<string, [string, string][]>} */
const PAGE_PARTS = { inbox: [["home", "#home"], ["inbox", "#ib-list"]] };
/** @param {string} view @returns {[string, string][]} */
export const pageParts = (view) => PAGE_PARTS[view] ?? (PAGE_OF[view] ? [[view, PAGE_OF[view]]] : []);
/** @type {Record<string, string>} */
export const PAGE_NAME = { inbox: "Inbox", ws: "Workspace", chats: "Chats", artifacts: "Artifacts", launchpad: "Launchpad",
  automations: "Automations" };
/** @param {string} view */
export const pageEl = (view) => PAGE_OF[view] ? findHtml(PAGE_OF[view]) : null;
/** @param {string} view */
export const panelPlace = (view) => /^(?:ws$|chats$|[ptc]:)/.test(view);
/** @param {string} view */
export const sessionOf = (view) => view === "home" ? "ws" : view;
/** @param {string} chat */
export const convOfChat = (chat) => chat === "workspace" ? "ws" : "p:" + chat;

/** @param {import("../core/kernel/types").Services["world"]} world */
export function createPlaceContext(world) {
  /** @param {string | null | undefined} id */
  function PROJ(id) {
    if (!id) return "";
    if (id === "workspace") return "Workspace";
    if (id === "@account") return "Your account";
    if (id === "@chats") return "Chats";
    return world.project(id)?.name || id;
  }
  const projects = () => world.state.projects.filter((p) => p.id !== "workspace");
  const threadsOf = (/** @type {string} */ pid) => world.state.threads.filter((t) => t.project === pid && t.state !== "resolved");

  const convThread = (/** @type {string} */ v) => v.startsWith("t:") ? world.thread(v.slice(2)) ?? null : null;

  const convProject = (/** @type {string} */ v) => {
    if (v === "ws" || v === "home") return "workspace";
    return v.startsWith("p:") ? v.slice(2) : convThread(v)?.project ?? null;
  };
  const doneToday = () => {
    const today = new Date().toDateString();
    return world.state.threads.filter((t) => t.state === "done" && new Date(t.lastAt).toDateString() === today);
  };
  const atOf = (/** @type {string} */ v) => {
    const t = convThread(v);
    return { view: v, project: t?.project ?? (v.startsWith("p:") ? v.slice(2) : undefined), thread: t?.id };
  };
  /** @param {string} view */
  function panelName(view) {
    const project = atOf(view).project;
    if (project && project !== "workspace") return PROJ(project);
    return project === "workspace" || view === "ws" ? "Workspace" : view === "chats" || view.startsWith("c:") ? "Chats" : "Your projects";
  }
  /** @param {() => string} activeView */
  function mountNames(activeView) {
    return nameWith({
      thread: (id) => world.thread(id)?.title || null,
      project: (chat) => world.state.projects.find((p) => p.chatId === chat)?.name || null,
      here() { const project = atOf(activeView()).project; return project ? PROJ(project) : null; },
    });
  }
  return { PROJ, projects, threadsOf, convThread, convProject, doneToday, atOf, panelName, mountNames };
}
