import "server-only";
import * as webpush from "web-push";
import { buildPushPayload } from "@/lib/notifications";
import { createSupabaseAdminClient } from "@/lib/supabase/admin";

/** Push needs a VAPID key pair (see README). Without it, in-app notifications still work. */
export function pushConfigured(): boolean {
  return !!(publicVapidKey() && process.env.VAPID_PRIVATE_KEY && process.env.VAPID_SUBJECT);
}
export function publicVapidKey(): string | null {
  return process.env.NEXT_PUBLIC_VAPID_PUBLIC_KEY ?? process.env.VAPID_PUBLIC_KEY ?? null;
}

/**
 * Sends a Web Push for every recent notification that hasn't been pushed yet,
 * to the recipient's subscribed devices — but only if they have push switched
 * on. Every notification is marked as handled, so nothing is ever pushed twice.
 * Safe to call as often as you like; uses the service role (server only).
 */
export async function flushPush(): Promise<{ sent: number }> {
  if (!pushConfigured()) return { sent: 0 };
  webpush.setVapidDetails(process.env.VAPID_SUBJECT!, publicVapidKey()!, process.env.VAPID_PRIVATE_KEY!);
  const admin = createSupabaseAdminClient();

  const { data: pending } = await admin
    .from("notifications")
    .select("id, recipient_id, title, message, notification_type, related_entity_type, related_entity_id")
    .is("push_sent_at", null)
    .gte("created_at", new Date(Date.now() - 3600_000).toISOString())
    .order("created_at")
    .limit(50);
  if (!pending?.length) return { sent: 0 };

  const recipients = [...new Set(pending.map((n) => n.recipient_id))];
  const [{ data: prefs }, { data: subs }] = await Promise.all([
    admin.from("notification_preferences").select("user_id, push_enabled").in("user_id", recipients),
    admin.from("push_subscriptions").select("id, user_id, endpoint, p256dh, auth_secret").in("user_id", recipients),
  ]);
  const pushOn = new Set((prefs ?? []).filter((p) => p.push_enabled).map((p) => p.user_id));

  let sent = 0;
  const handled: string[] = [];
  for (const n of pending) {
    const targets = pushOn.has(n.recipient_id) ? (subs ?? []).filter((s) => s.user_id === n.recipient_id) : [];
    let transientFailure = false;
    for (const s of targets) {
      try {
        await webpush.sendNotification(
          { endpoint: s.endpoint, keys: { p256dh: s.p256dh, auth: s.auth_secret } },
          JSON.stringify(buildPushPayload(n)),
          { TTL: 3600, urgency: "normal" },
        );
        sent++;
      } catch (err) {
        const status = (err as { statusCode?: number }).statusCode;
        if (status === 404 || status === 410) await admin.from("push_subscriptions").delete().eq("id", s.id); // device gone
        else transientFailure = true;
      }
    }
    if (!transientFailure) handled.push(n.id);
  }
  if (handled.length) await admin.from("notifications").update({ push_sent_at: new Date().toISOString() }).in("id", handled);
  return { sent };
}
