import test from "node:test";
import assert from "node:assert/strict";
import {
  parseDateOnly, milestoneDate, milestoneUnlockAt, isAnniversary,
  milestoneLabel, unlockedCount, envelopeState, daysUntil, istMidnight, monthYearIST, dayMonthYearIST,
} from "../lib/monthsary.ts";

const start = parseDateOnly("2020-01-15");

test("milestones fall on the same day each calendar month", () => {
  assert.deepEqual(milestoneDate(start, 1), { year: 2020, month: 2, day: 15 });
  assert.deepEqual(milestoneDate(start, 11), { year: 2020, month: 12, day: 15 });
  assert.deepEqual(milestoneDate(start, 12), { year: 2021, month: 1, day: 15 });
  assert.deepEqual(milestoneDate(start, 25), { year: 2022, month: 2, day: 15 });
});

test("a 31st start clamps to the end of shorter months", () => {
  const s = parseDateOnly("2020-01-31");
  assert.deepEqual(milestoneDate(s, 1), { year: 2020, month: 2, day: 29 }); // leap year
  assert.deepEqual(milestoneDate(s, 13), { year: 2021, month: 2, day: 28 });
  assert.deepEqual(milestoneDate(s, 3), { year: 2020, month: 4, day: 30 });
  assert.deepEqual(milestoneDate(s, 2), { year: 2020, month: 3, day: 31 });
});

test("unlock is midnight IST = 18:30 UTC the previous day", () => {
  assert.equal(milestoneUnlockAt(start, 1).toISOString(), "2020-02-14T18:30:00.000Z");
});

test("unlock boundary is exact to the millisecond", () => {
  const at = milestoneUnlockAt(start, 1);
  assert.equal(unlockedCount(start, new Date(at.getTime() - 1)), 0);
  assert.equal(unlockedCount(start, at), 1);
});

test("unlockedCount grows with time", () => {
  assert.equal(unlockedCount(start, new Date("2020-01-20T00:00:00Z")), 0);
  assert.equal(unlockedCount(start, new Date("2021-01-15T00:00:00Z")), 12);
});

test("anniversaries are every 12th milestone", () => {
  assert.deepEqual([1, 11, 12, 13, 24, 36].map(isAnniversary), [false, false, true, false, true, true]);
  assert.equal(isAnniversary(0), false);
});

test("labels read naturally", () => {
  assert.equal(milestoneLabel(1), "1 month");
  assert.equal(milestoneLabel(5), "5 months");
  assert.equal(milestoneLabel(12), "1 year");
  assert.equal(milestoneLabel(15), "1 year 3 months");
  assert.equal(milestoneLabel(24), "2 years");
});

test("envelope states", () => {
  const before = new Date("2020-02-01T00:00:00Z");
  const after = new Date("2020-03-01T00:00:00Z");
  assert.equal(envelopeState(1, before, start, false), "locked");
  assert.equal(envelopeState(1, after, start, false), "available");
  assert.equal(envelopeState(1, after, start, true), "opened");
  const later = new Date("2021-02-01T00:00:00Z");
  assert.equal(envelopeState(12, later, start, false), "anniversary-available");
  assert.equal(envelopeState(12, later, start, true), "anniversary-opened");
  assert.equal(envelopeState(12, before, start, false), "locked");
});

test("daysUntil counts IST calendar days", () => {
  const unlock = milestoneUnlockAt(start, 1); // 00:00 IST on 15 Feb 2020
  assert.equal(daysUntil(unlock, new Date("2020-02-14T10:00:00Z")), 1); // 15:30 IST on the 14th
  assert.equal(daysUntil(unlock, new Date("2020-02-14T19:00:00Z")), 0); // 00:30 IST on the 15th
  assert.equal(daysUntil(unlock, new Date("2020-02-10T10:00:00Z")), 5);
  assert.equal(daysUntil(unlock, new Date("2020-03-01T00:00:00Z")), 0); // already past
});

test("bad input is rejected", () => {
  assert.throws(() => parseDateOnly("2020-02-30"));
  assert.throws(() => parseDateOnly("15/01/2020"));
  assert.throws(() => milestoneDate(start, 0));
  assert.throws(() => milestoneDate(start, 1.5));
});

test("the real relationship: 1 July 2026 gives the schedule in the brief", () => {
  const real = parseDateOnly("2026-07-01");
  const expected = [
    [1, "2026-07-31T18:30:00.000Z", "1 August 2026"], [2, "2026-08-31T18:30:00.000Z", "1 September 2026"],
    [5, "2026-11-30T18:30:00.000Z", "1 December 2026"], [6, "2026-12-31T18:30:00.000Z", "1 January 2027"],
    [11, "2027-05-31T18:30:00.000Z", "1 June 2027"], [12, "2027-06-30T18:30:00.000Z", "1 July 2027"],
  ];
  for (const [n, iso, label] of expected) {
    const at = milestoneUnlockAt(real, n);
    assert.equal(at.toISOString(), iso, `milestone ${n}`);
    assert.equal(dayMonthYearIST(at), label, `milestone ${n} label`);
  }
  assert.equal(isAnniversary(12), true);
  assert.equal(monthYearIST(milestoneUnlockAt(real, 1)), "August 2026");
  assert.equal(milestoneUnlockAt(real, 24).toISOString(), "2028-06-30T18:30:00.000Z"); // second anniversary, 1 Jul 2028 IST
});

test("changing the device clock cannot change a milestone's unlock instant", () => {
  const real = parseDateOnly("2026-07-01");
  const a = milestoneUnlockAt(real, 3).getTime();
  // the schedule is a pure function of the start date — no clock input at all
  assert.equal(a, milestoneUnlockAt(real, 3).getTime());
  assert.equal(istMidnight({ year: 2026, month: 10, day: 1 }).getTime(), a);
});
