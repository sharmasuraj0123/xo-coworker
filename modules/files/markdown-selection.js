// @ts-check

/** @import {CodeMirror, EditorView, ViewUpdate} from "./cm-types.d.ts" */

/** The browser paints the focused primary selection. CodeMirror paints selections the browser cannot show. @param {CodeMirror} CM */
export function pageSelection({ Decoration, EditorSelection, RectangleMarker, ViewPlugin, getDrawSelectionConfig, layer }) {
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
    mount(dom, view) { dom.style.animationDuration = `${getDrawSelectionConfig(view.state).cursorBlinkRate}ms`; },
    update(update, dom) {
      // CodeMirror defines two equivalent animations so selection changes restart the blink.
      if (update.selectionSet) dom.style.animationName = dom.style.animationName === "cm-blink" ? "cm-blink2" : "cm-blink";
      return update.docChanged || update.selectionSet;
    },
    markers(view) {
      const { main, ranges } = view.state.selection;
      const nav = view.dom.ownerDocument.defaultView?.navigator;
      const touchSafari = nav && /Apple Computer/.test(nav.vendor) && (/Mobile\/\w+/.test(nav.userAgent) || nav.maxTouchPoints > 2);
      return ranges.flatMap((range) => {
        // iOS Safari provides native handles for the primary range.
        if (range === main && !range.empty && touchSafari) return [];
        const cursor = range.empty ? range : EditorSelection.cursor(range.head, range.assoc);
        const name = range === main ? "cm-cursor-primary" : "cm-cursor-secondary";
        return RectangleMarker.forRange(view, `cm-cursor ${name}`, cursor);
      });
    },
  })];
}
