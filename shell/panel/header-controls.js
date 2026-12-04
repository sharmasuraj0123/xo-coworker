// @ts-check

/** @typedef {Pick<import("../../core/kernel/types").ModuleContext, "listen">} Scope */

/** @typedef {{ toggle(): void, threads(): void }} Stage */

/** @param {Scope} scope @param {Stage} STAGE */
export function bindPanelHeaderControls(scope, STAGE) {
  scope.listen(document, "click", ({ target }) => {
    if (!(target instanceof Element)) return;
    if (target.closest("[data-stage-toggle]")) STAGE.toggle();
    else if (target.closest("[data-stage-open]")) STAGE.threads();
  });
}
