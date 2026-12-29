/** Pure helpers for "A Day in My Life" — safe to unit test, safe on client and server. */

export const MOODS = {
  happy: { icon: "😊", label: "Happy" },
  calm: { icon: "🌿", label: "Calm" },
  tired: { icon: "😮‍💨", label: "Tired" },
  excited: { icon: "✨", label: "Excited" },
  missing_you: { icon: "🥺", label: "Missing you" },
  grateful: { icon: "🙏", label: "Grateful" },
  sleepy: { icon: "😴", label: "Sleepy" },
  busy: { icon: "📚", label: "Busy" },
} as const;
export type MoodId = keyof typeof MOODS;
export const MOOD_IDS = Object.keys(MOODS) as MoodId[];
export const isMood = (v: unknown): v is MoodId => typeof v === "string" && v in MOODS;

export const REACTIONS = {
  love: { icon: "❤️", label: "Love" },
  missing: { icon: "🥺", label: "Missing you" },
  funny: { icon: "😂", label: "Funny" },
  hug: { icon: "🫂", label: "Hug" },
  little_love: { icon: "🧿", label: "Little love" },
} as const;
export type ReactionId = keyof typeof REACTIONS;
export const REACTION_IDS = Object.keys(REACTIONS) as ReactionId[];
export const isReaction = (v: unknown): v is ReactionId => typeof v === "string" && v in REACTIONS;

export const MAX_POST_LENGTH = 5000;
export const MAX_LOCATION_LENGTH = 80;

/** The calendar day (YYYY-MM-DD) of an instant, in India Standard Time — the same clock the database uses. */
export function istDateKey(iso: string): string {
  const d = new Date(new Date(iso).getTime() + 330 * 60_000);
  return d.toISOString().slice(0, 10);
}

export function isDateKey(v: unknown): v is string {
  if (typeof v !== "string" || !/^\d{4}-\d{2}-\d{2}$/.test(v)) return false;
  const d = new Date(`${v}T00:00:00Z`);
  return !Number.isNaN(d.getTime()) && d.toISOString().slice(0, 10) === v;
}
export function isMonthKey(v: unknown): v is string {
  return typeof v === "string" && /^\d{4}-(0[1-9]|1[0-2])$/.test(v);
}

export function formatDateKey(key: string, opts: Intl.DateTimeFormatOptions = { weekday: "long", day: "numeric", month: "long", year: "numeric" }): string {
  return new Date(`${key}T00:00:00Z`).toLocaleDateString("en-IN", { ...opts, timeZone: "UTC" });
}

export function formatTimeIST(iso: string): string {
  return new Date(iso).toLocaleTimeString("en-IN", { hour: "numeric", minute: "2-digit", hour12: true, timeZone: "Asia/Kolkata" });
}

/** [first day, first day of next month) bounds of a "YYYY-MM" month, as date keys. */
export function monthBounds(month: string): { from: string; to: string } {
  const [y, m] = month.split("-").map(Number);
  const next = m === 12 ? `${y + 1}-01` : `${y}-${String(m + 1).padStart(2, "0")}`;
  return { from: `${month}-01`, to: `${next}-01` };
}
export function shiftMonth(month: string, delta: number): string {
  const [y, m] = month.split("-").map(Number);
  const idx = y * 12 + (m - 1) + delta;
  return `${Math.floor(idx / 12)}-${String((idx % 12) + 1).padStart(2, "0")}`;
}
export const currentMonthIST = (now = new Date()) => istDateKey(now.toISOString()).slice(0, 7);

/** A month grid: weeks (Monday first) of day keys; null pads the ends. */
export function calendarWeeks(month: string): (string | null)[][] {
  const [y, m] = month.split("-").map(Number);
  const first = new Date(Date.UTC(y, m - 1, 1));
  const days = new Date(Date.UTC(y, m, 0)).getUTCDate();
  const lead = (first.getUTCDay() + 6) % 7; // Monday = 0
  const cells: (string | null)[] = Array(lead).fill(null);
  for (let d = 1; d <= days; d++) cells.push(`${month}-${String(d).padStart(2, "0")}`);
  while (cells.length % 7) cells.push(null);
  const weeks: (string | null)[][] = [];
  for (let i = 0; i < cells.length; i += 7) weeks.push(cells.slice(i, i + 7));
  return weeks;
}

/** Groups posts by IST day, newest day first; within a day, oldest first (a day reads in order). */
export function groupByDay<T extends { publishedAt: string }>(posts: T[]): { day: string; posts: T[] }[] {
  const map = new Map<string, T[]>();
  for (const p of posts) {
    const k = istDateKey(p.publishedAt);
    map.set(k, [...(map.get(k) ?? []), p]);
  }
  return [...map.entries()]
    .sort(([a], [b]) => (a < b ? 1 : -1))
    .map(([day, list]) => ({ day, posts: list.sort((a, b) => (a.publishedAt < b.publishedAt ? -1 : 1)) }));
}

/** Escapes % _ and \ so a typed search is matched literally by ILIKE. */
export function likePattern(term: string): string {
  return `%${term.trim().slice(0, 80).replace(/[\\%_]/g, (c) => `\\${c}`)}%`;
}
