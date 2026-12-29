import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import {
  OUTFITS, ACCESSORIES, HELD_ITEMS, EXPRESSIONS, BACKGROUNDS, KEEPSAKES, FURNITURE, DEFAULT_ROOM, sanitizeLook, defaultLook, lockedItemsIn,
  validateRoom, availableRoomItems, sceneFor, dayPartFor, celebrationToday, hourIST, MAX_ACCESSORIES,
} from "../lib/characters.ts";

const sql = readFileSync(new URL("../supabase/migrations/0009_characters.sql", import.meta.url), "utf8");
const listIn = (re) => { const m = sql.match(re); assert.ok(m, `pattern ${re} found in SQL`); return [...m[1].matchAll(/'([a-z_]+)'/g)].map((x) => x[1]); };
const idsOf = (o) => o.map((x) => x.id).sort();

test("the options offered match the database's allowed lists exactly", () => {
  assert.deepEqual(idsOf(OUTFITS), listIn(/outfit\s+text\s+not null default 'casual' check \(outfit in \(([^)]+)\)/).sort());
  assert.deepEqual(idsOf(ACCESSORIES), listIn(/accessories <@ array\[([^\]]+)\]/).sort());
  assert.deepEqual(idsOf(HELD_ITEMS), listIn(/held_item in \(([^)]+)\)/).sort());
  assert.deepEqual(idsOf(EXPRESSIONS), listIn(/expression\s+text\s+not null default 'happy' check \(expression in \(([^)]+)\)/).sort());
  assert.deepEqual(idsOf(BACKGROUNDS), listIn(/background\s+text\s+not null default 'none' check \(background in \(([^)]+)\)/).sort());
});
test("the keepsake catalogue matches the database seed", () => {
  for (const k of KEEPSAKES) {
    const row = sql.match(new RegExp(`\\('${k.id}', '([^']+)', '([^']+)', 'svg:${k.id}',\\s*'([^']+)', '${k.eventKey}', (null|'[a-z_]+'), (true|false), \\d+\\)`));
    assert.ok(row, `${k.id} in SQL`);
    assert.equal(row[1], k.name); assert.equal(row[2], k.description); assert.equal(row[3], k.unlock);
    assert.equal(row[4] === "null" ? null : row[4].replaceAll("'", ""), k.grantsItem);
    assert.equal(row[5] === "true", k.roomItem);
  }
  assert.equal((sql.match(/svg:/g) ?? []).length, KEEPSAKES.length);
});
test("every item that needs a keepsake points at one that grants it", () => {
  for (const o of [...OUTFITS, ...ACCESSORIES, ...HELD_ITEMS]) if (o.requires) assert.equal(KEEPSAKES.find((k) => k.id === o.requires)?.grantsItem, o.id);
  for (const k of KEEPSAKES) if (k.grantsItem) assert.equal([...OUTFITS, ...ACCESSORIES, ...HELD_ITEMS].find((o) => o.id === k.grantsItem)?.requires, k.id);
});
test("the room furniture matches the database", () => {
  const rows = [...sql.matchAll(/\('([a-z_]+)', '[^']+', \d\)/g)].map((m) => m[1]);
  for (const f of FURNITURE) assert.ok(rows.includes(f.id), f.id);
});
test("each person starts as their own bear; untrusted input is cleaned", () => {
  assert.equal(defaultLook("saihaj").base, "brown_bear");
  assert.equal(defaultLook("dumbo").base, "cream_bear");
  const l = sanitizeLook("dumbo", { outfit: "spacesuit", accessories: ["scarf", "scarf", "crown", "glasses", "bow", "beanie"], held: "sword", expression: 5, background: "volcano" });
  assert.deepEqual(l, { base: "cream_bear", outfit: "casual", accessories: ["scarf", "glasses", "bow"], held: null, expression: "happy", background: "none" });
  assert.equal(l.accessories.length <= MAX_ACCESSORIES, true);
});
test("locked items are detected", () => {
  const look = { ...defaultLook("saihaj"), outfit: "matching", held: "camera", accessories: ["heart_pin", "scarf"] };
  assert.deepEqual(lockedItemsIn(look, new Set()).sort(), ["camera", "heart_pin", "matching"]);
  assert.deepEqual(lockedItemsIn(look, new Set(["matching_outfit", "polaroid_camera", "golden_heart"])), []);
});
test("the room: validation follows the database rules", () => {
  const avail = new Set(availableRoomItems(new Set(["golden_star"])));
  assert.ok(avail.has("sofa") && avail.has("golden_star") && !avail.has("golden_heart") && !avail.has("matching_outfit"));
  assert.equal(validateRoom(DEFAULT_ROOM, avail).ok, true);
  for (const bad of [[{ item: "sofa", x: 101, y: 1 }], [{ item: "sofa", x: -1, y: 1 }], [{ item: "sofa", x: "1", y: 1 }], [{ item: "pool", x: 1, y: 1 }], [{ item: "golden_heart", x: 1, y: 1 }], [{ item: "sofa", x: 1, y: 1 }, { item: "sofa", x: 2, y: 2 }], [{ item: "sofa", x: 1, y: 1, z: 1 }], {}, null, Array(25).fill(0)])
    assert.equal(validateRoom(bad, avail).ok, false, JSON.stringify(bad).slice(0, 60));
});
test("day parts follow Indian time", () => {
  assert.equal(dayPartFor(7), "morning"); assert.equal(dayPartFor(14), "day"); assert.equal(dayPartFor(20), "evening"); assert.equal(dayPartFor(23), "night"); assert.equal(dayPartFor(3), "night");
  assert.equal(hourIST(new Date("2026-12-29T18:30:00Z")), 0); // 00:00 IST next day
  assert.equal(hourIST(new Date("2026-12-29T02:00:00Z")), 7);
});
test("scenes: morning greets, night sleeps in pyjamas, events celebrate — and nothing ever looks sad", () => {
  assert.equal(sceneFor("morning", null).pose, "greet");
  const night = sceneFor("night", null); assert.equal(night.pose, "sleep"); assert.equal(night.override?.outfit, "pyjamas");
  assert.deepEqual(sceneFor("day", "monthsary").extras.sort(), ["balloons", "cake"]);
  assert.equal(sceneFor("night", "stargaze").extras[0], "moon");
  assert.equal(sceneFor("day", "restoration").pose, "look");
  assert.equal(sceneFor("day", "anniversary").override?.outfit, "date_night");
  for (const part of ["morning", "day", "evening", "night"]) for (const ev of [null, "tap", "monthsary", "anniversary", "stargaze", "restoration", "reunion"]) {
    const s = sceneFor(part, ev);
    assert.ok(!/sad|lonely|miss|neglect|hungry|sick|dirty/i.test(s.caption), s.caption);
    assert.notEqual(s.override?.expression, "sad");
  }
});
test("celebrations come from the calendar only", () => {
  const start = { year: 2026, month: 7, day: 1 };
  const at = (s) => new Date(s);
  assert.equal(celebrationToday(start, at("2026-07-01T06:00:00Z")), null, "the start day itself is not a monthsary");
  assert.equal(celebrationToday(start, at("2026-08-01T06:00:00Z")), "monthsary");
  assert.equal(celebrationToday(start, at("2026-08-02T06:00:00Z")), null);
  assert.equal(celebrationToday(start, at("2026-12-31T20:00:00Z")), "monthsary", "1 Jan in IST");
  assert.equal(celebrationToday(start, at("2027-07-01T06:00:00Z")), "anniversary");
  assert.equal(celebrationToday(start, at("2028-07-01T06:00:00Z")), "anniversary");
  assert.equal(celebrationToday({ year: 2026, month: 1, day: 31 }, at("2026-02-28T06:00:00Z")), "monthsary", "short month clamps like the letters do");
});

import { PREF_CATEGORIES } from "../lib/notifications.ts";
import { readdirSync } from "node:fs";
test("every notification category the settings page offers is a real column in the database", () => {
  const all = readdirSync(new URL("../supabase/migrations/", import.meta.url)).map((f) => readFileSync(new URL(`../supabase/migrations/${f}`, import.meta.url), "utf8")).join("\n");
  for (const c of PREF_CATEGORIES) assert.ok(new RegExp(`\\b${c.key}\\b\\s+boolean`).test(all), c.key);
});
