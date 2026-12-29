"use server";

import { isUuid } from "@/lib/media";
import { getMemberContext, GENERIC_FAILURE, NOT_SIGNED_IN, type ActionResult } from "@/lib/server/context";

/** RLS lets people update only the read_at of their OWN notifications. */
export async function markNotificationsRead(ids: string[]): Promise<ActionResult> {
  const ctx = await getMemberContext();
  if (!ctx) return NOT_SIGNED_IN;
  const clean = ids.filter(isUuid).slice(0, 100);
  if (!clean.length) return { ok: true };
  const { error } = await ctx.supabase.from("notifications").update({ read_at: new Date().toISOString() }).in("id", clean).is("read_at", null);
  return error ? GENERIC_FAILURE("That couldn't be saved.") : { ok: true };
}
