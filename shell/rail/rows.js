// @ts-check
import { requireHtml, findHtml } from "../../core/platform/dom.js";
import { esc } from "../../core/platform/util.js";
import { heldShort, heldWords, soonestHeld } from "../../core/services/world/held.js";
import { EASE, MOVE, RM, still } from "../../core/ui/motion.js";
import { reconcile, redraw } from "../../core/ui/redraw.js";
import { createCalmOrder } from "../sideorder.js";

/** @import { Hold, SideNeed, SideRowsDeps } from "./rows-types.d.ts" */

/** @import { Lifetime } from "../../core/kernel/types" */

/** @template {SideNeed} N @param {Pick<Lifetime, "listen" | "timeout">} scope @param {SideRowsDeps<N>} deps */
export function createSideRows(scope, deps) {
  const { view, world, D, projects, convThread, isBusy, isHeld, askShort, projectIcon, projectTint, folded, pageCount } = deps;
  const SIDE_CALM = Object.assign(createCalmOrder(), { over: false, pending: false });
  let cancelReorder = () => {}, cancelSettle = () => {};
  /** @type {Map<string, { n: number, until: number }>} */
  const washes = new Map();
  /** @type {Map<string, number>} */
  let previousNeeds = new Map();
  let signature = "", ready = false, inboxCount = -1;
  let wsLive = /** @type {string | null} */ (null);
  let ordered = false, settlingStartup = false;
  const side = requireHtml("#side");
  const railHeld = () => SIDE_CALM.over || (side.matches(":focus-within") && !!document.activeElement?.matches(":focus-visible"));

  function settleOrder() {
    cancelSettle();
    cancelSettle = scope.timeout(() => {
      if (railHeld()) return;
      settlingStartup = false;
      sideRender(D.needItems());
    }, 800);
  }
  /** @param {N[]} mine @param {string} current */
  function renderNavigation(mine, current) {
    // the Inbox holds your decisions and what came from outside your threads: one count for both
    const n = mine.length + pageCount("inbox");
    if (inboxCount !== n) {
      redraw(findHtml("#inbox-n"), n ? `<span class="nv-dot" aria-hidden="true"></span>${n}` : "");
      requireHtml("#nv-inbox", "button").setAttribute("aria-label", n ? `Inbox, ${n} need you` : "Inbox, nothing needs you");
      inboxCount = n;
    }
    // the Workspace's coordinator asking or working lights its dot
    const asking = mine.some((x) => x.t.host && x.t.project === "workspace");
    const live = asking ? "waiting" : world.act.coordinatorBusy("workspace") ? "working" : "";
    if (wsLive !== live) {
      const ws = requireHtml("#nv-ws", "button");
      requireHtml("#ws-live").className = live ? `nr-live is-${live}` : "nr-live";
      if (live) ws.setAttribute("aria-label", `Workspace, ${live === "waiting" ? "it needs you" : "it is working"}`);
      else ws.removeAttribute("aria-label");
      wsLive = live;
    }
    requireHtml("#nv-ws", "button").classList.toggle("is-on", current === "ws");
    requireHtml("#nv-inbox", "button").classList.toggle("is-on", current === "inbox");
    requireHtml("#nv-arts", "button").classList.toggle("is-on", current === "artifacts");
    requireHtml("#nv-lp", "button").classList.toggle("is-on", current === "launchpad");
    requireHtml("#nv-auto", "button").classList.toggle("is-on", current === "automations");
    // (aria-current="page": an empty aria-current, as toggleAttribute writes it, reads as false)
    for (const id of ["nv-ws", "nv-inbox", "nv-arts", "nv-auto", "nv-lp"]) {
      const b = requireHtml("#" + id, "button");
      if (b.classList.contains("is-on")) b.setAttribute("aria-current", "page");
      else b.removeAttribute("aria-current");
    }
    requireHtml("#nv-more", "button").classList.toggle("is-on", !!findHtml("#side .nav .nrow.is-on[hidden]"));
  }

  /** @param {N[]} needs */
  const sideRender = (needs) => {
    const current = view();
    const { loaded } = world.state;
    const mine = needs.filter((x) => x.admitted && !x.later);
    if (loaded) renderNavigation(mine, current);
    const threads = loaded ? world.state.threads : [];
    const now = Date.now();
    const rows = projects().map((p) => {
      const on = current === "p:" + p.id || convThread(current)?.project === p.id;
      const asks = mine.filter((x) => x.t.project === p.id);
      const lead = asks.find((x) => x.group !== "stopped" && x.risk !== "destructive") || asks[0];
      const nBusy = threads.filter((t) => t.project === p.id && (t.state === "resolved" ? t.busy === true : isBusy(t))).length;
      const coordBusy = loaded && !!world.act.coordinatorBusy(p.id);
      const busy = nBusy > 0 || coordBusy;
      const needsMe = asks.length > 0;
      const working = busy && !needsMe;
      const held = loaded && !busy && !needsMe ? soonestHeld(/** @type {Hold[]} */ ([...threads.filter((t) => t.project === p.id && isHeld(t)).map((t) => t.held), world.act.coordinatorHeld && world.act.coordinatorHeld(p.id)])) : null;
      const label = needsMe ? askShort(lead) : working ? (nBusy > 1 ? `${nBusy} threads working` : nBusy ? "Working" : "Coordinator working") : held ? heldShort(held) : "";
      const kind = needsMe ? (lead.risk === "destructive" || lead.group === "stopped" ? "red" : "amber") : "";
      const was = previousNeeds.get(p.id) || 0;
      if (asks.length > was && ready && !RM.matches) washes.set(p.id, { n: (washes.get(p.id)?.n || 0) + 1, until: now + 2600 });
      const w = washes.get(p.id);
      const washing = w && w.until > now;
      return { key: p.id, html:
        `<button type="button" class="prow${needsMe ? ` needs k-${kind}` : working ? " busy" : ""}${on ? " is-on" : ""}${washing ? " wash" : ""}" data-go="p:${esc(p.id)}" data-w="${washing ? w.n : 0}"${on ? ' aria-current="page"' : ""} aria-label="${esc(p.name)}${needsMe ? `. ${asks.length} need${asks.length === 1 ? "s" : ""} you: ${esc(label)}` : busy ? ". Working" : held ? `. ${esc(heldWords(held))}` : ""}"${folded() ? ` title="${esc(p.name)}${needsMe ? ` · ${asks.length} need${asks.length === 1 ? "s" : ""} you` : busy ? " · Working" : ""}"` : ""}>` +
        `<span class="pr-ic" data-tint="${projectTint(p.id)}" aria-hidden="true">` +
        `${working ? '<span class="pr-orbit"></span>' : ""}${projectIcon(p.id)}${busy && needsMe ? `<i class="pr-busy"></i>` : ""}</span>` +
        `<span class="pr-main"><span class="pr-l1"><span class="pr-name">${esc(p.name)}</span>${needsMe ? `<span class="pr-w" aria-hidden="true"><i class="pr-d"></i>${asks.length}</span>` : ""}</span>` +
        (label ? `<span class="pr-t">${esc(label)}</span>` : "") + `</span></button>`, active: busy || needsMe, urgent: needsMe };
    });
    const box = requireHtml("#projects");
    const hydrating = loaded && !ready && box.childElementCount > 0;
    // The initial priority sort must give anyone using the early rows time to finish.
    settlingStartup ||= hydrating;
    box.toggleAttribute("data-settling-startup", settlingStartup);
    const held = settlingStartup || railHeld();
    const calm = SIDE_CALM.order(rows.map((r) => ({ id: r.key, active: r.active, urgent: r.urgent })), now, { first: !ordered, held });
    SIDE_CALM.pending = calm.pending;
    if (loaded && !calm.pending) ordered = true;
    if (hydrating) settleOrder();
    cancelReorder();
    if (calm.next != null) cancelReorder = scope.timeout(() => sideRender(D.needItems()), calm.next + 50);
    const up = new Set(calm.top);
    const items = [...rows.filter((r) => up.has(r.key)), ...(up.size && up.size < rows.length ? [{ key: "pr-sep", html: `<div class="pr-sep" aria-hidden="true"></div>` }] : []), ...rows.filter((r) => !up.has(r.key))];
    const sig = items.map((r) => r.key).join();
    const from = ready && sig !== signature && !still() ? new Map([.../** @type {HTMLCollectionOf<HTMLElement>} */ (box.children)].map((el) => [el, el.getBoundingClientRect().top])) : null;
    previousNeeds = new Map(projects().map((p) => [p.id, mine.filter((x) => x.t.project === p.id).length]));
    // a row that changes (where you are, a count) is updated in place: its lines stay, so nothing replays its entrance
    reconcile(box, items, { quiet: !ready });
    signature = sig;
    if (from) for (const [el, y] of from) { const dy = el.isConnected ? y - el.getBoundingClientRect().top : 0; if (Math.abs(dy) > 0.5) el.animate([{ transform: `translateY(${dy}px)` }, { transform: "none" }], { duration: MOVE, easing: EASE }); }
    ready = loaded;
  };
  {
    const settle = () => {
      if (settlingStartup || SIDE_CALM.pending) settleOrder();
    };
    scope.listen(side, "pointerenter", () => { SIDE_CALM.over = true; });
    scope.listen(side, "pointerleave", () => { SIDE_CALM.over = false; settle(); });
    scope.listen(side, "focusout", (event) => {
      const next = /** @type {FocusEvent} */ (event).relatedTarget;
      if (!(next instanceof Node) || !side.contains(next)) settle();
    });
  }
  return sideRender;
}
