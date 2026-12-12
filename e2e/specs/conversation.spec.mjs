// @ts-check

import { readFileSync } from "node:fs";

/** @import { Case, Tools } from "../lib/types.d.ts" */

// A project opens on its conversation, a composer message is posted once, and a reply card survives a thread update.

const openDemo = async (/** @type {import("../lib/types.d.ts").Tools} */ t) => {
  await t.open();
  await t.page.getByRole("navigation", { name: "Projects" }).getByRole("button", { name: "demo" }).click();
  await t.settle();
};

const ASK_TS = "cmsg_e2e_ask";
const ASK = "Which mail provider should I use, SendGrid or SES?";
const asking = () => {
  const seed = JSON.parse(readFileSync(new URL("../seeds/basic.json", import.meta.url), "utf8"));
  seed.threads.chat_demo.push({ ts: ASK_TS, title: "Pick a mail provider", state: "needs_reply", session_id: "cse_e2e_ask", cwd: "/home/test/demo", created_at: "2026-11-19T11:59:00Z", updated_at: "2026-11-19T11:59:00Z" });
  seed.threadMessages[ASK_TS] = [];
  Object.assign(seed.routes, {
    "GET /api/inbox": { schema: 1, updated_at: null, counts: { new: 0, seen: 0, done: 0 }, items: [] },
    "GET /api/schedules": { jobs: [] }, "GET /api/schedules/time-zone": { tz: "UTC" },
    "GET /api/chat/runtimes/claude_code/model-servers": { servers: [], found: [] }, "GET /api/personas": { personas: [], may: {} }, "GET /api/models/status": { models: [] },
  });
  return seed;
};

/** The ask thread in the main chat, its live card in the dock. @param {Tools} t */
const openAsk = async (t) => {
  const { page } = t;
  await openDemo(t);
  await page.locator("[data-stage-open]").click();
  const row = page.locator(`#stage [data-go="t:${ASK_TS}"]`);
  for (const fold of await page.locator('#stage [data-tg-fold][aria-expanded="false"]').all()) if (!(await row.isVisible())) await fold.click();
  await row.click();
  await page.getByRole("button", { name: "Open in main chat" }).click();
  const close = page.locator("#stage [data-stg-close]").filter({ visible: true });
  if (await close.count()) await close.click();
  t.space.push("card", { ts: ASK_TS, card: { needs_you: ASK } }, { chat_id: "chat_demo", thread_ts: ASK_TS });
  const card = page.locator("#tdock .card.is-dock");
  await card.getByText(ASK.split(",")[0], { exact: false }).first().waitFor({ timeout: 3000 });
  await t.settle();
  return card;
};

/** @type {Omit<Case, "file">[]} */
export const cases = [
  {
    name: "a project opens on its conversation", seed: "basic",
    async run(t) {
      await openDemo(t);
      await t.snap("main", t.page.getByRole("main"));
    },
  },
  {
    name: "send a message from the composer", seed: "basic",
    async run(t) {
      await openDemo(t);
      const box = t.page.getByRole("textbox", { name: "Message demo…" });
      await box.fill("Please add a licence");
      await t.page.keyboard.press("Enter");
      await t.settle();
      const posts = t.store.writes.filter((w) => w.method === "POST" && w.path === "/api/chat/chats/chat_demo/messages");
      if (posts.length !== 1 || /** @type {{text?: string}} */ (posts[0].body).text !== "Please add a licence") t.fail(`expected one post of the text, got ${JSON.stringify(posts)}`);
      if ((await box.inputValue()) !== "") t.fail("the composer wasn't emptied after sending");
      await t.snap("messages", t.page.getByRole("log", { name: "Messages" }));
      await t.snap("status", t.page.getByRole("main").getByRole("status"));
    },
  },
  {
    name: "a summary update keeps the card's reply draft and focus", seed: asking(),
    async run(t) {
      const card = await openAsk(t);
      await card.locator('[data-act="reply"]').click();
      const box = t.page.locator("#tdock").getByRole("textbox", { name: "Your answer, in your words" });
      await box.fill("SES, it's already set up");
      await t.settle();
      const el = await box.elementHandle();
      // the summary written a few seconds later: a new thread event time, the same card
      t.store.now = "2026-11-19T12:00:04Z";
      const { card: _seeded, ...row } = t.store.threads.chat_demo.find((r) => r.ts === ASK_TS) || {};
      t.space.push("thread", { ...row, summary: "Picks a mail provider for the signup emails", updated_at: t.store.now }, { chat_id: "chat_demo", thread_ts: ASK_TS });
      // a redraw lands within ~100 ms of the frame; 2 s without one means the card stayed
      await el.waitForElementState("hidden", { timeout: 2000 }).catch(() => {});
      await t.settle();
      if (!(await el.evaluate((/** @type {Element} */ e) => e.isConnected))) t.fail("the summary update redrew the card and dropped its reply box");
      else if ((await box.inputValue()) !== "SES, it's already set up") t.fail("the reply draft was lost");
      else if (!(await box.evaluate((/** @type {Element} */ e) => e === document.activeElement))) t.fail("the reply box lost the focus");
    },
  },
  {
    name: "a new card with the same title replaces the old one", seed: asking(),
    async run(t) {
      const card = await openAsk(t);
      const el = await card.elementHandle();
      // the same words again, in the same second: a new card with a new seq
      t.space.push("card", { ts: ASK_TS, card: { needs_you: ASK } }, { chat_id: "chat_demo", thread_ts: ASK_TS });
      const replaced = await el.waitForElementState("hidden", { timeout: 3000 }).then(() => true, () => false);
      await t.settle();
      if (!replaced) t.fail("the new card didn't replace the old one");
      else if (!(await t.page.locator("#tdock .card.is-dock").getByText(ASK.split(",")[0], { exact: false }).count())) t.fail("the new card isn't in the dock");
    },
  },
];
