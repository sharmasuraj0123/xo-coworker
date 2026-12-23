// @ts-check

import { createScope } from "../../core/kernel/scope.js";
import { createStopReceipt } from "./stop-receipt.js";

/** @import { Run, TurnStop } from "./stop-types.d.ts" */

/** @param {import("./stop-types.d.ts").StopDeps} options */
export function createConversationStops({ world, Kit, PROJ, announce, schedule, chatOf, pendingStops, heraldShow, dismissStops, inUse, running, workingRuns }) {
  /** @type {Map<string, TurnStop>} */
  const stops = new Map();
  const scope = createScope();
  scope.effect(() => () => stops.clear());
  const receipt = createStopReceipt({ heraldShow, announce, inUse });
  /** @param {string | null | undefined} session */
  const isStopping = (session) => !!session && stops.has(session);
  /** @param {Run} run */
  function stopLive(run, { interrupt = false, runs = 0 } = {}) {
    if (scope.signal.aborted || isStopping(run.session)) return;
    const what = run.kind === "thread" ? run.t.title : run.kind === "chat" ? "This chat" : run.conv === "ws" ? "The coordinator" : `${PROJ(chatOf(run.conv))} coordinator`;
    // Stop acts at once: no undo window, the stop goes out on the click
    const token = { session: run.session, turn: world.act.turnOf(run.session), what, interrupt, until: Date.now(), cancelled: false, sent: true };
    stops.set(run.session, token);
    const also = runs ? ` and its ${runs} sub-agent${runs === 1 ? "" : "s"}` : "";
    announce(interrupt ? `Interrupting ${what}${also}, so it reads your message next.` : `Stopping ${what}.`);
    schedule();
    new Promise((sent) => sent(world.act.stop(token.session))).then(
      (r) => { if (!scope.signal.aborted) receipt.sent(what, interrupt, r?.stopped === false); },
      (err) => { if (!scope.signal.aborted) receipt.failed(what, interrupt, err, () => stopLive(run, { interrupt, runs })); },
    ).finally(() => {
      if (stops.get(token.session) === token) stops.delete(token.session);
      if (!scope.signal.aborted) schedule();
    });
  }
  // A single Undo covers the run stops that are still pending; a turn's Stop has no window.
  function stopsHerald() {
    const all = pendingStops.pending();
    if (!all.length) { dismissStops(); return; }
    const last = Math.max(...all.map((x) => x.until));
    const undo = () => {
      for (const j of all) pendingStops.remove(j);
      announce(all.length > 1 ? "Not stopped. They keep working." : "Not stopped. It keeps working.");
      schedule();
    };
    heraldShow({
      kind: "halt", tag: "stops", text: "Stopping",
      sub: all.map((x) => x.what).join(", "), back: receipt.focusTargets(false), undo, undoUntil: last, undoMs: Kit.COMMIT_MS,
    }, Math.max(300, last - Date.now()));
  }

  /** @param {string} [view] */
  function stopRun(view) {
    const run = running(view);
    if (run) stopLive(run);
  }
  /** @param {string} [view] */
  function interruptRun(view) {
    const run = running(view);
    if (run && run.kind === "thread") stopLive(run, { interrupt: true, runs: workingRuns(run.t) });
    else if (run && run.kind === "chat") stopLive(run, { interrupt: true });
  }

  return { stopsHerald, stopRun, interruptRun, isStopping, dispose: scope.dispose };
}
