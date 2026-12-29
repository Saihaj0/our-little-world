/** The five little taps. The wording here MUST match send_tap() in migration
 *  0005 (a unit test reads the SQL file and checks it). */
export const TAP_TYPES = ["thinking", "hug", "kiss", "missing", "love"] as const;
export type TapType = (typeof TAP_TYPES)[number];

export const TAPS: Record<TapType, { icon: string; label: string; title: string; message: (senderName: string) => string }> = {
  thinking: { icon: "❤️", label: "Thinking of you", title: "Thinking of you", message: (n) => `${n} is thinking about you. ❤️` },
  hug: { icon: "🫂", label: "A little hug", title: "A little hug", message: () => "Someone wishes they could hug you right now." },
  kiss: { icon: "💋", label: "Kiss delivery", title: "Kiss delivery", message: () => "A little kiss delivery from your favourite person." },
  missing: { icon: "🥺", label: "Missing you", title: "Missing you", message: () => "You're being missed a little extra today." },
  love: { icon: "🧿", label: "Little love", title: "Little love", message: () => "Just a little reminder that you're loved." },
};

export function isTapType(value: unknown): value is TapType {
  return typeof value === "string" && (TAP_TYPES as readonly string[]).includes(value);
}
