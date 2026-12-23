// @ts-check
import { api } from "../../core/platform/api.js";
import { createGhPage } from "./page.js";

/** @type {import("../../core/kernel/types").ModuleDef} */
export const githubModule = {
  manifest: { id: "xo.github", version: "1.0.0", kernel: "^1.1.0",
    needs: ["stage", "currentView", "placeContext", "announce", "navigation", "composer"],
    contributes: ["panel.page:github", "panel.page:ghitem", "panel.tab:github"] },
  activate(ctx) {
    const stage = ctx.use("stage"), view = ctx.use("currentView"), announce = ctx.use("announce");
    const { atOf } = ctx.use("placeContext"), { go } = ctx.use("navigation");
    const { insertText } = ctx.use("composer");
    const page = createGhPage({
      api, view, announce, projectOf: (v) => atOf(v).project ?? "",
      stage: {
        show: stage.show, get pageShown() { return stage.pageShown; },
        page(id, entry) { ctx.contribute("panel.page", { id, ...entry }); },
      },
      work(project, item) {
        const destination = "p:" + project;
        if (view() !== destination) go(destination);
        const what = item.kind === "pr" ? "Review pull request #" : "Work on issue #";
        ctx.frame(() => {
          insertText(`${what}${item.number}, “${item.title}”: ${item.url}`);
          announce("The ask is in the message box. Send it to start a thread.");
        });
      },
    });
    ctx.effect(() => page.dispose);
    /** A project with a GitHub remote has the GitHub tool: read once per project, offered once known. @type {Map<string, boolean>} */
    const remote = new Map();
    /** @param {string | undefined} project */
    function hasRemote(project) {
      if (!project || project === "workspace") return false;
      if (!remote.has(project)) {
        remote.set(project, false);
        page.has(project).then((yes) => {
          if (ctx.signal.aborted || !yes) return;
          remote.set(project, true);
          ctx.invalidate("workspace");
        }, () => {});
      }
      return !!remote.get(project);
    }
    ctx.contribute("panel.tab", {
      id: "github", label: "GitHub", icon: "github", order: 70, tool: true, page: "github",
      when: (at) => hasRemote(typeof at.project === "string" ? at.project : undefined),
      open: () => { page.show(); },
    });
    ctx.invalidate("workspace");
  },
};
