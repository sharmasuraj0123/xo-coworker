// @ts-check
import { CONNECTING } from "../../core/services/world/conn.js";

/** How long a reload connects quietly (a spinner on Send, the line's usual words) before it says "Connecting to XO…". */
const CONNECT_QUIET_MS = 5000;

/** @param {{ timeout: (fn: () => void, ms: number) => unknown, onLapse: () => void, now?: () => number }} deps */
export function createConnectWait({ timeout, onLapse, now = () => performance.now() }) {
  /** @type {number | null} */
  let since = null;
  /** Whether this block is the first moments of connecting, which the line doesn't announce. @param {string | null} block */
  function hushed(block) {
    if (block !== CONNECTING) return false;
    if (since === null) { since = now(); timeout(onLapse, CONNECT_QUIET_MS); }
    return now() - since < CONNECT_QUIET_MS;
  }
  return { hushed };
}
