// @ts-check

/** @import {CodeMirror, EditorView, ViewUpdate} from "./cm-types.d.ts" */

/** The browser paints the focused primary selection. CodeMirror paints selections the browser cannot show. @param {CodeMirror} CM */
export function pageSelection({ Decoration, EditorSelection, RectangleMarker, ViewPlugin, layer }) {
  const mark = Decoration.mark({ class: "cm-md-selection" });

  /** @param {EditorView} view */
  function marks(view) {
    const { main, ranges } = view.state.selection;
    const focused = view.hasFocus;
    if (ranges.length === 1 && (focused || main.empty)) return Decoration.none;
    const visible = [];
    for (const range of ranges) {
      if (range.empty || (focused && range === main)) continue;
      for (const part of view.visibleRanges) {
        const from = Math.max(range.from, part.from), to = Math.min(range.to, part.to);
        if (from < to) visible.push(mark.range(from, to));
      }
    }
    return Decoration.set(visible);
  }

  /** @param {ViewUpdate} update */
  const changed = (update) => update.docChanged || update.selectionSet || update.viewportChanged;

  return [ViewPlugin.fromClass(class {
    /** @param {EditorView} view */
    constructor(view) { this.decorations = marks(view); }
    /** @param {ViewUpdate} update */
    update(update) {
      if (changed(update) || update.focusChanged) this.decorations = marks(update.view);
    }
  }, { decorations: (plugin) => plugin.decorations }), layer({
    above: true,
    class: "cm-cursorLayer",
    update: changed,
    markers(view) {
      const { main, ranges } = view.state.selection;
      if (ranges.length === 1) return [];
      return ranges.filter((range) => range !== main).flatMap((range) =>
        RectangleMarker.forRange(view, "cm-cursor cm-cursor-secondary", EditorSelection.cursor(range.head, range.assoc)));
    },
  })];
}
