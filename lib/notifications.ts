/** Notification categories, where each kind of notification leads, and the push payload. */

export const PREF_CATEGORIES = [
  { key: "taps_enabled", label: "Little taps", hint: "A hug, a kiss, a “thinking of you”." },
  { key: "letters_enabled", label: "Letters", hint: "When a new monthsary letter unlocks." },
  { key: "replies_enabled", label: "Replies", hint: "When someone leaves a little something." },
  { key: "sky_enabled", label: "Stargazing", hint: "Invitations to look at the sky together." },
  { key: "diary_enabled", label: "Diary updates", hint: "New moments and replies in A Day in My Life." },
  { key: "restorations_enabled", label: "Memory restoration", hint: "Invitations and finished memories." },
  { key: "collectibles_enabled", label: "Keepsakes", hint: "When a little keepsake is unlocked." },
] as const;
export type PrefKey = (typeof PREF_CATEGORIES)[number]["key"];

export interface NotificationLike {
  id: string;
  title: string;
  message: string;
  notification_type: string;
  related_entity_type: string | null;
  related_entity_id: string | null;
}

export function notificationHref(type: string, entityId: string | null): string {
  switch (type) {
    case "tap": return "/taps";
    case "monthsary_letter": return "/monthsary";
    case "reply": return "/replies";
    case "sky_invitation": return "/sky";
    case "wish": return "/sky";
    case "restoration_invite":
    case "restoration_ready": return entityId ? `/restoration/${entityId}` : "/restoration";
    case "collectible": return "/characters/collection";
    case "diary_post":
    case "diary_reply": return "/diary";
    case "collectible": return "/characters/collection";
    default: return "/";
  }
}

export function notificationIcon(type: string): string {
  return ({ tap: "💗", monthsary_letter: "💌", reply: "✍️", sky_invitation: "🌙", wish: "⭐", restoration_invite: "📷", restoration_ready: "📷", diary_post: "📸", diary_reply: "📸", collectible: "🧸" } as Record<string, string>)[type] ?? "✨";
}

/** What a push shows. Deliberately only the notification's own short text — never letter content. */
export function buildPushPayload(n: NotificationLike): { title: string; body: string; url: string; tag: string } {
  return { title: n.title, body: n.message, url: notificationHref(n.notification_type, n.related_entity_id), tag: n.id };
}

export function timeAgo(iso: string, now = Date.now()): string {
  const s = Math.max(0, Math.round((now - new Date(iso).getTime()) / 1000));
  if (s < 60) return "just now";
  if (s < 3600) return `${Math.floor(s / 60)} min ago`;
  if (s < 86400) return `${Math.floor(s / 3600)} h ago`;
  if (s < 7 * 86400) return `${Math.floor(s / 86400)} d ago`;
  return new Date(iso).toLocaleDateString("en-IN", { day: "numeric", month: "short", timeZone: "Asia/Kolkata" });
}
