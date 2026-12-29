/**
 * Monthsary maths — pure functions, no framework, fully unit-tested.
 *
 * Rules:
 *  - Milestone N falls on the same day-of-month as the start date, N calendar
 *    months later. If that month is shorter (start on the 31st → February),
 *    it falls on the month's last day.
 *  - A letter unlocks at 00:00 IST (Asia/Kolkata, UTC+05:30, no daylight
 *    saving) on that day.
 *  - Every 12th milestone is an anniversary.
 *
 * The browser may *display* these, but the database decides whether a letter
 * can actually be read (see supabase/migrations/0002).
 */

const IST_OFFSET_MINUTES = 5 * 60 + 30;

export interface CalendarDate {
  year: number;
  month: number; // 1-12
  day: number; // 1-31
}

export function parseDateOnly(value: string): CalendarDate {
  const m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(value);
  if (!m) throw new Error(`Expected YYYY-MM-DD, got "${value}"`);
  const [year, month, day] = [Number(m[1]), Number(m[2]), Number(m[3])];
  const check = new Date(Date.UTC(year, month - 1, day));
  if (check.getUTCFullYear() !== year || check.getUTCMonth() !== month - 1 || check.getUTCDate() !== day) {
    throw new Error(`"${value}" is not a real calendar date`);
  }
  return { year, month, day };
}

export function daysInMonth(year: number, month: number): number {
  return new Date(Date.UTC(year, month, 0)).getUTCDate();
}

/** The calendar date of milestone `n` (n >= 1). */
export function milestoneDate(start: CalendarDate, n: number): CalendarDate {
  if (!Number.isInteger(n) || n < 1) throw new Error("Milestone number must be a whole number ≥ 1");
  const zeroBased = start.year * 12 + (start.month - 1) + n;
  const year = Math.floor(zeroBased / 12);
  const month = (zeroBased % 12) + 1;
  return { year, month, day: Math.min(start.day, daysInMonth(year, month)) };
}

/** 00:00 IST on a calendar date, as an instant. */
export function istMidnight(d: CalendarDate): Date {
  return new Date(Date.UTC(d.year, d.month - 1, d.day, 0, -IST_OFFSET_MINUTES));
}

/** The instant a milestone's letter unlocks: 00:00 IST on its date. */
export function milestoneUnlockAt(start: CalendarDate, n: number): Date {
  return istMidnight(milestoneDate(start, n));
}

/** "August 2026" in IST. */
export function monthYearIST(d: Date): string {
  return new Intl.DateTimeFormat("en-IN", { month: "long", year: "numeric", timeZone: "Asia/Kolkata" }).format(d);
}

/** "1 August 2026" in IST. */
export function dayMonthYearIST(d: Date): string {
  return new Intl.DateTimeFormat("en-IN", { day: "numeric", month: "long", year: "numeric", timeZone: "Asia/Kolkata" }).format(d);
}

export function isAnniversary(n: number): boolean {
  return n >= 1 && n % 12 === 0;
}

/** "5 months" / "1 year" / "1 year 3 months" */
export function milestoneLabel(n: number): string {
  const years = Math.floor(n / 12);
  const months = n % 12;
  const y = years ? `${years} year${years === 1 ? "" : "s"}` : "";
  const m = months ? `${months} month${months === 1 ? "" : "s"}` : "";
  return [y, m].filter(Boolean).join(" ");
}

/** How many milestones have unlocked by `now` (0 if the first hasn't). */
export function unlockedCount(start: CalendarDate, now: Date): number {
  let n = 0;
  while (milestoneUnlockAt(start, n + 1).getTime() <= now.getTime()) n++;
  return n;
}

export type EnvelopeState = "locked" | "available" | "opened" | "anniversary-available" | "anniversary-opened";

/** Display state only. Whether the content is readable is up to the database. */
export function envelopeState(n: number, now: Date, start: CalendarDate, opened: boolean): EnvelopeState {
  const unlocked = milestoneUnlockAt(start, n).getTime() <= now.getTime();
  if (!unlocked) return "locked";
  if (isAnniversary(n)) return opened ? "anniversary-opened" : "anniversary-available";
  return opened ? "opened" : "available";
}

/** Whole days until an unlock instant, counted in IST calendar days (0 = today). */
export function daysUntil(unlockAt: Date, now: Date): number {
  const istDay = (d: Date) => Math.floor((d.getTime() + IST_OFFSET_MINUTES * 60_000) / 86_400_000);
  return Math.max(0, istDay(unlockAt) - istDay(now));
}
