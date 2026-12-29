import test from "node:test";
import assert from "node:assert/strict";
import { DEFAULT_QUESTIONS, describeMemoryDate, stageFor, perspectiveStatus, buildQuestionList, isDatePrecision } from "../lib/restoration.ts";

test("the ten suggested questions are all there, verbatim from the brief", () => {
  assert.equal(DEFAULT_QUESTIONS.length, 10);
  assert.equal(DEFAULT_QUESTIONS[0], "What do you remember most about this moment?");
  assert.equal(DEFAULT_QUESTIONS[9], "Is there anything you wanted to tell me that day but didn't?");
});
test("dates are described at exactly the precision they were given", () => {
  assert.equal(describeMemoryDate("2026-07-01", "exact", null), "1 July 2026");
  assert.equal(describeMemoryDate("2026-07-01", "month", null), "July 2026");
  assert.equal(describeMemoryDate("2026-07-01", "year", null), "2026");
  assert.equal(describeMemoryDate(null, "approximate", "  around the monsoon  "), "around the monsoon");
  assert.equal(describeMemoryDate("2026-07-01", "unknown", null), null);
  assert.equal(describeMemoryDate(null, "exact", null), null);
  assert.equal(describeMemoryDate(null, "approximate", ""), null);
});
test("stage from one person's point of view", () => {
  assert.equal(stageFor("draft", false), "draft");
  assert.equal(stageFor("open", false), "waiting_for_me");
  assert.equal(stageFor("open", true), "waiting_for_them");
  assert.equal(stageFor("completed", true), "completed");
});
test("status lines reveal completion, never content", () => {
  assert.equal(perspectiveStatus("Saihaj", true), "Saihaj has written his side of the story.");
  assert.equal(perspectiveStatus("Dumbo", false), "Dumbo's little memories are still waiting to be added.");
});
test("question lists are validated", () => {
  const ok = buildQuestionList([2, 0, 0, 99, -1], ["  Custom one?  ", ""]);
  assert.ok(ok.ok);
  assert.deepEqual(ok.questions.map((q) => q.text), [DEFAULT_QUESTIONS[0], DEFAULT_QUESTIONS[2], "Custom one?"]);
  assert.deepEqual(ok.questions.map((q) => q.custom), [false, false, true]);
  assert.equal(buildQuestionList([], []).ok, false);
  assert.equal(buildQuestionList([0], Array(6).fill("x")).ok, false);
  assert.equal(buildQuestionList([0], ["x".repeat(301)]).ok, false);
  assert.ok(buildQuestionList([], ["Only custom?"]).ok);
  assert.equal(isDatePrecision("year"), true);
  assert.equal(isDatePrecision("whenever"), false);
});

import { readFileSync } from "node:fs";
import { isValidStaticPhoto, STATIC_PHOTO_RE } from "../lib/restoration.ts";
test("static photo paths: only /photos/<plain name>, never traversal or other hosts", () => {
  assert.equal(isValidStaticPhoto("/photos/WhatsApp Image 2026-10-14 at 2.44.47 PM.jpeg"), true);
  for (const bad of ["/photos/../secret.jpg", "/photos/a/../b.jpg", "https://evil.example/x.jpg", "//evil/x.jpg", "/private/x.jpg", "/photos/", "/photos/a?b=c.jpg", "/photos/a:b.jpg", 5, null])
    assert.equal(isValidStaticPhoto(bad), false, String(bad));
});
test("the TypeScript pattern is the same one the database enforces", () => {
  const sql = readFileSync(new URL("../supabase/migrations/0008_restorations.sql", import.meta.url), "utf8");
  const m = sql.match(/static_photo_src ~ '([^']+)'/);
  assert.ok(m, "pattern present in SQL");
  assert.equal(STATIC_PHOTO_RE.source.replace(/\\\//g, "/"), m[1].replace(/\\\//g, "/"));
});
test("every gallery photo that ships with the site is a valid choice", async () => {
  const { gallery } = await import("../lib/content/gallery.ts");
  for (const g of gallery) assert.equal(isValidStaticPhoto(g.src), true, g.src);
});
