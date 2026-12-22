// Exercises the UI's pure modules (markdown, model, timeline) against fixed
// cases and against live storm data through the proxy (GET only: nothing is written).
//   node tests/logic.test.mjs            (the live part runs if a UI answers on 127.0.0.1:5180, else it's skipped)
//   XO_UI=<ui url> node tests/logic.test.mjs   (the live part through that UI; it must answer)
import assert from "node:assert/strict";
import { renderMarkdown, renderInline, threadLinks, excerptMarkdown, setThreadInfo, shortUrl } from "../core/ui/markdown/markdown.js";
import { parseChecklist, tasksOf } from "../core/services/world/checklist.js";
import { api } from "../core/platform/api.js";
import { requestJson } from "../core/platform/http.js";
import { highlight, langOf } from "../core/ui/markdown/highlight.js";
import { uiMsg, mergeRows, addReaction } from "../core/services/world/rows.js";
import { echoes, threadAnchors, ownReply, parseTarget, projectTags, stripTarget, waitsForTurn, chatOrder, reactionGroups } from "../core/services/world/conversation.js";
import { askText, stormAsks, plainText, threadState } from "../core/services/world/threads.js";
import { sendErrorTitle, connLine, sendBlock } from "../core/services/world/conn.js";
import { currentPools, mainRuntime } from "../core/services/world/sessions.js";
import { sharedFileRoute, relayedInto, forwardOrigin, hopLine, hopNotes } from "../core/services/world/relay.js";
import { mapLimit } from "../core/services/storm/load.js";

let passed = 0;
const t = (name, fn) => {
  try { fn(); passed++; console.log("  ok  " + name); }
  catch (e) { console.error("  FAIL " + name + "\n" + e.stack); process.exitCode = 1; }
};

// ── markdown safety and features ─────────────────────────────────────────
t("escapes raw html", () => {
  const out = renderMarkdown('<script>alert(1)</script> <img src=x onerror=alert(1)>');
  assert.ok(!out.includes("<script") && !out.includes("<img"));
  assert.ok(out.includes("&lt;script&gt;"));
});
t("javascript: links are not links", () => {
  const out = renderMarkdown("[click](javascript:alert(1)) and [x](data:text/html,hi)");
  assert.ok(!out.includes("<a"), out);
  assert.ok(out.includes("click"));
});
t("attribute breakout in http link is escaped", () => {
  const out = renderInline('[a](https://x.y/"onmouseover="alert(1))');
  assert.ok(!/href="[^"]*"onmouseover/.test(out), out);
});
t("thread links become in-app anchors", () => {
  const out = renderMarkdown("Sent to [Power operator + tests](#cmsg_0mv6m0vxl000834eada7).");
  assert.match(out, /<a href="#cmsg_0mv6m0vxl000834eada7" class="lk lk-in lk-thread is-unknown" data-thread="cmsg_0mv6m0vxl000834eada7"[^>]*>/);
  assert.match(out, /<span class="lk-t">Power operator \+ tests<\/span><\/a>/);
  assert.deepEqual(threadLinks("[a](#cmsg_abc) [b](#cmsg_def) [a](#cmsg_abc)"), ["cmsg_abc", "cmsg_def"]);
});
t("http links open in new tab", () => {
  const out = renderMarkdown("see https://example.com/a?b=1, and [docs](https://x.dev)");
  assert.match(out, /href="https:\/\/example.com\/a\?b=1" target="_blank" rel="noopener noreferrer nofollow"/);
  assert.match(out, /href="https:\/\/x.dev"/);
});
t("links say where they go: inside is a token with its glyph, outside is text with an arrow", () => {
  setThreadInfo((id) => (id === "cmsg_live" ? { state: "working", word: "Working", title: "Live panel" } : null));
  try {
    const live = renderInline("[the panel](#cmsg_live)");
    assert.match(live, /class="lk lk-in lk-thread"/);
    assert.match(live, /<svg class="xi g g-working"[^>]*data-xi="state-working"/);
    assert.match(live, /title="Working · thread"/);
    const gone = renderInline("[other](#cmsg_gone)");
    assert.match(gone, /is-unknown/);
    assert.ok(!gone.includes(' g g-'), gone);
    // the app's word can never inject a class
    setThreadInfo(() => ({ state: 'x" onclick="1', word: "<b>", title: "t" }));
    const odd = renderInline("[t](#cmsg_odd)");
    assert.ok(!odd.includes("onclick") && !odd.includes("<b>"), odd);
  } finally { setThreadInfo(null); }
  const web = renderInline("[PR #37](https://github.com/a/b/pull/37)");
  assert.match(web, /class="lk lk-out"/);
  assert.match(web, /<span class="lk-t">PR <\/span><span class="lk-end"><span class="lk-t">#37<\/span><svg class="xi lk-ar"/);
  const bare = renderInline("at http://localhost:3000/ now");
  assert.match(bare, /lk-out is-local is-bare/);
  assert.match(bare, /<span class="lk-t">localhost:3000<\/span>/);
  assert.equal(shortUrl("https://www.example.com/"), "example.com");
  assert.equal(shortUrl("https://github.com/sharmasuraj0123/xo-coworker/pull/37/files?x=1#diff-abcdef0123456789"), "github.com/…/files");
});
t("a bare address wraps only at its seams, and its last piece keeps the arrow (QA F3)", () => {
  const out = renderInline("https://github.com/pierrecomputer/pierre");
  assert.match(out, /<span class="lk-t">github<wbr>\.com\/<wbr>pierrecomputer\/<\/span><span class="lk-end"><span class="lk-t">pierre<\/span><svg class="xi lk-ar"/);
  // a long last piece keeps only its last 6 characters with the arrow, so it can still wrap
  const sha = renderInline("https://x.io/c/4f765da0b2c1d3e4f5a6b7c8");
  assert.match(sha, /<span class="lk-end"><span class="lk-t">a6b7c8<\/span><svg/);
  // a label ending in markup keeps the arrow on with a word joiner
  assert.ok(renderInline("[the **HIG**](https://a.b/)").includes("</strong></span>\u2060<svg"));
});
t("relative file links open in the viewer; anything that leaves the folder stays text", () => {
  const f = renderInline("[the turn view](js/turnview.js) and [readme](./README.md#L10)");
  assert.match(f, /<a href="#js\/turnview.js" class="lk lk-in lk-file" data-file="js\/turnview.js" data-file-name="turnview.js"/);
  assert.match(f, /<span class="lk-ic"><svg class="fi"/); // the file icon from core/ui/icons/fileicons.js, whichever set it draws
  assert.match(f, /data-file="README.md"/);
  for (const bad of ["[x](../etc/passwd)", "[x](/etc/passwd)", "[x](a/../../b.txt)", "[x](file:///etc/passwd)", "[x](mailto:a@b.c)", "[x](folder/)"]) {
    const out = renderInline(bad);
    assert.ok(!out.includes("<a "), bad + " → " + out);
  }
});
t("bold, italic, code, lists, fences", () => {
  const out = renderMarkdown("**bold** *it* _it2_ `a<b`\n\n- one\n- two\n  - nested\n\n1. x\n2. y\n\n```py\nprint('<hi>')\n```");
  assert.ok(out.includes("<strong>bold</strong>") && out.includes("<em>it</em>") && out.includes("<em>it2</em>"));
  assert.ok(out.includes("<code>a&lt;b</code>"));
  assert.ok(out.includes("<ul><li>one</li><li>two<ul><li>nested</li></ul></li></ul>"), out);
  assert.ok(out.includes("<ol><li>x</li><li>y</li></ol>"));
  assert.ok(out.includes('<div class="md-code"><div class="md-code-head"><span>py</span>'));
  assert.ok(out.includes('<span class="tk-bi">print</span><span class="tk-pun">(</span><span class="tk-str">&#39;&lt;hi&gt;&#39;</span>'), out);
});
t("tables: escaped cells, pipes inside code, alignment (the file viewer's reports)", () => {
  const out = renderMarkdown("| Tag | Meaning |\n|---|:--:|\n| `a|b` | **x** <i> |\n\nafter");
  assert.match(out, /<table><thead><tr><th>Tag<\/th><th style="text-align:center">Meaning<\/th>/);
  assert.match(out, /<td><code>a\|b<\/code><\/td>/);
  assert.ok(out.includes("&lt;i&gt;") && !out.includes("<i>"));
  assert.ok(!renderMarkdown("a | b\nnot a table").includes("<table"));
});
t("snake_case is not italic", () => {
  assert.ok(!renderInline("thread_budget_usd and XO_ROUTER_MODE").includes("<em>"));
});

// ── checklist, grouping ──────────────────────────────────────────────────
t("a hop line names who sent it to whom, from the hop's own roles", () => {
  const line = (h) => hopLine(h, "demo-proj");
  assert.equal(line({ kind: "relay", from_role: "thread", to_role: "project-coordinator" }), "This thread wrote to the demo-proj coordinator");
  assert.equal(line({ kind: "relay", from_role: "xo", to_role: "project-coordinator" }), "XO wrote to the demo-proj coordinator");
  assert.equal(line({ kind: "ask", from_role: "project-coordinator", to_role: "workspace-coordinator", via: ["thread", "project"] }), "The demo-proj coordinator asked the Workspace on behalf of this thread");
  assert.equal(line({ kind: "relay", from_role: "project-coordinator", to_role: "thread", message_ids: ["cmsg_1"] }), "The demo-proj coordinator passed on your message");
  assert.equal(line({ kind: "relay", from_role: "project-coordinator", to_role: "thread", message_ids: [] }), "The demo-proj coordinator wrote to this thread", "a relay with only a note is the coordinator writing");
  assert.equal(line({ kind: "ask", from_role: "xo", to_role: "project-coordinator", state: "sent" }), "XO asked the demo-proj coordinator · not taken up yet");
  assert.equal(line({ kind: "answer", from_role: "workspace-coordinator", to_role: "project-coordinator" }), "The Workspace answered the demo-proj coordinator");
  assert.equal(line({ kind: "status", from_role: "thread", to_role: "project-coordinator", state: "answered" }), "This thread reported back to the demo-proj coordinator · answered");
  assert.equal(line({ kind: "brief", from_role: "project-coordinator", to_role: "thread", via: ["workspace"] }), "Forwarded by the Workspace, via the project");
  assert.equal(line({ kind: "forward", from_role: "workspace-coordinator", to_role: "project-coordinator" }), "Forwarded by the Workspace");
});

t("checklist parse", () => {
  const c = parseChecklist("✓ Added ^\n✱ Fixing tests\n○ Waiting on owner\n- ✓ bullet done\nNote line");
  assert.equal(c.total, 4);
  assert.equal(c.done, 2);
  assert.equal(c.doing, 1);
  assert.equal(c.items.at(-1).state, "note");
});
t("tasks leave notes out of the count and the bar", () => {
  const c = tasksOf("# Plan\n✓ one\n✱ two\nnote");
  assert.deepEqual(c.items.map((i) => i.state), ["done", "doing"]);
  assert.deepEqual([c.total, c.done, c.doing], [2, 1, 1]);
});

t("an agent's reactions: read from extra, applied live, grouped by emoji", () => {
  const row = { id: "cmsg_a1", seq: 4, created_at: "2026-01-01T00:00:00Z", author_kind: "owner", author_id: "owner", text: "hi", extra: { reactions: [{ emoji: "👀", by: "cse_1", at: "x" }, { emoji: null }] } };
  assert.deepEqual(uiMsg(row).reactions, [{ emoji: "👀", by: "cse_1", at: "x" }]);
  assert.deepEqual(uiMsg({ ...row, extra: {} }).reactions, []);
  const list = [{ id: "cmsg_a0", extra: {} }, row];
  const next = addReaction(list, { message_id: "cmsg_a1", emoji: "🚀", by: "cse_2" }, "t");
  assert.notEqual(next, list);
  assert.equal(list[1].extra.reactions.length, 2); // the old list is left alone
  assert.deepEqual(next[1].extra.reactions.map((r) => r.emoji), ["👀", null, "🚀"]);
  assert.deepEqual(uiMsg(next[1]).reactions.at(-1), { emoji: "🚀", by: "cse_2", at: "t" });
  assert.equal(next[0], list[0]);
  assert.equal(addReaction(list, { message_id: "cmsg_zz", emoji: "🚀" }), null);
  assert.equal(addReaction(undefined, { message_id: "cmsg_a1", emoji: "🚀" }), null);
  assert.deepEqual(reactionGroups([{ emoji: "👀", by: "a" }, { emoji: "🚀", by: "a" }, { emoji: "👀", by: "b" }, { emoji: "👀", by: "a" }]),
    [{ emoji: "👀", count: 3, by: ["a", "b"] }, { emoji: "🚀", count: 1, by: ["a"] }]);
  assert.deepEqual(reactionGroups(undefined), []);
});
t("storm rows map to the UI's authors (role ids)", () => {
  const base = { id: "cmsg_a1", seq: 4, created_at: "2026-01-01T00:00:00Z", text: "hi", extra: {} };
  assert.equal(uiMsg({ ...base, author_kind: "owner", author_id: "owner" }).who, "you");
  assert.equal(uiMsg({ ...base, author_kind: "agent", author_id: "workspace-coordinator" }).who, "coord");
  assert.equal(uiMsg({ ...base, author_kind: "agent", author_id: "project-coordinator" }).who, "coord");
  assert.equal(uiMsg({ ...base, author_kind: "agent", author_id: "thread" }).who, "agent");
  assert.equal(uiMsg({ ...base, author_kind: "system", author_id: "xo" }).who, "system");
  const f = uiMsg({ ...base, author_kind: "owner", author_id: "owner", extra: { forwarded_from: { chat_id: "chat_ws", message_id: "cmsg_0", via: ["workspace"] } } });
  assert.deepEqual(f.fwd, { chatId: "chat_ws", id: "cmsg_0", via: ["workspace"] });
  assert.equal(f.at, Date.parse(base.created_at));
  assert.equal(f.seq, 4);
  assert.equal(uiMsg({ ...base, author_kind: "system", author_id: "xo", reply_to: "cmsg_x" }).noOne, true);
});
t("rows merge by id and sort by seq (storm ids are not ordered)", () => {
  const a = { id: "cmsg_ff", seq: 1 }, b = { id: "cmsg_00", seq: 2 }, c = { id: "cmsg_77", seq: 3 };
  let { list, added } = mergeRows([c], [b, a]);
  assert.deepEqual(list.map((r) => r.id), ["cmsg_ff", "cmsg_00", "cmsg_77"]);
  assert.equal(added.length, 2);
  ({ list, added } = mergeRows(list, [{ id: "cmsg_00", text: "again" }]));
  assert.equal(added.length, 0);
  assert.equal(list.find((r) => r.id === "cmsg_00").seq, 2, "a frame without seq keeps the known seq");
});
t("an optimistic row is matched to its server echo once", () => {
  const now = Date.parse("2026-01-01T00:00:10Z");
  const locals = [{ id: "l1", who: "you", text: "go", at: now, status: "sending" }, { id: "l2", who: "you", text: "go", at: now + 1, status: "sending" }, { id: "l3", who: "you", text: "x", at: now, status: "failed" }];
  const rows = [{ id: "cmsg_a", who: "you", text: "go", at: now + 400 }, { id: "cmsg_b", who: "coord", text: "go", at: now + 500 }, { id: "cmsg_c", who: "you", text: "x", at: now + 10 }];
  const m = echoes(locals, rows);
  assert.deepEqual([...m], [["l1", "cmsg_a"]]);
  assert.equal(echoes(locals, rows, new Set(["cmsg_a"])).size, 0);
  // an old identical message is not an echo
  assert.equal(echoes([locals[0]], [{ id: "cmsg_old", who: "you", text: "go", at: now - 3600000 }]).size, 0);
});
t("ask titles come from the first sentence, plain text", () => {
  assert.deepEqual(askText("I need **some** answers first. The repo has no [retry](#cmsg_1) handling."), { title: "I need some answers first.", rest: "The repo has no retry handling." });
  const long = askText("x".repeat(300));
  assert.ok(long.title.length <= 140 && long.title.endsWith("…"));
  assert.equal(plainText("```js\ncode\n```\n# Head"), "Head");
});
t("storm asks: review items first, then needs_reply in words, paused, a pending approval", () => {
  const th = { id: "cmsg_t", state: "needs_reply", lastAt: 5, card: { needs_you: "Which provider should I use? SendGrid or SES.", updated_at: "u1" } };
  const [a] = stormAsks(th);
  assert.deepEqual([a.kind, a.options, a.replyOnly, a.title, a.id], ["question", null, true, "Which provider should I use?", "cmsg_t:u1"]);
  assert.notEqual(stormAsks({ ...th, card: { ...th.card, updated_at: "u2" } })[0].id, a.id);
  assert.deepEqual(stormAsks({ ...th, state: "working" }), []);
  const item = { id: "rv_1", kind: "permission", title: "Run `npm install`", why: "needs a package", risk: "notable", risk_reasons: ["network"], blocking: true, state: "open" };
  const [b] = stormAsks({ ...th, state: "needs_approval" }, [item]);
  assert.deepEqual([b.id, b.kind, b.risk, b.item === item, b.replyOnly], ["rv_1", "permission", "notable", true, undefined]);
  assert.equal(stormAsks({ ...th, state: "needs_approval" })[0].pending, true);
  const [p] = stormAsks({ ...th, state: "paused", paused: "stuck on a denied step" });
  assert.match(p.detail, /stuck on a denied step/);
});
t("thread cards sit under the coordinator's reply to the root, else alone", () => {
  const rows = [{ id: "r1", who: "you" }, { id: "c1", who: "coord" }, { id: "r2", who: "you" }, { id: "r3", who: "you" }, { id: "x", who: "you" }];
  const { on, alone } = threadAnchors(rows, ["r1", "r2", "r3"]);
  assert.deepEqual([...on], [["c1", ["r1"]]]);
  assert.deepEqual([...alone].sort(), ["r2", "r3"]);
});
t("a copy from another project never takes this chat's thread card", () => {
  const fwd = { chatId: "chat_other", id: "orig", via: ["xo-coworker", "workspace"] };
  const rows = [
    { id: "root", who: "you", fwd },
    { id: "copy", who: "coord", fwd, text: "This went to [the runtime sign-in thread](#elsewhere)" },
    { id: "said", who: "coord", text: "Auditing adapter parity" },
    { id: "told", who: "coord", text: "I started a read-only audit: [Runtime adapters](#root)." },
  ];
  assert.deepEqual([...threadAnchors(rows, ["root"]).on], [["told", ["root"]]], "it sits under our coordinator's reply that links the thread");
  assert.deepEqual([...threadAnchors(rows.filter((r) => r.id !== "told"), ["root"]).on], [["said", ["root"]]]);
  assert.deepEqual([...threadAnchors(rows.slice(0, 2), ["root"]).alone], ["root"], "with only a copy after it, the card stands alone");
  const turn = [{ id: "ask", who: "you" }, { id: "t1", who: "coord" }, { id: "t2", who: "coord" }, { id: "t3", who: "coord" }, { id: "said", who: "coord" }];
  assert.deepEqual([...threadAnchors(turn, ["t1", "t2", "t3"]).on], [["t1", ["t1"]], ["t2", ["t2"]], ["t3", ["t3"]]], "threads opened in one turn each keep their card");
  assert.equal(ownReply(rows[1]), false);
  assert.equal(ownReply(rows[2]), true);
});
t("@project targets: only a known project routes; any other @ is text", () => {
  const ps = [{ id: "workspace", name: "Workspace" }, { id: "billing-api", name: "billing-api" }];
  const none = { pid: null, token: null };
  assert.deepEqual(parseTarget("@billing-api add tests", ps), { pid: "billing-api", token: "billing-api" });
  assert.equal(parseTarget("@Workspace hi", ps).pid, "workspace");
  assert.deepEqual(parseTarget("ask @nope about it", ps), none);
  assert.deepEqual(parseTarget("mail me at a@b.c", ps), none);
  assert.deepEqual(parseTarget("meet @ 5pm", ps), none);
  assert.deepEqual(parseTarget("ping @ankit please", ps), none);
  assert.deepEqual(parseTarget("cc @someone.", ps), none);
  assert.deepEqual(parseTarget("```py\n@dataclass\nclass A: pass\n```", ps), none);
  assert.deepEqual(parseTarget("use `@billing-api` as the handle", ps), none);
  assert.deepEqual(parseTarget("```\n@billing-api", ps), none); // a fence still being typed
  // the first @ that names a project routes, past unknown ones and code; the rest stays text
  assert.deepEqual(parseTarget("see @jkdsf then @billing-api", ps), { pid: "billing-api", token: "billing-api" });
  assert.deepEqual(parseTarget("`@workspace` then @Billing-API", ps), { pid: "billing-api", token: "Billing-API" });
  assert.deepEqual(parseTarget("ask @billing-api.", ps), { pid: "billing-api", token: "billing-api" });
  assert.equal(stripTarget("see @jkdsf then @billing-api", "billing-api"), "see @jkdsf then");
  assert.equal(stripTarget("ask @billing-api. now", "billing-api"), "ask . now");
  assert.equal(stripTarget("add @billing-api tests", "billing-api"), "add tests");
  assert.equal(stripTarget("@billing-api.x keep", "billing-api"), "@billing-api.x keep");
  assert.equal(stripTarget("no token", null), "no token");
});
t("@project tags: every known project once, in the order written", () => {
  const ps = [{ id: "workspace", name: "Workspace" }, { id: "billing-api", name: "Billing" }, { id: "shop", name: "Shop" }];
  assert.deepEqual(projectTags("@Shop, then @billing-api. And @shop again, @nope, `@workspace`", ps), [{ pid: "shop", token: "Shop" }, { pid: "billing-api", token: "billing-api" }]);
  assert.deepEqual(projectTags("@billing @billing-api", ps), [{ pid: "billing-api", token: "billing" }], "its name and its id are one project");
  assert.deepEqual(projectTags("@web", [{ id: "site", name: "web" }, { id: "web", name: "Web" }]).map((tag) => tag.pid), ["web"], "a folder's name comes before another project's display name");
  assert.deepEqual(projectTags("mail a@shop", ps), []);
  assert.deepEqual(projectTags(null, null), []);
});
t("send errors say what happened, in plain words", () => {
  assert.equal(sendErrorTitle({ code: "router_off", status: 409 }), "The router is off");
  assert.equal(sendErrorTitle({ code: "chat_retired", status: 409 }), "This project was removed");
  assert.equal(sendErrorTitle({ code: "engine_not_running", status: 503 }), "XO's chat engine isn't running");
  assert.equal(sendErrorTitle({ status: 501 }), "Not supported by this agent");
  assert.equal(sendErrorTitle({ status: 403 }), "Refused by the proxy");
  assert.equal(sendErrorTitle({ status: 502 }), "Can't reach XO");
  assert.equal(sendErrorTitle({ status: 400 }), "Message not sent");
  assert.equal(sendErrorTitle({ code: "timeout", status: 0 }), "No answer from XO");
});
t("the connection line and the send block are honest", () => {
  const rt = [{ name: "claude_code", cli: { logged_in: true } }];
  const ok = { loaded: true, conn: "live", runtimes: rt, router: { mode: "agent" }, pools: {} };
  assert.equal(connLine(ok), null);
  assert.equal(sendBlock(ok), "");
  assert.equal(connLine({ ...ok, error: "x" }).kind, "down");
  assert.equal(connLine({ ...ok, conn: "down" }).kind, "down");
  assert.match(connLine({ ...ok, statusError: "x", statusCode: "engine_not_running" }).text, /engine isn't running/);
  assert.match(connLine({ ...ok, error: "Storm isn't running yet.", errorCode: "engine_not_running" }).text, /engine isn't running/, "not blamed on the network");
  assert.match(connLine({ ...ok, runtimes: [{ name: "claude_code", cli: { logged_in: false } }] }).text, /Claude isn't connected/);
  assert.equal(sendBlock({ ...ok, runtimes: [{ name: "claude_code", cli: { logged_in: false } }] }), "Claude isn't connected");
  assert.match(connLine({ ...ok, router: { mode: "off" } }).text, /router is off/);
  assert.equal(sendBlock({ ...ok, router: { mode: "off" } }, { timeline: false }), "", "threads still take replies");
  assert.match(connLine({ ...ok, pools: { p: { state: "closed", resets_at: "2026-10-21T14:05:00Z" } } }).text, /^Paused until /);
  assert.equal(connLine({ ...ok, pools: { p: { state: "warn" } } }), null, "warn only holds later work: no line");
  assert.equal(sendBlock({ ...ok, loaded: false }), "Connecting to XO…");
  assert.equal(connLine({ ...ok, error: null, errorCode: null }), null, "a recovered state has no line");
});
t("the server's own runtime is the one named and chosen, not the first listed", () => {
  const claude = { name: "claude_code", cli: null, error: { code: "cli_missing" } };
  const codex = { name: "codex", cli: { logged_in: false } };
  const ok = { loaded: true, conn: "live", router: { mode: "agent" }, pools: {} };
  assert.equal(mainRuntime([claude, { ...codex, default: true }]).name, "codex", "marked default");
  assert.equal(mainRuntime([{ ...claude, error: null, cli: { logged_in: false } }, { ...codex, cli: { logged_in: true } }]).name, "codex", "else the one connected");
  assert.equal(mainRuntime([claude, codex]).name, "claude_code", "else the first");
  assert.equal(mainRuntime([]), null);
  assert.match(connLine({ ...ok, runtimes: [claude, { ...codex, default: true }] }).text, /^Codex isn't connected/);
  assert.equal(sendBlock({ ...ok, runtimes: [claude, { ...codex, default: true }] }), "Codex isn't connected");
});
t("a plain chat pairs each turn with the prompt that woke it, whenever the CLI wrote it down", () => {
  const at = (s) => Date.parse(`2026-10-26T11:${s}Z`);
  const turn = (id, s, n = 1) => ({ id, at: `2026-10-26T11:${s}Z`, origin: "person", wakes: Array.from({ length: n }, (_, i) => `msg:prompt:${id}${i}`) });
  const said = (out) => out.map((x) => (x.kind === "you" ? x.m.text : x.t.id)).join(" ");
  assert.equal(said(chatOrder([{ text: "hey", at: at("44:51.708") }], [turn("T1", "44:48")])), "hey T1");
  // and later turns, written well after their start, still under their own turn
  assert.equal(said(chatOrder(
    [{ text: "a", at: at("44:51.7") }, { text: "b", at: at("46:25") }, { text: "c", at: at("47:20") }],
    [turn("T1", "44:48"), turn("T2", "46:19"), turn("T3", "47:19")])), "a T1 b T2 c T3");
  // claude: written within the second its turn began (storm stamps whole seconds)
  assert.equal(said(chatOrder([{ text: "a", at: at("44:48.2") }], [turn("T1", "44:48")])), "a T1");
  // sent from this tab and not in the history yet: its send time, before the turn
  assert.equal(said(chatOrder([{ text: "a", at: at("44:47.9") }], [turn("T1", "44:48")])), "a T1");
  // a prompt added while a turn ran shows under it; the next turn still gets its own
  assert.equal(said(chatOrder(
    [{ text: "a", at: at("44:49") }, { text: "more", at: at("44:55") }, { text: "b", at: at("46:22") }],
    [turn("T1", "44:48", 2), turn("T2", "46:19")])), "a T1 more b T2");
  // no turn for it (typed in the CLI itself): by its time
  assert.equal(said(chatOrder(
    [{ text: "a", at: at("44:49") }, { text: "cli", at: at("45:30") }, { text: "b", at: at("46:22") }],
    [turn("T1", "44:48"), turn("T2", "46:19")])), "a T1 cli b T2");
  // a turn still waiting for its prompt to be written: the turn alone
  assert.equal(said(chatOrder([], [turn("T1", "44:48")])), "T1");
});
t("an old account's closed pool pauses nothing after a re-login (if1 #1)", () => {
  const rt = (account) => [{ name: "claude_code", cli: { logged_in: true, account } }];
  const pools = {
    "claude_code:acct-70c53cc54fd1": { pool: "claude_code:acct-70c53cc54fd1", state: "open" },
    "claude_code:acct-d6f9c7186766": { pool: "claude_code:acct-d6f9c7186766", state: "closed", resets_at: "2026-10-22T23:00:00Z" },
  };
  const base = { loaded: true, conn: "live", router: { mode: "auto" } };
  assert.equal(connLine({ ...base, runtimes: rt("acct-70c53cc54fd1"), pools }), null, "the new account is usable: no line");
  assert.equal(sendBlock({ ...base, runtimes: rt("acct-70c53cc54fd1"), pools }), "", "and no paused composer");
  assert.match(connLine({ ...base, runtimes: rt("acct-d6f9c7186766"), pools }).text, /^Paused until /, "the current account's pool closed: as before");
  assert.match(connLine({ ...base, runtimes: rt(undefined), pools }).text, /^Paused until /, "an unknown account: as before");
  assert.equal(connLine({ ...base, runtimes: rt("acct-new"), pools }), null, "an account with no pool row yet counts as open");
  const paid = { "claude_code:acct-old": { pool: "claude_code:acct-old", state: "paid" } };
  assert.equal(connLine({ ...base, runtimes: rt("acct-new"), pools: paid }), null, "paid on an old account: no line");
  const held = (reason) => connLine({ ...base, runtimes: rt("acct-new"), pools: { "claude_code:acct-new": { pool: "claude_code:acct-new", state: "paid", reason } } });
  assert.match(held("paid_asked").sub, /Needs you/, "held for a question: it is in Needs you");
  assert.equal(held("paid_threshold").text, "Paused before paid usage", "held by Never: nothing is asked, and it says so");
  assert.match(held("paid_threshold").sub, /Never/);
  assert.equal(currentPools(pools, rt("acct-70c53cc54fd1")).length, 1);
  assert.equal(currentPools({ p: { state: "closed" } }, rt("x")).length, 1, "an id that isn't runtime:account still counts");
});
await (async () => {
  let peak = 0, now = 0;
  await mapLimit([1, 2, 3, 4, 5, 6, 7, 8, 9], 3, async () => { now++; peak = Math.max(peak, now); await new Promise((r) => setTimeout(r, 5)); now--; });
  t("mapLimit caps parallel fetches", () => assert.equal(peak, 3));
})();

t("a long reply's excerpt is whole blocks, and says there's more (if1 #5)", () => {
  const long = Array.from({ length: 12 }, (_, i) => `## Part ${i}\n\n- point **${i}** with a few more words in it\n- and another`).join("\n\n");
  const r = excerptMarkdown(long, 600);
  assert.ok(r.more && r.md.length < 900 && r.md.startsWith("## Part 0"));
  assert.ok(!/\n$/.test(r.md));
  const f = excerptMarkdown("```js\n" + "x = 1;\n".repeat(400) + "```", 600);
  assert.ok(f.more && f.md.endsWith("```"), "an open fence is closed");
  assert.deepEqual(excerptMarkdown("Done. The file is saved."), { md: "Done. The file is saved.", more: false });
});

t("code colours: escape-first, per language, plain when unknown (if1 #3)", () => {
  const out = renderMarkdown("```html\n<script>alert(1)</script>\n```");
  assert.ok(!out.includes("<script") && out.includes("&lt;script"), out);
  assert.match(out, /<code class="hl">/);
  assert.match(renderMarkdown("```\nplain\n```"), /<code>plain<\/code>/, "no language: plain");
  const unk = renderMarkdown("```brainfuck\n+[<]>\n```");
  assert.match(unk, /<span>brainfuck<\/span>/); assert.match(unk, /<code>\+\[&lt;\]&gt;<\/code>/, "unknown: plain, labelled");
  assert.match(highlight('const a = "x"; // c', "ts"), /tk-kw">const<.*tk-str">&quot;x&quot;<.*tk-com">\/\/ c</);
  assert.match(highlight("echo $HOME # hi", "bash"), /tk-var">\$HOME<.*tk-com"># hi</);
  assert.match(highlight('{"k": 1}', "json"), /tk-prop">&quot;k&quot;</);
  assert.match(highlight("def f():\n  return None", "python"), /tk-fn">f<.*tk-bi">None</s);
  assert.match(highlight("SELECT 1 -- c", "sql"), /tk-kw">SELECT</);
  assert.match(highlight("+a\n-b\n@@ x", "diff"), /tk-add">\+a<.*tk-del">-b<.*tk-hunk/s);
  assert.equal(langOf("yml"), "yaml"); assert.equal(langOf("Markdown"), "md"); assert.equal(langOf("cobol"), null);
  for (const lang of ["js", "py", "sh", "json", "yaml", "html", "css", "sql", "md", "diff"]) {
    const nasty = `<img src=x onerror=alert(1)> "' & \` ${"\\"} </span>`;
    const h = highlight(nasty, lang);
    assert.ok(!/<img|<\/span><\/span>|onerror=alert\(1\)>/.test(h.replace(/<span class="tk-\w+">|<\/span>/g, "")), lang);
    assert.equal(h.replace(/<span class="tk-\w+">|<\/span>/g, "").replace(/&lt;/g, "<").replace(/&gt;/g, ">").replace(/&quot;/g, '"').replace(/&#39;/g, "'").replace(/&#96;/g, "`").replace(/&amp;/g, "&"), nasty, `${lang}: the text survives exactly`);
  }
  const big = "const x = 1; // a line\n".repeat(8000);
  const t0 = Date.now(); highlight(big, "js");
  assert.ok(Date.now() - t0 < 1500, `190 kB in ${Date.now() - t0} ms`);
  const open = renderMarkdown("Here:\n```js\nconst a = 1");
  assert.match(open, /tk-kw">const</, "a fence still streaming is coloured too");
});

t("a shared file maps to its project route, or says there's none (if1 #2)", () => {
  const plain = { project: "fuckface", cwd: "/home/coder/fuckface", worktree: null };
  assert.deepEqual(sharedFileRoute(plain, "research/hidden-psych-experiments.md"), { project: "fuckface", rel: "research/hidden-psych-experiments.md" });
  assert.deepEqual(sharedFileRoute(plain, "/home/coder/fuckface/README.md"), { project: "fuckface", rel: "README.md" });
  const wt = { project: "app", cwd: "/home/coder/app/.xo/worktrees/thread-cmsg_1", worktree: "/home/coder/app/.xo/worktrees/thread-cmsg_1" };
  assert.deepEqual(sharedFileRoute(wt, "src/a.ts"), { project: "app", rel: ".xo/worktrees/thread-cmsg_1/src/a.ts" });
  assert.ok(sharedFileRoute(plain, "../secrets.txt").why, "never outside the folder");
  assert.ok(sharedFileRoute(plain, "/etc/passwd").why, "never an absolute path elsewhere");
  assert.ok(sharedFileRoute({ project: "x", cwd: "/tmp/elsewhere" }, "a.md").why, "a folder that isn't the project's: no guess");
  assert.ok(sharedFileRoute(null, "a.md").why, "a plain chat has no route");
});

t("a message relayed into a thread shows there under its true author: yours as yours, an agent's as the agent's", () => {
  const th = { id: "cmsg_t" };
  const tl = [
    { id: "cmsg_fwd", seq: 1792, author_kind: "owner", text: "remove the implications section", created_at: "2026-10-22T12:04:30Z", extra: { forwarded_from: { chat_id: "chat_ws", message_id: "cmsg_ws" } } },
    { id: "cmsg_co", seq: 1793, author_kind: "agent", author_id: "project-coordinator", text: "On it.", created_at: "2026-10-22T12:04:31Z" },
  ];
  const hops = [
    { id: "h1", kind: "relay", to_role: "thread", thread_ts: "cmsg_t", seq: 1803, created_at: "2026-10-22T12:07:00Z", message_ids: ["cmsg_fwd"] },
    { id: "h2", kind: "answer", to_role: "thread", thread_ts: "cmsg_t", seq: 722, message_ids: ["cmsg_old"] },
    { id: "h3", kind: "relay", to_role: "thread", thread_ts: "cmsg_other", seq: 9, message_ids: ["cmsg_fwd"] },
    { id: "h4", kind: "status", to_role: "project-coordinator", thread_ts: "cmsg_t", seq: 2000, message_ids: ["cmsg_co"] },
    { id: "h5", kind: "brief", to_role: "thread", thread_ts: "cmsg_t", seq: 1810, message_ids: ["cmsg_co", "cmsg_fwd"] },
    { id: "h6", kind: "ask", to_role: "workspace-coordinator", thread_ts: "cmsg_t", seq: 1811, message_ids: ["cmsg_up"] },
  ];
  const { shown, missing } = relayedInto(th, hops, tl);
  assert.deepEqual(shown.map((m) => m.id), ["cmsg_fwd", "cmsg_co"], "each once, in the hops' order");
  assert.equal(shown[0].who, "you"); assert.equal(shown[0].seq, 1792); assert.equal(shown[0].fwd.id, "cmsg_ws");
  assert.deepEqual(shown[0].hop, { id: "h1", seq: 1803, at: Date.parse("2026-10-22T12:07:00Z") }, "placed where the hop delivered it, not where it was written");
  assert.deepEqual([shown[1].who, shown[1].role], ["coord", "project-coordinator"], "a coordinator's message is never shown as yours");
  assert.deepEqual(missing, [{ ids: ["cmsg_old"], seq: 722 }], "not loaded: paged back from the hop's seq");
  assert.equal(relayedInto(th, hops, tl, new Set(["cmsg_fwd", "cmsg_co"])).shown.length, 0, "never twice in the thread");
});

t("a forwarded copy is followed to where you wrote it (a copy of a copy is no new message)", () => {
  const rows = {
    ffcd: { id: "ffcd", chat_id: "chat_co", text: "status?", extra: {} },
    "9ee8": { id: "9ee8", chat_id: "chat_sp", text: "status?", extra: { forwarded_from: { chat_id: "chat_co", message_id: "ffcd", via: ["xo-coworker", "workspace"] } } },
  };
  const find = (id) => rows[id] || null;
  const o = forwardOrigin({ chatId: "chat_sp", id: "9ee8", via: ["xo-space", "workspace"] }, find);
  assert.deepEqual([o.known, o.chatId, o.id], [true, "chat_co", "ffcd"], "the copy's source is a copy: its own source is where you wrote it");
  assert.equal(forwardOrigin({ chatId: "chat_co", id: "ffcd" }, find).chatId, "chat_co", "one written there is its own origin");
  const u = forwardOrigin({ chatId: "chat_sp", id: "nope" }, find);
  assert.deepEqual([u.known, u.chatId, u.id], [false, "chat_sp", "nope"], "a source not read yet stays unknown, never guessed");
  // XO names the root on a copy: no walk, and the root need not be read
  const r = forwardOrigin({ chatId: "chat_sp", id: "9ee8", root: { chatId: "chat_co", id: "ffcd" } }, () => null);
  assert.deepEqual([r.known, r.chatId, r.id, r.row], [true, "chat_co", "ffcd", undefined], "root named: known without reading anything");
  assert.equal(forwardOrigin({ chatId: "chat_sp", id: "9ee8", root: { chatId: "chat_co", id: "ffcd" } }, find).row.id, "ffcd", "its row, when held");
  const viaRow = { cp: { id: "cp", chat_id: "chat_x", extra: { forwarded_from: { chat_id: "chat_sp", message_id: "9ee8", root: { chat_id: "chat_co", message_id: "ffcd" } } } } };
  assert.equal(forwardOrigin({ chatId: "chat_x", id: "cp" }, (id) => viaRow[id] || rows[id] || null).id, "ffcd", "a copy on the way that names a root ends the walk");
  assert.deepEqual(uiMsg({ id: "c", chat_id: "x", seq: 1, created_at: "2026-11-19T10:00:00Z", author_kind: "owner", author_id: "owner", extra: { forwarded_from: { chat_id: "a", message_id: "b", via: [], root: { chat_id: "r", message_id: "q" } } } }).fwd.root, { chatId: "r", id: "q" });
  const loop = { a: { id: "a", extra: { forwarded_from: { chat_id: "c", message_id: "b" } } }, b: { id: "b", extra: { forwarded_from: { chat_id: "c", message_id: "a" } } } };
  assert.equal(forwardOrigin({ chatId: "c", id: "a" }, (id) => loop[id]).known, false, "a loop ends");
});

t("a thread message sent during a turn waits for it (Interrupt)", () => {
  const turn = { id: "turn_1", status: "running", seq: 500, wakes: ["msg:cmsg_a"] };
  const you = (id, seq) => ({ id, seq, who: "you" });
  assert.equal(waitsForTurn(you("cmsg_a", 490), turn), false, "the message that woke the turn");
  assert.equal(waitsForTurn(you("cmsg_b", 510), turn), true, "sent after it started");
  assert.equal(waitsForTurn(you("cmsg_a", 510), turn), false, "one the turn took");
  assert.equal(waitsForTurn({ ...you("cmsg_c", 510), who: "agent" }, turn), false, "only yours");
  assert.equal(waitsForTurn(you("cmsg_d", null), turn), false, "not stored yet");
  assert.equal(waitsForTurn(you("cmsg_e", 510), { ...turn, status: "finished" }), false, "no turn running");
  assert.equal(waitsForTurn(you("cmsg_f", 510), null), false);
  assert.equal(waitsForTurn(you("cmsg_g", 510), { id: "turn_2", status: "running", seq: 500 }), true, "a turn that names no wakes");
});

t("after an Interrupt, a thread running your message doesn't ask for a reply", () => {
  const yours = { status: "running", origin: "person" };
  assert.equal(threadState("needs_reply", yours), "working", "the stopped turn's needs_reply");
  assert.equal(threadState("needs_reply", { ...yours, origin: "wake" }), "needs_reply", "a turn you didn't start");
  assert.equal(threadState("needs_reply", { ...yours, status: "finished" }), "needs_reply");
  assert.equal(threadState("needs_reply", null), "needs_reply", "a plain Stop still waits on you");
  assert.equal(threadState("needs_approval", yours), "needs_approval");
  assert.equal(threadState(undefined, null), "working");
});

t("a done or stopped thread whose agent is back at work shows Working (storm keeps the last turn's state)", () => {
  assert.equal(threadState("done", null, true), "working", "you wrote into a done thread; its turn runs");
  assert.equal(threadState("failed", null, true), "working", "a stopped thread you wrote into");
  assert.equal(threadState("done", null, false), "done", "the turn ended: done again");
  assert.equal(threadState("done", null), "done", "no word on busy");
  assert.equal(threadState("resolved", null, true), "resolved", "resolved stays resolved");
  assert.equal(threadState("needs_reply", null, true), "needs_reply", "a turn you didn't start still waits on you");
  assert.equal(threadState("needs_approval", null, true), "needs_approval");
});

t("what a thread and its coordinators wrote each other shows in the thread", () => {
  const th = { id: "cmsg_t" };
  const hops = [
    { id: "b", kind: "brief", from_role: "project-coordinator", to_role: "thread", thread_ts: "cmsg_t", seq: 10, created_at: "2026-10-24T10:00:00Z", note: "Build the UI. " },
    { id: "r", kind: "relay", from_role: "project-coordinator", to_role: "thread", thread_ts: "cmsg_t", seq: 20, note: "A follow-up" },
    { id: "a", kind: "answer", from_role: "workspace-coordinator", to_role: "thread", thread_ts: "cmsg_t", seq: 30, note: "Yes" },
    { id: "u", kind: "relay", from_role: "thread", to_role: "project-coordinator", thread_ts: "cmsg_t", seq: 40, note: "Which branch?" },
    { id: "q", kind: "ask", from_role: "thread", to_role: "project-coordinator", thread_ts: "cmsg_t", seq: 45, note: "Is :3000 free?" },
    { id: "s", kind: "status", from_role: "thread", to_role: "project-coordinator", thread_ts: "cmsg_t", seq: 50, note: "Done" },
    { id: "k", kind: "ask", from_role: "project-coordinator", to_role: "workspace-coordinator", thread_ts: "cmsg_t", seq: 60, note: "On its behalf" },
    { id: "n", kind: "relay", from_role: "project-coordinator", to_role: "thread", thread_ts: "cmsg_t", seq: 70 },
    { id: "o", kind: "relay", from_role: "project-coordinator", to_role: "thread", thread_ts: "cmsg_other", seq: 80, note: "Elsewhere" },
  ];
  const out = hopNotes(th, hops);
  assert.deepEqual(out.map((x) => [x.id, x.dir, x.from, x.kind]), [["b", "down", "project", "brief"], ["r", "down", "project", "follow-up"], ["a", "down", "workspace", "answer"], ["u", "up", "thread", "relay"], ["q", "up", "thread", "ask"]]);
  assert.equal(out[0].text, "Build the UI.", "trimmed");
  assert.equal(out[0].at, Date.parse("2026-10-24T10:00:00Z"));
  assert.equal(out[0].seq, 10);
});

// ── a request that never settles gives up (if1 #6) ─────────────────────────
await (async () => {
  const real = globalThis.fetch;
  const seen = [];
  // a fetch that never answers, but honours its signal, as a half-open connection does
  globalThis.fetch = (url, opts) => new Promise((_, reject) => {
    seen.push(opts);
    opts.signal.addEventListener("abort", () => reject(Object.assign(new Error("aborted"), { name: "AbortError" })));
  });
  try {
    let err = null;
    const t0 = Date.now();
    try {
      await requestJson("/chat/chats/x/messages", { method: "POST", body: { text: "hi", client_id: "ui_1" }, timeout: 60 });
    } catch (e) { err = e; }
    t("a write that never settles fails as a timeout", () => {
      assert.ok(err && err.code === "timeout" && err.status === 0, String(err && err.code));
      assert.equal(sendErrorTitle(err), "No answer from XO");
      assert.ok(Date.now() - t0 < 1000);
      assert.equal(JSON.parse(seen[0].body).client_id, "ui_1", "a retry is the same request");
    });
    const ctl = new AbortController();
    const p = api.status({ signal: ctl.signal });
    ctl.abort();
    let err2 = null;
    try { await p; } catch (e) { err2 = e; }
    t("a caller's own abort stays an AbortError, not a timeout", () => assert.equal(err2 && err2.name, "AbortError"));
    let opts3 = null, err3 = null;
    globalThis.fetch = async (url, opts) => { opts3 = opts; return { type: "opaqueredirect", ok: false, status: 0 }; };
    try { await api.status(); } catch (e) { err3 = e; }
    t("a Coder sign-in redirect is not followed and reads as signed out (Rohan's fix stays)", () => {
      assert.equal(opts3.redirect, "manual");
      assert.equal(err3 && err3.code, "signed_out");
    });
  } finally {
    globalThis.fetch = real;
  }
})();

// ── live data from storm (GET only: this suite never writes) ─────────────
const BASE = (process.env.XO_UI || "http://127.0.0.1:5180") + "/api/chat";
const get = async (p) => {
  const r = await fetch(BASE + p); // GET only
  if (!r.ok) throw new Error(`${p}: ${r.status}`);
  return r.json();
};
try {
  const { chats } = await get("/chats");
  const runtimes = (await get("/runtimes")).runtimes;
  t(`storm: ${chats.length} chats, the workspace first; ${runtimes.length} runtime(s) with a feature list`, () => {
    assert.equal(chats[0].kind, "workspace");
    for (const c of chats) assert.match(c.id, /^chat_/);
    for (const r of runtimes) assert.ok(r.features && r.features.features, r.name);
  });
  let threadsSeen = 0;
  for (const c of chats) {
    const m = await get(`/chats/${c.id}/messages?before_seq=9007199254740991&limit=40`);
    const { threads } = await get(`/chats/${c.id}/threads`);
    threadsSeen += threads.length;
    const rows = m.messages.map(uiMsg);
    t(`${c.project || "workspace"}: timeline maps by seq (${rows.length} msgs, ${threads.length} threads)`, () => {
      for (let i = 1; i < rows.length; i++) assert.ok(rows[i].seq > rows[i - 1].seq, "oldest first");
      for (const r of rows) assert.ok(["you", "coord", "agent", "system"].includes(r.who) && Number.isFinite(r.at) && r.id);
      for (const th of threads) {
        assert.ok(["working", "needs_reply", "needs_approval", "done", "failed", "resolved", "paused"].includes(th.state), th.state);
        parseChecklist(th.status_md || "");
        stormAsks({ id: th.ts, state: th.state, card: th.card, lastAt: 0 });
      }
    });
  }
  console.log(`      ${threadsSeen} thread(s) across the chats`);
} catch (e) {
  // asked for by XO_UI: it must answer. Run plainly with no UI up: the pure checks above still count.
  if (process.env.XO_UI || !/fetch failed|ECONNREFUSED/.test(String(e.message) + String(e.cause && e.cause.code))) {
    console.error("live data unavailable:", e.message);
    process.exitCode = 1;
  } else console.log("  --  live part skipped: no UI on :5180 (set XO_UI to run it through one)");
}
console.log(`${passed} passed${process.exitCode ? ", with failures" : ""}`);
