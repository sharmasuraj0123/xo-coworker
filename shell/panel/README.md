# shell/panel

The right panel: a row of tabs over the tab that shows. Threads, Changes, Artifacts and Files are always in the bar. The tools (Map, Shell, GitHub, Sub-agents, Automations, Agents) open from + as tabs of their own, closed with their ×. Each tab keeps its icon and name; short of room the row of tabs scrolls sideways.

The shell owns the frame: the bar, the tab bodies, the pages, the width and the keys. Each module owns its tab. It contributes a `panel.tab` (the label, the icon, the order, and whether it is a tool) and a `panel.frame` or `panel.page` for what the tab shows. The panel never imports a module.

| Path | What it does |
|---|---|
| `module.js` | The `xo.stage` kernel module: builds the panel from its services and provides `stage`. |
| `stage.js` | Puts the parts together: the frame's markup, the state it keeps, and the `stage` API the app calls. |
| `keys.js` | `/` goes to the Threads filter. Esc steps back one thing at a time. |
| `types.d.ts` | `PanelTab`, `PageSpec`, `TabPanel` and the panel's state: the contract a module writes to. |
| `bar/` | The header row: the tabs, the + menu of tools, Full size and Close. |
| `tabs/` | What each tab is and which one shows: the catalog of tabs offered here, the model (the bar's order, the open tools), the router (pages opened in a tab and back), and the bodies of the panel's own tabs. |
| `threads/` | The Threads tab: the filter over the grouped list, and what a click on a thread opens, in the panel or the main area. |
| `pages/` | A page in a tab: its box, mounted once and kept, and the ← back row over it. |
| `layout/` | Opening and closing, full size, the width and its grip, and keeping focus in the panel while it covers the app. |

## Adding a tab

1. In your module, contribute the tab: `ctx.contribute("panel.tab", { id, label, icon, order, tool: true })`. Order is where it sits in the bar and in +. The own tabs are 10–30 and the tools are 40–100.
2. Contribute what it shows. A list (rows with a count and New) is a `panel.frame` of the same id: `mount(host)` draws the rows and returns `{ noun, count, create, paint, dispose }`. A page of its own is a `panel.page`, named in the tab's `page`.
3. A page that opens inside a tab, under a ← back, names that tab in its spec's `in`.
4. Add the contribution to the module's manifest `contributes`, e.g. `"panel.tab:yours"`.

Styles for a part live next to it (`bar/bar.css`, `tabs/tabs.css`, `pages/pages.css`, `threads/threads.css`, `layout/*.css`), imported by `css/panel.css`, with values from `core/ui/tokens.css`.
