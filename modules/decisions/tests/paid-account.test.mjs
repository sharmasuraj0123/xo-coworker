// Paid-usage cards should omit the account ID until the viewer reveals it.
import assert from "node:assert/strict";
import { test } from "node:test";
import { paidHtml } from "../cards/paid.js";

test("paid-usage evidence renders a placeholder instead of the account ID", () => {
  const html = paidHtml({ paid: { account: "acct-example", used: 0.9 } });
  assert.doesNotMatch(html, /acct-example/);
  assert.match(html, /Show account ID/);
  assert.match(html, /90% of its window used/);
});
