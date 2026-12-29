import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { MOOD_IDS, REACTION_IDS, istDateKey, isDateKey, isMonthKey, monthBounds, shiftMonth, calendarWeeks, groupByDay, likePattern, formatDateKey, isMood } from "../lib/diary.ts";

const sql = readFileSync(new URL("../supabase/migrations/0006_diary.sql", import.meta.url), "utf8");

test("moods and reactions match the database CHECK constraints exactly", () => {
  const dbMoods = sql.match(/mood\s+text\s+check \(mood in \(([^)]*)\)/)[1].match(/'([a-z_]+)'/g).map((s) => s.replaceAll("'", ""));
  assert.deepEqual([...dbMoods].sort(), [...MOOD_IDS].sort());
  const dbReactions = sql.match(/reaction_type text\s+not null check \(reaction_type in \(([^)]*)\)/)[1].match(/'([a-z_]+)'/g).map((s) => s.replaceAll("'", ""));
  assert.deepEqual([...dbReactions].sort(), [...REACTION_IDS].sort());
  assert.equal(isMood("furious"), false);
});
test("a day is an India day: 19:00 UTC is already tomorrow", () => {
  assert.equal(istDateKey("2026-12-31T19:00:00Z"), "2027-01-01");
  assert.equal(istDateKey("2026-12-31T18:29:59Z"), "2026-12-31");
  assert.equal(istDateKey("2026-12-31T18:30:00Z"), "2027-01-01");
});
test("date and month keys are validated strictly", () => {
  assert.equal(isDateKey("2026-12-29"), true);
  for (const bad of ["2026-02-30", "2026-13-01", "26-01-01", "2026-1-1", "", null, "2026-12-29; drop table"]) assert.equal(isDateKey(bad), false, String(bad));
  assert.equal(isMonthKey("2026-12"), true);
  assert.equal(isMonthKey("2026-00"), false);
  assert.equal(isMonthKey("2026-13"), false);
});
test("month arithmetic crosses year ends", () => {
  assert.deepEqual(monthBounds("2026-12"), { from: "2026-12-01", to: "2027-01-01" });
  assert.deepEqual(monthBounds("2026-02"), { from: "2026-02-01", to: "2026-03-01" });
  assert.equal(shiftMonth("2026-12", 1), "2027-01");
  assert.equal(shiftMonth("2027-01", -1), "2026-12");
  assert.equal(shiftMonth("2026-03", -14), "2025-01");
});
test("calendar grid: Monday-first, correct padding", () => {
  const w = calendarWeeks("2026-12"); // 1 Dec 2026 is a Tuesday
  assert.equal(w[0][0], null);
  assert.equal(w[0][1], "2026-12-01");
  assert.equal(w.flat().filter(Boolean).length, 31);
  assert.ok(w.every((row) => row.length === 7));
  assert.equal(w.flat().filter(Boolean).at(-1), "2026-12-31");
  const feb = calendarWeeks("2028-02"); // leap year
  assert.equal(feb.flat().filter(Boolean).length, 29);
});
test("posts group by India day, newest day first, each day in reading order", () => {
  const posts = [
    { id: "a", publishedAt: "2026-12-28T10:00:00Z" },
    { id: "b", publishedAt: "2026-12-29T02:00:00Z" },
    { id: "c", publishedAt: "2026-12-28T04:00:00Z" },
    { id: "d", publishedAt: "2026-12-28T19:00:00Z" }, // 00:30 IST on the 29th
  ];
  const g = groupByDay(posts);
  assert.deepEqual(g.map((x) => x.day), ["2026-12-29", "2026-12-28"]);
  assert.deepEqual(g[0].posts.map((p) => p.id), ["d", "b"]);
  assert.deepEqual(g[1].posts.map((p) => p.id), ["c", "a"]);
});
test("search terms are escaped so % and _ are literal", () => {
  assert.equal(likePattern("  100% sure_  "), "%100\\% sure\\_%");
  assert.equal(likePattern("a\\b"), "%a\\\\b%");
  assert.equal(likePattern("x".repeat(200)).length, 82);
});
test("dates format for display", () => {
  assert.match(formatDateKey("2026-12-29"), /Tuesday, 29 December 2026/);
});
