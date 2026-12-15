# Moving the Space UI into Cowork

Each Space UI page, where it goes in Cowork and what it looks like there. This is Cowork-side work only: every endpoint it needs already exists in xo-space. This plan replaces the Dec 9 draft (`SPACE-UI-RETIREMENT.md`). All eight steps are built on branch `xo/thread-c08876`, not yet merged or deployed. [Built](#built) lists where the real API differed from this plan.

The mockups in `mockups/` were made from the real Cowork app in the dark theme at 1440 px, with each new page's markup injected into it, using the app's own classes and icons. The scripts that drew them are in `mockup-src/`. They are pictures only and aren't part of the app.

## Decisions for you

| # | Question | Options | Recommendation |
|---|---|---|---|
| 1 | **Where the Inbox lives** | **A:** inside Home. **B:** its own page in the rail, with a badge. | **B** (mockup 10). Home is what your agents need; the Inbox is what came from outside. Nothing appears in both. |
| 2 | **New GitHub issues** | *Needs you* (badged, "Start a thread") or *Worth knowing* (no badge) | **Needs you.** It's work arriving from outside. |
| 3 | **Sharing activity** (shares, fetches, errors, revokes) | At the bottom of each project's Sharing page, or in the Inbox | **On the Sharing page** (mockup 08). Errors also go to the Inbox. |
| 4 | **Command jobs** (shell commands on a schedule) | In the Automations list as a second kind, or on a separate tab | **Decided (2026-12-10): neither.** Automations stays as it was; its agent jobs are the more robust mechanism. |
| 5 | **The detailed Agents view** | Spread across Usage and Runtimes, or a page of its own | **Spread** (mockups 06 and 04). Overview, Sessions and Trends become tabs on Settings › Usage. Sources moves into Runtimes › Activity collection. Not called "Agents", because Automations already has an Agents panel. |
| 6 | **Diagnostics** | Health checks only, or also the Quirq state tree | **Health checks only** (mockup 05): Run checks, one row each, and Move aside for old runtime files. The raw state tree is for debugging xo-space, not for you. |
| 7 | **Workspace and Secrets** | Two tabs of their own, or folded into General | **Their own tabs** (mockups 02 and 03). General stays about the app. |
| 8 | **Branding** (custom workspace name and logo) | Keep or drop | **Drop.** Appearance covers it. |
| 9 | **Wiki** | A Help link in ⌘K, or drop | **A Help link** in ⌘K. |
| 10 | **Order** | See [Order](#order) | As listed |

**Already decided (2026-12-09):** drop the Space theme, the graph overview, Timeline and the project list. Keep Sharing. Refine the Inbox so it shows only what needs you.

**No longer decisions:** "save the sharing log to disk" and "xo-space widens `/api/usage`" were xo-space changes, so they're gone. The Agents data comes through a Cowork pass-through instead (see [Plumbing](#plumbing-cowork-only)).

## Page by page

| Space UI page | Where it goes in Cowork | Mockup | Endpoints it uses (all exist) |
|---|---|---|---|
| **Connectors:** GitHub, Vercel, MagicPath, Google Drive, OneDrive | **Settings › Connectors**, which is Accounts renamed, under a **Services** group. One card per service, showing its status, sign-in and accounts. | 01 | `/api/connectors/{vercel,gdrive,onedrive,…}/*`, plus the GitHub sign-in Cowork already uses |
| **Connectors:** Composio apps (Gmail, Google Calendar, Notion, Google Sheets, Docs, Slides and Meet, Figma, Slack, Telegram) | **Settings › Connectors**, under an **Apps you use** group: the API key row, then a grid with one tile per app, each showing the app's own logo. A connected tile reads On here or Off here; a tile that isn't connected shows Connect. A tile opens a sheet with its accounts, scope and allowed actions. **With no Composio key saved,** the key row asks for one and every tile is dimmed and can't be picked. | 01, 01b | `/api/connectors/composio/*` (api-key, toolkits, connect, status, accounts, scope, prefs, disconnect, unlink) |
| **Workspace:** Space ID, owner, XO account, folders | **Settings › Workspace**: a This Space group, then a Folders group with "Save and restart". | 02 | `/space/setup/status` (needs a pass-through), `PUT /api/runtime-config/roots` |
| **Secrets** | **Settings › Secrets**: a Find field and Add secret, then the saved secrets, each with its name, the short preview the API returns and, for well-known names, which runtime reads it (a list kept in Cowork), with Replace and Remove. Below them, secrets that are expected but not set, each with Add value. A full value is never shown again once saved. | 03 | `GET /api/secrets`, `PATCH`/`DELETE /api/secrets/{key}`. Reveal and whole-file replace stay blocked. |
| **Intelligence:** activity collection and telemetry sources | **Settings › Runtimes**, a new **Activity collection** group: an on/off switch, a "collect from" choice, and one switch per runtime with its count. | 04 | `/api/runtime-config` (`watcher_enabled`, sources, interval) |
| **Server:** updates, restart, doctor | **Settings › Updates & server**. Updates is already on `origin/main`. This adds Restart and Health checks. | 05 | the update routes Updates already uses, `POST /api/runtime-config/restart`, `/api/doctor`, `/api/doctor/runtime-leftovers/{key}/move-aside` |
| **Agents dashboard:** sessions, sub-agents, trends, CSV | **Settings › Usage**, with tabs **Overview · Sessions · Trends** and a 7/30/90-day range. Sessions is a searchable table with Export CSV; opening a row shows where its tokens went, and its sub-agents and tools. | 06 | `/xo/sessions.json` (needs a pass-through) |
| **Command jobs** | **Automations**, mixed into the same list as agent jobs, with a new choice in the Create menu | 07 | `/api/schedules` (list, create, update, delete, run, runs) |
| **Sharing** | **Project settings › Sharing**, a new page beside Coordinator, New threads, Usage and Skills. It holds four groups: Waiting to apply (the commits listed, then Apply); Spaces with access (Revoke); Share with another Space; Recent activity. | 08, 08b | `/api/project-sharing/{status,check}`, `/api/xo-projects/{id}/{commits,members,share,revoke,apply}` |
| **Remove a project from this Space** | **Project settings › Project**, a new page: an About group (folder, repo, ID), then a danger zone. Removing is three steps: clear what the removal check blocks on (Spaces with access, worktrees in use), see what goes with it, then type the project's name; only then is "Remove project" enabled. | 09 | `GET /api/xo-projects/{id}/removal`, `DELETE /api/xo-projects/{id}` |
| **Inbox** | **Its own rail entry, Inbox**, above Chats, with a badge. It has Open and Done views and a filter by source (Sharing, GitHub, Apps, Automations), grouped into **Needs you** and **Worth knowing**, plus "Check now" and "Mark all done". | 10 | `/api/inbox` (GET, PATCH, DELETE), plus `/api/connectors/*` and `/api/schedules/{id}/runs` for broken connectors and failed jobs |
| Clone, GitHub issues, ⌘K, file preview, Tree, server status, runtime sign-in | Already in Cowork | — | — |
| Theme, graph overview, Timeline, project list, branding | Dropped | — | — |

Apps can't build any of these pages. `apps-host/routes.js` blocks apps from `/api/secrets`, `/api/config`, `/api/runtime-config`, `/api/schedules`, `/api/connectors`, `/api/connections` and `/api/doctor`, so each page has to be a first-party Cowork module.

## The Inbox rule (mockup 10)

Today's Inbox is mostly "Session started" and "Todo added", which threads and Home already show. In Cowork, the Inbox page filters `/api/inbox` itself and adds two sources it already has: broken connectors and failed command jobs. It needs no xo-space change.

- **Needs you** (counted in the badge; one action each; gone once you act):
  - commits to apply: **Apply**
  - a project shared with you: **Add to this Space**
  - a sharing error: **Check again**
  - a new GitHub issue: **Start a thread** (decision 2)
  - a connector that stopped working: **Reconnect**
  - a failed command job: **See runs**
- **Worth knowing** (no badge; clears after a week):
  - one line per app, such as "Gmail · 6 unread since 9:00"
  - access revoked
  - an issue closed
  - a job that failed once
- **Never shown:** sessions starting, todos added, files edited.

When something in Needs you is urgent, Home shows one line pointing to the Inbox, not a copy of the items.

## Plumbing (Cowork only)

- **`serve.py` pass-throughs** for three read-only routes it doesn't forward yet: `/space/setup/status` (Workspace), `/space/server/status` (Updates & server) and `/xo/sessions.json` (Usage › Sessions and Trends).
- **Optional:** forward the Vercel and MagicPath `GET /callback`, so browser sign-in returns to Cowork. Without it, their paste-the-code fallback works today.
- **App logos** ship with Cowork in `vendor/app-marks/`, the same way the runtime logos sit in `vendor/agent-marks/`, so the page doesn't load images from outside. The logos come from the CC0 "logos" set. That set has no Google Docs, Sheets or Slides logo, so those three are drawn here; all of them are in `mockup-src/app-marks/`. An app without a logo gets its first letter.
- **Writer key:** secret edits and project removal should need Cowork's writer key, as app installs do, so an agent can't make those changes through Cowork's server.

## Order

Each step ships on its own. Steps 2 to 7 don't depend on each other.

1. Plumbing: the pass-throughs and the writer key.
2. Settings › Updates & server: Restart and Health checks, added to the Updates page on `main`.
3. Settings › Connectors: Services, then Apps you use.
4. Settings › Workspace and Secrets, and Activity collection on Runtimes.
5. Command jobs in Automations.
6. Project settings › Sharing and Project.
7. Settings › Usage: Sessions and Trends.
8. Inbox. It goes last because it links to Connectors, Automations and Sharing.

## Built

All eight steps follow the decisions above. These are the places where the real API made the pages differ from the mockups:

| Step | What differs, and why |
|---|---|
| 1 Plumbing | Writer key covers sharing's share, revoke and apply, since each changes who reads a project. |
| 2 Updates & server | "Up since" comes from the instance id; no uptime field exists. Fine health checks fold under "N more checks are fine". |
| 3 Connectors | No key ending, no action counts on tiles (neither is returned). MagicPath set-up waits up to 11 min, as its two installs can. |
| 4 Workspace, Secrets, Activity | Folder sizes and a folder picker are left out. A secret's preview is a fixed mask, not its last four characters. Activity has no per-runtime switch or "last read" time; runtimes that aren't installed are left out. Saving watcher settings sends the saved agent name back, since the route needs all four fields. |
| 5 Command jobs | Taken out (decision 4). The Inbox still lists a command job that fails twice in a row, with no action. |
| 6 Sharing and Project | Spaces with access don't block removal (the removal check ignores them); local collaborators do, and can't be removed from this page yet. Recent activity is in memory on the server, so it empties on restart. No repository row when the API has none. |
| 7 Usage | Records go back only as far as the runtimes' own files (3 Dec on this machine), so every day chart starts at the first record. No week-on-week cost change. Each runtime keeps one colour from the chart palette on every chart and list. A project's Usage tab has the same board, with each runtime's mark and share. |
| 8 Inbox | Hides `timeline` and `todos` items (about 112 of 120 here). Broken connectors are read when the page opens, not for the badge on load, because reading Composio starts a sweep. Every row is a mark, the name over one line of where and what, the time, then its actions. Inbox joins a sidebar saved before it existed, under Home. |

Once every step has shipped, the Space UI can be removed from xo-space. That is a separate task and isn't part of this plan.

---
*Sources: xo-coworker `2bc098b2` and `origin/main` (Updates); xo-space routers (`routers/cowork_agent/**`, `routers/schedules.py`); xo-coworker `serve.py` (`NEVER_FORWARD`) and `apps-host/routes.js`; the Dec 9 draft.*
