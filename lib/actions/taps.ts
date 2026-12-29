"use server";

import { after } from "next/server";
import { isUuid } from "@/lib/media";
import { isTapType } from "@/lib/taps";
import { getMemberContext, GENERIC_FAILURE, NOT_SIGNED_IN, type ActionResult } from "@/lib/server/context";
import { flushPush } from "@/lib/server/push";

/** Sends a tap. Success is reported ONLY after the database has stored it. */
export async function sendTap(input: { type: string; token: string }): Promise<ActionResult<{ tapId: string }>> {
  const ctx = await getMemberContext();
  if (!ctx) return NOT_SIGNED_IN;
  if (!isTapType(input.type) || !isUuid(input.token)) return GENERIC_FAILURE("That tap couldn't be sent.");
  if (!ctx.otherUserId) return { ok: false, error: "Your person hasn't joined yet — the world is still being set up." };

  const { data, error } = await ctx.supabase.rpc("send_tap", { tap: input.type, token: input.token });
  if (error) {
    if (error.message.includes("rate_limited")) return { ok: false, error: "Take a little breath — that's a lot of love in a short while. Try again in a moment. 💗" };
    return GENERIC_FAILURE("That tap couldn't be sent.");
  }
  after(() => flushPush().catch(() => undefined)); // push never blocks or fails the tap
  return { ok: true, tapId: data as string };
}

export async function markTapsRead(ids: string[]): Promise<ActionResult> {
  const ctx = await getMemberContext();
  if (!ctx) return NOT_SIGNED_IN;
  const clean = ids.filter(isUuid).slice(0, 50);
  if (clean.length === 0) return { ok: true };
  const { error } = await ctx.supabase.from("little_taps").update({ read_at: new Date().toISOString() }).in("id", clean).is("read_at", null);
  return error ? GENERIC_FAILURE("That couldn't be saved.") : { ok: true };
}
