// @ts-check

import { createScope } from "../../kernel/scope.js";
import { copyText, COPY_REFUSED } from "../../platform/clipboard.js";
import { ICON } from "../icons/names.js";

const ACKNOWLEDGEMENT_MS = 1400;
/** What a code block's Copy says: at rest, and once it copied. @param {boolean} copied */
export const copyLabel = (copied) => (copied ? `${ICON.check}<span>Copied</span>` : `${ICON.copy}<span>Copy</span>`);

/** @param {(text: string, isCurrent: () => boolean) => void} announce */
export function createCodeCopy(announce) {
  const scope = createScope();
  /** @type {WeakMap<Element, {reset?: () => void}>} */
  const requests = new WeakMap();

  /** @param {Element} button */
  async function copy(button) {
    if (scope.signal.aborted) return;
    const current = { reset: requests.get(button)?.reset };
    requests.set(button, current);
    const isCurrent = () => !scope.signal.aborted && requests.get(button) === current;
    const text = button.closest(".md-code")?.querySelector("code")?.textContent ?? "";
    const copied = await copyText(text);
    if (!isCurrent()) return;
    current.reset?.();
    button.innerHTML = copyLabel(copied);
    announce(copied ? "Copied the code." : COPY_REFUSED, isCurrent);
    if (copied) current.reset = scope.timeout(() => { if (isCurrent()) button.innerHTML = copyLabel(false); }, ACKNOWLEDGEMENT_MS);
  }

  return { copy, dispose: scope.dispose };
}
