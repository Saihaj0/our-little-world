/** Our Little Characters: the catalogue of looks, keepsakes and room furniture, plus how the characters react to the world. Pure, no I/O. */
import { milestoneDate, isAnniversary, type CalendarDate } from "./monthsary.ts";

export type PersonKey = "saihaj" | "dumbo";
export type BaseCharacter = "brown_bear" | "cream_bear";
export const BASE_FOR: Record<PersonKey, BaseCharacter> = { saihaj: "brown_bear", dumbo: "cream_bear" };

export interface Option { id: string; label: string; /** keepsake that must be unlocked before this can be worn */ requires?: string }

export const OUTFITS: Option[] = [
  { id: "casual", label: "Everyday tee" }, { id: "hoodie", label: "Cosy hoodie" }, { id: "pyjamas", label: "Pyjamas" },
  { id: "sweater", label: "Knit sweater" }, { id: "date_night", label: "Date-night outfit" }, { id: "matching", label: "Matching outfit", requires: "matching_outfit" },
];
export const ACCESSORIES: Option[] = [
  { id: "scarf", label: "Scarf" }, { id: "glasses", label: "Glasses" }, { id: "bow", label: "Hair bow" },
  { id: "flower_crown", label: "Flower crown" }, { id: "beanie", label: "Beanie" }, { id: "heart_pin", label: "Golden heart pin", requires: "golden_heart" },
];
export const HELD_ITEMS: Option[] = [
  { id: "balloon", label: "Balloon" }, { id: "book", label: "Book" }, { id: "flower", label: "Flower" }, { id: "mug", label: "Warm mug" },
  { id: "camera", label: "Polaroid camera", requires: "polaroid_camera" }, { id: "suitcase", label: "Travel suitcase", requires: "travel_suitcase" },
];
export const EXPRESSIONS: Option[] = [
  { id: "happy", label: "Happy" }, { id: "shy", label: "Shy" }, { id: "sleepy", label: "Sleepy" }, { id: "loving", label: "Loving" }, { id: "excited", label: "Excited" },
];
export const BACKGROUNDS: Option[] = [
  { id: "none", label: "None" }, { id: "dawn", label: "Dawn" }, { id: "night", label: "Starry night" }, { id: "blossom", label: "Blossom" }, { id: "cosy", label: "Cosy" },
];
export const MAX_ACCESSORIES = 3;

export interface Look {
  base: BaseCharacter; outfit: string; accessories: string[]; held: string | null; expression: string; background: string;
}
export const defaultLook = (p: PersonKey): Look => ({ base: BASE_FOR[p], outfit: "casual", accessories: [], held: null, expression: "happy", background: "none" });

const ids = (o: Option[]) => new Set(o.map((x) => x.id));
/** Cleans an untrusted look: unknown values fall back, extras are dropped. The database re-checks everything, including locked items. */
export function sanitizeLook(p: PersonKey, raw: Partial<{ outfit: unknown; accessories: unknown; held: unknown; expression: unknown; background: unknown }>): Look {
  const d = defaultLook(p);
  const acc = Array.isArray(raw.accessories) ? [...new Set(raw.accessories.filter((a): a is string => typeof a === "string" && ids(ACCESSORIES).has(a)))].slice(0, MAX_ACCESSORIES) : [];
  return {
    base: d.base,
    outfit: typeof raw.outfit === "string" && ids(OUTFITS).has(raw.outfit) ? raw.outfit : d.outfit,
    accessories: acc,
    held: typeof raw.held === "string" && ids(HELD_ITEMS).has(raw.held) ? raw.held : null,
    expression: typeof raw.expression === "string" && ids(EXPRESSIONS).has(raw.expression) ? raw.expression : d.expression,
    background: typeof raw.background === "string" && ids(BACKGROUNDS).has(raw.background) ? raw.background : d.background,
  };
}
/** Items in a look that need a keepsake that isn't unlocked. */
export function lockedItemsIn(look: Look, unlocked: ReadonlySet<string>): string[] {
  const all = [...OUTFITS, ...ACCESSORIES, ...HELD_ITEMS];
  const worn = [look.outfit, look.held, ...look.accessories].filter((x): x is string => !!x);
  return worn.filter((w) => { const r = all.find((o) => o.id === w)?.requires; return r && !unlocked.has(r); });
}

// ---- keepsakes (mirrors the database catalogue; a test compares them) -----
export interface Keepsake { id: string; name: string; description: string; unlock: string; eventKey: string; grantsItem: string | null; roomItem: boolean }
export const KEEPSAKES: Keepsake[] = [
  { id: "polaroid_camera", name: "Polaroid camera", description: "For the little moments worth keeping.", unlock: "Unlocked when the first moment is shared in A Day in My Life.", eventKey: "first_diary_entry", grantsItem: "camera", roomItem: true },
  { id: "little_mailbox", name: "Little mailbox", description: "Somewhere for the words you leave each other.", unlock: "Unlocked when the first reply is sealed.", eventKey: "first_reply", grantsItem: null, roomItem: true },
  { id: "framed_photograph", name: "Framed photograph", description: "A memory, remembered twice.", unlock: "Unlocked when the first memory is restored together.", eventKey: "first_restoration", grantsItem: null, roomItem: true },
  { id: "moon_decoration", name: "Moon decoration", description: "The same moon, hung in a little room.", unlock: "Unlocked after the first stargazing moment you share.", eventKey: "first_stargazing", grantsItem: null, roomItem: true },
  { id: "golden_star", name: "Golden star", description: "A wish that came true.", unlock: "Unlocked when the first wish is marked as fulfilled.", eventKey: "first_wish_fulfilled", grantsItem: null, roomItem: true },
  { id: "matching_outfit", name: "Matching outfits", description: "Two little coordinated sets, for a day that deserves them.", unlock: "Unlocked when the first monthsary letter opens.", eventKey: "first_monthsary", grantsItem: "matching", roomItem: false },
  { id: "golden_heart", name: "Golden heart", description: "For a whole year of us.", unlock: "Unlocked on your first anniversary.", eventKey: "first_anniversary", grantsItem: "heart_pin", roomItem: true },
  { id: "travel_suitcase", name: "Travel suitcase", description: "For the days the distance was crossed.", unlock: "Unlocked when a reunion is confirmed by one of you.", eventKey: "first_reunion", grantsItem: "suitcase", roomItem: true },
];

// ---- the room -------------------------------------------------------------
export interface Furniture { id: string; label: string }
export const FURNITURE: Furniture[] = [
  { id: "window", label: "Window" }, { id: "sofa", label: "Small sofa" }, { id: "bookshelf", label: "Bookshelf" }, { id: "bed", label: "Bed" },
  { id: "rug", label: "Rug" }, { id: "plant", label: "Plant" }, { id: "tall_plant", label: "Tall plant" }, { id: "lamp", label: "Lamp" }, { id: "fairy_lights", label: "Fairy lights" },
];
export interface Placed { item: string; x: number; y: number }
export const ROOM_MAX_ITEMS = 24;
/** What a brand-new room looks like before anyone rearranges it. */
export const DEFAULT_ROOM: Placed[] = [
  { item: "window", x: 50, y: 24 }, { item: "fairy_lights", x: 50, y: 8 }, { item: "bookshelf", x: 14, y: 52 }, { item: "sofa", x: 66, y: 66 },
  { item: "rug", x: 40, y: 88 }, { item: "plant", x: 90, y: 60 },
];
export function roomItemLabel(id: string): string {
  return FURNITURE.find((f) => f.id === id)?.label ?? KEEPSAKES.find((k) => k.id === id)?.name ?? id;
}
export function availableRoomItems(unlocked: ReadonlySet<string>): string[] {
  return [...FURNITURE.map((f) => f.id), ...KEEPSAKES.filter((k) => k.roomItem && unlocked.has(k.id)).map((k) => k.id)];
}
/** Same rules as save_room_layout() in the database. */
export function validateRoom(layout: unknown, available: ReadonlySet<string>): { ok: true; layout: Placed[] } | { ok: false; error: string } {
  if (!Array.isArray(layout) || layout.length > ROOM_MAX_ITEMS) return { ok: false, error: "That room has too many things in it." };
  const seen = new Set<string>(); const out: Placed[] = [];
  for (const e of layout) {
    if (!e || typeof e !== "object" || Array.isArray(e)) return { ok: false, error: "That arrangement isn't valid." };
    const { item, x, y, ...rest } = e as Record<string, unknown>;
    if (Object.keys(rest).length || typeof item !== "string" || typeof x !== "number" || typeof y !== "number" || !Number.isFinite(x) || !Number.isFinite(y) || x < 0 || x > 100 || y < 0 || y > 100) return { ok: false, error: "That arrangement isn't valid." };
    if (seen.has(item)) return { ok: false, error: "Each thing can be placed once." };
    if (!available.has(item)) return { ok: false, error: "That keepsake isn't unlocked yet." };
    seen.add(item); out.push({ item, x: Math.round(x * 10) / 10, y: Math.round(y * 10) / 10 });
  }
  return { ok: true, layout: out };
}

// ---- how the characters respond to the world ------------------------------
export type Pose = "idle" | "greet" | "wave" | "sleep" | "hug" | "hold_hands" | "celebrate" | "stargaze" | "look";
export type SceneEvent = "tap" | "monthsary" | "anniversary" | "stargaze" | "restoration" | "reunion" | null;
export type DayPart = "morning" | "day" | "evening" | "night";

/** The hour in India (the site's clock), 0-23. */
export const hourIST = (now: Date): number => Number(new Intl.DateTimeFormat("en-GB", { hour: "2-digit", hour12: false, timeZone: "Asia/Kolkata" }).format(now)) % 24;
export function dayPartFor(hour: number): DayPart { return hour >= 5 && hour < 11 ? "morning" : hour >= 11 && hour < 18 ? "day" : hour >= 18 && hour < 22 ? "evening" : "night"; }

/** What the pair should be doing. Never sad, sick or neglected — and nothing here looks at how long anyone has been away. */
export function sceneFor(part: DayPart, event: SceneEvent): { pose: Pose; override: Partial<Look> | null; caption: string; extras: ("cake" | "balloons" | "moon" | "photo" | "hearts" | "suitcase")[] } {
  switch (event) {
    case "tap": return { pose: "hug", override: null, caption: "A little hug, sent with love.", extras: ["hearts"] };
    case "monthsary": return { pose: "celebrate", override: null, caption: "Happy monthsary!", extras: ["cake", "balloons"] };
    case "anniversary": return { pose: "celebrate", override: { outfit: "date_night" }, caption: "Happy anniversary!", extras: ["cake", "balloons", "hearts"] };
    case "stargaze": return { pose: "stargaze", override: null, caption: "Under the same moon.", extras: ["moon"] };
    case "restoration": return { pose: "look", override: null, caption: "Remembering it together.", extras: ["photo"] };
    case "reunion": return { pose: "hold_hands", override: null, caption: "Together again.", extras: ["suitcase", "hearts"] };
  }
  if (part === "morning") return { pose: "greet", override: null, caption: "Good morning ☀️", extras: [] };
  if (part === "night") return { pose: "sleep", override: { outfit: "pyjamas", expression: "sleepy" }, caption: "Sleeping peacefully 🌙", extras: [] };
  if (part === "evening") return { pose: "hold_hands", override: null, caption: "A quiet evening together.", extras: [] };
  return { pose: "idle", override: null, caption: "Two little versions of us.", extras: [] };
}

/** Today (IST) as a calendar date. */
export function todayIST(now: Date): CalendarDate {
  const p = new Intl.DateTimeFormat("en-CA", { year: "numeric", month: "2-digit", day: "2-digit", timeZone: "Asia/Kolkata" }).format(now).split("-").map(Number);
  return { year: p[0], month: p[1], day: p[2] };
}
/** A real calendar-derived celebration for today, or null. Uses the start date the relationship was set up with. */
export function celebrationToday(start: CalendarDate, now: Date, horizonMonths = 600): "monthsary" | "anniversary" | null {
  const t = todayIST(now);
  const monthsSince = (t.year - start.year) * 12 + (t.month - start.month);
  if (monthsSince < 1 || monthsSince > horizonMonths) return null;
  const d = milestoneDate(start, monthsSince);
  if (d.year !== t.year || d.month !== t.month || d.day !== t.day) return null;
  return isAnniversary(monthsSince) ? "anniversary" : "monthsary";
}
