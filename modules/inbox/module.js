// @ts-check

import { requestFailureMessage } from "../../core/services/notices/failures.js";
import { inboxApis as apis } from "./apis.js";
import { badgeCount } from "./model.js";
import { createInboxPage } from "./page.js";
import { createInboxStore } from "./store.js";

/** @import { ModuleDef } from "../../core/kernel/types" */

/** @type {ModuleDef} */
export const inboxModule = {
  manifest: {
    id: "xo.inbox", version: "1.0.0", kernel: "^1.1.0",
    needs: ["announce", "navigation", "currentView", "composer"],
    optional: ["createProject"],
    contributes: ["page:inbox"],
  },
  activate(ctx) {
    const announce = ctx.use("announce"), { go } = ctx.use("navigation"), view = ctx.use("currentView");
    const { insertText } = ctx.use("composer");
    const store = createInboxStore({ api: apis, signal: ctx.signal, announce, failure: requestFailureMessage });
    const page = createInboxPage({
      store,
      startThread(project, ask) {
        const destination = "p:" + project;
        if (view() !== destination) go(destination);
        ctx.frame(() => {
          insertText(ask);
          announce("The ask is in the message box. Send it to start a thread.");
        });
      },
      addProject() { ctx.optional("createProject")?.open(); },
    });
    // the sidebar's Inbox count adds these to your decisions
    const count = () => badgeCount(store.entries("open"));
    ctx.contribute("page", { id: "inbox", mount: page.mount, render: page.render, count });
    let shown = -1;
    ctx.effect(() => store.watch(() => {
      const n = count();
      if (n === shown) return;
      shown = n;
      ctx.invalidate("workspace");
    }));
    void store.readBadge();
    ctx.listen(document, "visibilitychange", () => { if (!document.hidden) void store.readBadge(); });
  },
};
