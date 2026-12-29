/** Pure helpers for the Memory Restoration Room. */

/** The ten suggested questions, in order. Copied into each restoration so the creator can drop some or add their own. */
export const DEFAULT_QUESTIONS = [
  "What do you remember most about this moment?",
  "What were you feeling at that time?",
  "What happened before this photograph was taken?",
  "What happened afterwards?",
  "What were we talking about?",
  "What made you laugh or smile that day?",
  "Is there something about this moment that the photograph doesn't show?",
  "What is one little detail you never want to forget?",
  "If you could relive one minute from that day, which minute would it be?",
  "Is there anything you wanted to tell me that day but didn't?",
] as const;

export const DATE_PRECISIONS = ["unknown", "exact", "month", "year", "approximate"] as const;
export type DatePrecision = (typeof DATE_PRECISIONS)[number];
export const isDatePrecision = (v: unknown): v is DatePrecision => typeof v === "string" && (DATE_PRECISIONS as readonly string[]).includes(v);

export const MAX_CUSTOM_QUESTIONS = 5;
export const MAX_ANSWER_LENGTH = 3000;
export const MAX_CAPTION_LENGTH = 1000;

const MONTHS = ["January", "February", "March", "April", "May", "June", "July", "August", "September", "October", "November", "December"];

/** A date as it was remembered: exact, month-only, year-only, or in the person's own words. Never invents precision. */
export function describeMemoryDate(date: string | null, precision: string, approx: string | null): string | null {
  if (precision === "approximate" && approx?.trim()) return approx.trim();
  if (!date || precision === "unknown") return null;
  const [y, m, d] = date.split("-").map(Number);
  if (!y || !m || !d) return null;
  if (precision === "year") return String(y);
  if (precision === "month") return `${MONTHS[m - 1]} ${y}`;
  return `${d} ${MONTHS[m - 1]} ${y}`;
}

export type RestorationStage = "draft" | "waiting_for_me" | "waiting_for_them" | "completed";
/** Where a restoration stands from one person's point of view. */
export function stageFor(status: string, iSubmitted: boolean): RestorationStage {
  if (status === "completed") return "completed";
  if (status === "draft") return "draft";
  return iSubmitted ? "waiting_for_them" : "waiting_for_me";
}

/** "Saihaj has written his side of the story." / "Dumbo's little memories are still waiting to be added." */
export function perspectiveStatus(name: string, submitted: boolean): string {
  return submitted ? `${name} has written ${name === "Saihaj" ? "his" : "her"} side of the story.` : `${name}'s little memories are still waiting to be added.`;
}

export interface CleanQuestions { ok: true; questions: { text: string; custom: boolean }[] }
/** Picks suggested questions by index and adds custom ones; trims, de-duplicates, enforces limits. */
export function buildQuestionList(selectedDefaults: number[], custom: string[]): CleanQuestions | { ok: false; error: string } {
  const picked = [...new Set(selectedDefaults)].filter((i) => Number.isInteger(i) && i >= 0 && i < DEFAULT_QUESTIONS.length).sort((a, b) => a - b);
  const extras = custom.map((q) => q.trim()).filter(Boolean);
  if (extras.length > MAX_CUSTOM_QUESTIONS) return { ok: false, error: `Up to ${MAX_CUSTOM_QUESTIONS} custom questions, please.` };
  if (extras.some((q) => q.length > 300)) return { ok: false, error: "Custom questions can be up to 300 characters." };
  const questions = [...picked.map((i) => ({ text: DEFAULT_QUESTIONS[i] as string, custom: false })), ...extras.map((text) => ({ text, custom: true }))];
  if (questions.length === 0) return { ok: false, error: "Choose at least one question." };
  return { ok: true, questions };
}

/** Must match the CHECK on memory_restorations.static_photo_src (a test compares them). */
export const STATIC_PHOTO_RE = /^\/photos\/[A-Za-z0-9 ._()-]{1,160}$/;
export const isValidStaticPhoto = (src: unknown): src is string => typeof src === "string" && STATIC_PHOTO_RE.test(src) && !src.includes("..");
