// @ts-check
import { createMade } from "./made.js";
import { madeSection } from "./section.js";
import { createArtifactsTab } from "./panel-tab.js";

/** @type {import("../../core/kernel/types").ModuleDef} */
export const artifactsModule = {
  manifest: {
    id: "xo.artifacts", version: "1.0.0", kernel: "^1.1.0",
    needs: ["world", "announce", "projectName", "navigation", "homeSkeleton", "placeContext"], optional: ["notices", "noticeLine"],
    provides: ["artifactCatalog"],
    contributes: ["home.section:hm-made", "page:artifacts", "search.provider:artifacts", "panel.frame:artifacts", "panel.tab:artifacts"],
  },
  activate(ctx) {
    const made = createMade({
      ...ctx.use("homeSkeleton"), scope: ctx, world: ctx.use("world"), PROJ: ctx.use("projectName"),
      announce: ctx.use("announce"), notify: ctx.optional("notices")?.show ?? null,
      canUndo: () => (ctx.optional("noticeLine")?.heraldBox()?.getClientRects().length ?? 0) > 0,
      go: ctx.use("navigation").go, schedule: () => ctx.invalidate("workspace"),
      VW: { open: (file, from) => ctx.emit("app:open-file", { file, from }) },
    });
    ctx.contribute("home.section", madeSection(made));
    ctx.provide("artifactCatalog", { latestOf: made.latestOf });
    ctx.contribute("page", { id: "artifacts", ...made.artifacts });
    const place = ctx.use("placeContext");
    /** The Workspace's tab shows the whole Space's artifacts: its own chat's and every project's. @param {string} v */
    const projectOf = (v) => (place.convProject(v) === "workspace" ? null : place.convProject(v));
    ctx.contribute("panel.frame", createArtifactsTab({
      madeOf: made.madeOf, projectOf, threadOf: (v) => place.convThread(v)?.id ?? null,
      previews: made.previews, announce: ctx.use("announce"),
    }));
    ctx.contribute("panel.tab", { id: "artifacts", label: "Artifacts", icon: "artifacts", order: 30 });
    ctx.contribute("search.provider", {
      id: "artifacts", items: made.jumpItems,
      pick: (/** @type {ReturnType<typeof made.jumpItems>[number]} */ item) => item.run(),
    });
  },
};
