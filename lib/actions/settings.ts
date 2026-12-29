"use server";

import { revalidatePath } from "next/cache";
import { PREF_CATEGORIES } from "@/lib/notifications";
import { getMemberContext, GENERIC_FAILURE, NOT_SIGNED_IN, type ActionResult } from "@/lib/server/context";

export async function savePreferences(patch: Record<string, boolean>): Promise<ActionResult> {
  const ctx = await getMemberContext();
  if (!ctx) return NOT_SIGNED_IN;
  const allowed = new Set<string>([...PREF_CATEGORIES.map((c) => c.key), "push_enabled"]);
  const clean: Record<string, boolean> = {};
  for (const [k, v] of Object.entries(patch)) if (allowed.has(k) && typeof v === "boolean") clean[k] = v;
  const { error } = await ctx.supabase.from("notification_preferences").upsert({ user_id: ctx.userId, ...clean }, { onConflict: "user_id" });
  if (error) return GENERIC_FAILURE("That couldn't be saved.");
  revalidatePath("/settings");
  return { ok: true };
}

/** Called after the browser has asked permission and created a push subscription. */
export async function savePushSubscription(input: { endpoint: string; p256dh: string; auth: string; device?: string }): Promise<ActionResult> {
  const ctx = await getMemberContext();
  if (!ctx) return NOT_SIGNED_IN;
  const endpoint = String(input.endpoint ?? "");
  if (!endpoint.startsWith("https://") || endpoint.length > 1000 || !input.p256dh || !input.auth) return GENERIC_FAILURE("Notifications couldn't be turned on.");
  await ctx.supabase.from("push_subscriptions").delete().eq("endpoint", endpoint); // re-subscribing the same device replaces it
  const { error } = await ctx.supabase.from("push_subscriptions").insert({
    user_id: ctx.userId, endpoint, p256dh: input.p256dh, auth_secret: input.auth, device_info: String(input.device ?? "").slice(0, 200) || null,
  });
  if (error) return GENERIC_FAILURE("Notifications couldn't be turned on.");
  await ctx.supabase.from("notification_preferences").upsert({ user_id: ctx.userId, push_enabled: true }, { onConflict: "user_id" });
  revalidatePath("/settings");
  return { ok: true };
}

export async function removePushSubscription(endpoint: string): Promise<ActionResult> {
  const ctx = await getMemberContext();
  if (!ctx) return NOT_SIGNED_IN;
  await ctx.supabase.from("push_subscriptions").delete().eq("endpoint", endpoint);
  const { count } = await ctx.supabase.from("push_subscriptions").select("id", { count: "exact", head: true });
  if (!count) await ctx.supabase.from("notification_preferences").upsert({ user_id: ctx.userId, push_enabled: false }, { onConflict: "user_id" });
  revalidatePath("/settings");
  return { ok: true };
}
