import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { TAPS, TAP_TYPES, isTapType } from "../lib/taps.ts";
import { buildPushPayload, notificationHref, timeAgo } from "../lib/notifications.ts";

const sql = readFileSync(new URL("../supabase/migrations/0005_taps_push.sql", import.meta.url), "utf8").replaceAll("''", "'");

test("tap wording in the app matches the database function exactly", () => {
  for (const t of TAP_TYPES) {
    assert.ok(sql.includes(`'${TAPS[t].title}'`), `title for ${t}`);
    const msg = TAPS[t].message("Dumbo");
    // the 'thinking' message is built from the sender's name in SQL
    const expected = t === "thinking" ? " is thinking about you. ❤️" : msg;
    assert.ok(sql.includes(expected), `message for ${t}: ${expected}`);
  }
  assert.equal(TAPS.thinking.message("Saihaj"), "Saihaj is thinking about you. ❤️");
});
test("the five tap types and the SQL check agree", () => {
  for (const t of TAP_TYPES) assert.ok(sql.includes(`'${t}'`));
  assert.equal(TAP_TYPES.length, 5);
  assert.equal(isTapType("hug"), true);
  assert.equal(isTapType("spam"), false);
});
test("notifications lead somewhere sensible", () => {
  assert.equal(notificationHref("tap", "x"), "/taps");
  assert.equal(notificationHref("monthsary_letter", "abc"), "/monthsary");
  assert.equal(notificationHref("restoration_ready", "r1"), "/restoration/r1");
  assert.equal(notificationHref("something-new", null), "/");
});
test("push payload carries only the short notification text", () => {
  const p = buildPushPayload({ id: "n1", title: "A little hug", message: "Someone wishes they could hug you right now.", notification_type: "tap", related_entity_type: "tap", related_entity_id: "t1" });
  assert.deepEqual(p, { title: "A little hug", body: "Someone wishes they could hug you right now.", url: "/taps", tag: "n1" });
});
test("relative times", () => {
  const now = Date.parse("2026-12-29T12:00:00Z");
  assert.equal(timeAgo("2026-12-29T11:59:50Z", now), "just now");
  assert.equal(timeAgo("2026-12-29T11:30:00Z", now), "30 min ago");
  assert.equal(timeAgo("2026-12-29T09:00:00Z", now), "3 h ago");
  assert.equal(timeAgo("2026-12-27T12:00:00Z", now), "2 d ago");
});
