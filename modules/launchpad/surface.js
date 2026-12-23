// @ts-check

/** @typedef {ReturnType<typeof createLaunchpadSurface>} LaunchpadSurface */
import { requireHtml } from "../../core/platform/dom.js";
import { heldShort } from "../../core/services/world/held.js";
import { createLaunchpad } from "./launchpad.js";
import { createLpApi } from "./client.js";
import { createLpWindow } from "./window.js";
import { createLpPage } from "./page.js";
import { createLaunchpadHerald } from "./herald.js";

/** @param {import("./surface-types").LaunchpadHost} host */
function createLaunchpadSurface({ world, isBusy, isHeld, PROJ, projectIcon, projects, go, announce, schedule, notices }) {
  /** @param {string | null | undefined} v */
  const lpProject = (v) => v?.startsWith("p:") ? v.slice(2) : v?.startsWith("t:") ? world.thread(v.slice(2))?.project ?? null : null;
  /** @param {string} p @param {string | null} [id] */
  function lpThread(p, id) {
    const t = id ? world.thread(id) : world.state.threads.find((row) =>
      row.project === p && /^deploy to launchpad/i.test(row.title) && row.state !== "resolved");
    if (!t || t.project !== p) return null;
    return { thread: t.id, title: t.title, since: t.createdAt, busy: isBusy(t), held: isHeld(t) ? heldShort(t.held) : null,
      done: t.state === "done" || t.state === "resolved" };
  }
  const LP = createLaunchpad({
    api: createLpApi(), projectOf: lpProject, nameOf: (p) => PROJ(p), findThread: lpThread,
    go: (v) => { LW.close(); go(v); }, announce, onChange: schedule,
    ...createLaunchpadHerald(notices),
  });
  const LW = createLpWindow({ launch: LP, projectOf: lpProject, nameOf: PROJ,
    iconOf: (p) => p ? projectIcon(p) : "", allApps: () => go("launchpad"), onChange: schedule });
  const LPP = createLpPage({ el: requireHtml("#lpp"), launch: LP, projects: () => projects().map((p) => p.id), iconOf: projectIcon,
    open: (v, from) => LW.open(v, from),
    press: (name) => LW.press(name) });
  return { LP, LW, LPP, lpProject, dispose() { LPP.dispose(); LW.dispose(); } };
}

/** @type {import("../../core/kernel/types").ModuleDef} */
export const launchpadModule = {
  manifest: { id: "xo.launchpad", version: "1.0.0", kernel: "^1.1.0", core: true,
    needs: ["world", "threadPresentation", "placeContext", "projectIcons", "navigation", "announce", "notices", "currentView"],
    contributes: ["page:launchpad", "workspace.paint:launchpad"], provides: ["launchpad"] },
  activate(ctx) {
    const { isBusy, isHeld } = ctx.use("threadPresentation"), { PROJ, projects } = ctx.use("placeContext");
    const surface = createLaunchpadSurface({
      world: ctx.use("world"), projectIcon: ctx.use("projectIcons").projectIcon, go: ctx.use("navigation").go,
      announce: ctx.use("announce"), notices: ctx.use("notices"), schedule: () => ctx.invalidate("workspace"),
      isBusy, isHeld, PROJ, projects,
    });
    ctx.effect(() => surface.dispose);
    ctx.contribute("page", { id: "launchpad", render: () => surface.LPP.render() });
    ctx.contribute("workspace.paint", { id: "launchpad", order: 80, paint: () => surface.LW.sync() });
    // Deploy, in a thread's or a project's header, opens its window over the app and closes it again
    ctx.listen(document, "click", ({ target }) => {
      const button = target instanceof Element ? target.closest("[data-lp-open]") : null;
      if (!(button instanceof HTMLElement)) return;
      if (surface.LW.isOpen) surface.LW.close();
      else surface.LW.open(ctx.use("currentView")(), button);
    });
    ctx.provide("launchpad", surface);
  },
};
