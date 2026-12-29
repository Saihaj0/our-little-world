/** Pure helpers for "Same Sky, Different Places". No network, no clock of its own — everything takes `now`. */

export interface Coords { lat: number; lng: number }

/** Great-circle distance in km (Haversine). */
export function haversineKm(a: Coords, b: Coords): number {
  const R = 6371.0088;
  const rad = (d: number) => (d * Math.PI) / 180;
  const dLat = rad(b.lat - a.lat);
  const dLng = rad(b.lng - a.lng);
  const h = Math.sin(dLat / 2) ** 2 + Math.cos(rad(a.lat)) * Math.cos(rad(b.lat)) * Math.sin(dLng / 2) ** 2;
  return 2 * R * Math.asin(Math.min(1, Math.sqrt(h)));
}

export function validCoords(lat: unknown, lng: unknown): boolean {
  return typeof lat === "number" && typeof lng === "number" && Number.isFinite(lat) && Number.isFinite(lng) && lat >= -90 && lat <= 90 && lng >= -180 && lng <= 180;
}

/** "About 4,150 km" — rounded to the nearest 10 km (or 50 over 1,000), clearly approximate. Null when either side has no coordinates. */
export function describeDistance(a: Coords | null, b: Coords | null): string | null {
  if (!a || !b) return null;
  const km = haversineKm(a, b);
  if (km < 5) return "About the same place";
  const step = km >= 1000 ? 50 : 10;
  const rounded = Math.max(step, Math.round(km / step) * step);
  return `About ${rounded.toLocaleString("en-IN")} km apart`;
}

export function isValidTimezone(tz: unknown): tz is string {
  if (typeof tz !== "string" || tz.length === 0 || tz.length > 64) return false;
  try { new Intl.DateTimeFormat("en", { timeZone: tz }); return true; } catch { return false; }
}

/** Local clock for a time zone. */
export function localTime(tz: string, now: Date): { hour: number; minute: number; hourFraction: number; time: string; date: string; weekday: string } {
  const parts = new Intl.DateTimeFormat("en-GB", { timeZone: tz, hour: "2-digit", minute: "2-digit", hourCycle: "h23" }).formatToParts(now);
  const hour = Number(parts.find((p) => p.type === "hour")?.value ?? 0) % 24;
  const minute = Number(parts.find((p) => p.type === "minute")?.value ?? 0);
  return {
    hour, minute, hourFraction: hour + minute / 60,
    time: now.toLocaleTimeString("en-IN", { timeZone: tz, hour: "numeric", minute: "2-digit", hour12: true }),
    date: now.toLocaleDateString("en-IN", { timeZone: tz, day: "numeric", month: "long" }),
    weekday: now.toLocaleDateString("en-IN", { timeZone: tz, weekday: "long" }),
  };
}

export type SkyPhase = "night" | "sunrise" | "day" | "sunset";

/** An artistic (not astronomical) reading of the local hour. */
export function skyPhase(h: number): SkyPhase {
  if (h >= 5.5 && h < 7.5) return "sunrise";
  if (h >= 7.5 && h < 17.5) return "day";
  if (h >= 17.5 && h < 19.5) return "sunset";
  return "night";
}

// Colour keyframes by local hour: [hour, top, bottom]. Blended smoothly, wrapping around midnight.
const KEYFRAMES: [number, string, string][] = [
  [0, "#0b1030", "#2a1a4a"], [4.5, "#0d1236", "#33215a"], [5.5, "#2b2a63", "#d98a8f"],
  [6.5, "#f4a77c", "#ffd7a0"], [8, "#7ec3f0", "#cfe9fb"], [12, "#5fb4ee", "#d6edfb"],
  [16.5, "#78bdee", "#e6f1f7"], [17.75, "#f08a5d", "#ffc27d"], [18.75, "#b25a8c", "#f2956f"],
  [19.75, "#2d2358", "#7a3f7a"], [21, "#0e1233", "#2c1b4d"], [24, "#0b1030", "#2a1a4a"],
];
const hex = (c: string) => [1, 3, 5].map((i) => parseInt(c.slice(i, i + 2), 16));
const mix = (a: string, b: string, t: number) => "#" + hex(a).map((v, i) => Math.round(v + (hex(b)[i] - v) * t).toString(16).padStart(2, "0")).join("");

export function skyColors(h: number): { top: string; bottom: string } {
  const hour = ((h % 24) + 24) % 24;
  let i = 0;
  while (i < KEYFRAMES.length - 2 && hour >= KEYFRAMES[i + 1][0]) i++;
  const [h0, t0, b0] = KEYFRAMES[i];
  const [h1, t1, b1] = KEYFRAMES[i + 1];
  const t = h1 === h0 ? 0 : (hour - h0) / (h1 - h0);
  return { top: mix(t0, t1, t), bottom: mix(b0, b1, t) };
}

/** 0 = no stars (day) … 1 = full night. */
export function starVisibility(h: number): number {
  const hour = ((h % 24) + 24) % 24;
  if (hour >= 20.5 || hour < 4.5) return 1;
  if (hour >= 19 && hour < 20.5) return (hour - 19) / 1.5;
  if (hour >= 4.5 && hour < 6) return 1 - (hour - 4.5) / 1.5;
  return 0;
}

/** Sun arc across the day: returns 0..1 horizontal progress, or null when the sun is down. */
export function sunProgress(h: number): number | null {
  return h >= 6 && h <= 18 ? (h - 6) / 12 : null;
}

// ---- shared stargazing session ----
export interface SessionLike { startedAt: string; completedAt: string | null }
/** The shared-sky screen shows while a session is fresh: just started and waiting, or just completed. */
export function sessionIsLive(s: SessionLike, now: number): boolean {
  const started = new Date(s.startedAt).getTime();
  if (s.completedAt) return now - new Date(s.completedAt).getTime() < 20 * 60_000;
  return now - started < 10 * 60_000;
}

export function secondsUntil(iso: string, now: number): number {
  return Math.max(0, Math.round((new Date(iso).getTime() - now) / 1000));
}

/** A star's place in the sky, derived from its id so it never moves. Stays in the upper sky, clear of the horizon and the moon. */
export function starPosition(id: string): { x: number; y: number } {
  let h = 2166136261;
  for (let i = 0; i < id.length; i++) { h ^= id.charCodeAt(i); h = Math.imul(h, 16777619); }
  const r1 = ((h >>> 0) % 10000) / 10000;
  h = Math.imul(h ^ (h >>> 15), 2246822507); h = Math.imul(h ^ (h >>> 13), 3266489909); h ^= h >>> 16;
  const r2 = ((h >>> 0) % 10000) / 10000;
  return { x: 6 + r1 * 88, y: 8 + r2 * 52 };
}

/** A few well-known cities as a typing convenience. Coordinates are deliberately coarse. */
export const CITY_SUGGESTIONS: { name: string; tz: string; lat: number; lng: number }[] = [
  { name: "Mumbai", tz: "Asia/Kolkata", lat: 19.08, lng: 72.88 }, { name: "Delhi", tz: "Asia/Kolkata", lat: 28.61, lng: 77.21 },
  { name: "Bengaluru", tz: "Asia/Kolkata", lat: 12.97, lng: 77.59 }, { name: "Chennai", tz: "Asia/Kolkata", lat: 13.08, lng: 80.27 },
  { name: "Kolkata", tz: "Asia/Kolkata", lat: 22.57, lng: 88.36 }, { name: "Hyderabad", tz: "Asia/Kolkata", lat: 17.39, lng: 78.49 },
  { name: "Pune", tz: "Asia/Kolkata", lat: 18.52, lng: 73.86 }, { name: "Ahmedabad", tz: "Asia/Kolkata", lat: 23.02, lng: 72.57 },
  { name: "Jaipur", tz: "Asia/Kolkata", lat: 26.91, lng: 75.79 }, { name: "Chandigarh", tz: "Asia/Kolkata", lat: 30.73, lng: 76.78 },
  { name: "Dubai", tz: "Asia/Dubai", lat: 25.2, lng: 55.27 }, { name: "Singapore", tz: "Asia/Singapore", lat: 1.35, lng: 103.82 },
  { name: "Tokyo", tz: "Asia/Tokyo", lat: 35.68, lng: 139.65 }, { name: "London", tz: "Europe/London", lat: 51.51, lng: -0.13 },
  { name: "Paris", tz: "Europe/Paris", lat: 48.86, lng: 2.35 }, { name: "Berlin", tz: "Europe/Berlin", lat: 52.52, lng: 13.4 },
  { name: "New York", tz: "America/New_York", lat: 40.71, lng: -74.01 }, { name: "San Francisco", tz: "America/Los_Angeles", lat: 37.77, lng: -122.42 },
  { name: "Toronto", tz: "America/Toronto", lat: 43.65, lng: -79.38 }, { name: "Sydney", tz: "Australia/Sydney", lat: -33.87, lng: 151.21 },
];
