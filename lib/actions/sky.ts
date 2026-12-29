"use server";

import { revalidatePath } from "next/cache";
import { after } from "next/server";
import { isUuid } from "@/lib/media";
import { isValidTimezone, validCoords } from "@/lib/sky";
import { getMemberContext, GENERIC_FAILURE, NOT_SIGNED_IN, type ActionResult } from "@/lib/server/context";
import { flushPush } from "@/lib/server/push";

const refresh = () => revalidatePath("/sky");
const push = () => after(() => flushPush().catch(() => undefined));

/** Voluntary, coarse location. Nothing is tracked; this only stores what the person types. */
export async function saveLocation(input: { city: string; timezone: string; lat?: number | null; lng?: number | null }): Promise<ActionResult> {
  const ctx = await getMemberContext();
  if (!ctx) return NOT_SIGNED_IN;
  const city = String(input.city ?? "").trim().slice(0, 80);
  if (!city) return { ok: false, error: "Add the name of your city first." };
  if (!isValidTimezone(input.timezone)) return { ok: false, error: "Please choose a time zone from the list." };
  const hasCoords = input.lat != null || input.lng != null;
  if (hasCoords && !validCoords(input.lat, input.lng)) return { ok: false, error: "Those coordinates don't look right. You can leave them empty." };
  const { error } = await ctx.supabase.from("profiles").update({
    city_name: city, timezone: input.timezone, latitude: hasCoords ? input.lat : null, longitude: hasCoords ? input.lng : null,
  }).eq("id", ctx.userId);
  if (error) return GENERIC_FAILURE("That couldn't be saved.");
  refresh();
  return { ok: true };
}

/** Stop sharing: removes the city and coordinates (the time zone stays, as it's needed for the clock). */
export async function clearLocation(): Promise<ActionResult> {
  const ctx = await getMemberContext();
  if (!ctx) return NOT_SIGNED_IN;
  const { error } = await ctx.supabase.from("profiles").update({ city_name: null, latitude: null, longitude: null }).eq("id", ctx.userId);
  if (error) return GENERIC_FAILURE("That couldn't be removed.");
  refresh();
  return { ok: true };
}

const RPC_MESSAGES: Record<string, string> = {
  rate_limited: "That's a lot of invitations in a short while — give it a little breath and try again later. 🌙",
  expired: "That invitation has drifted away. You can send a new one any time.",
  not_pending: "That invitation has already been answered.",
  no_partner: "Your person hasn't joined yet — the world is still being set up.",
  session_over: "That stargazing moment has passed. Start a new one whenever you like.",
};
const friendly = (message: string, fallback: string) => ({ ok: false as const, error: RPC_MESSAGES[Object.keys(RPC_MESSAGES).find((k) => message.includes(k)) ?? ""] ?? fallback });

export async function inviteToSky(): Promise<ActionResult<{ invitationId: string }>> {
  const ctx = await getMemberContext();
  if (!ctx) return NOT_SIGNED_IN;
  const { data, error } = await ctx.supabase.rpc("invite_to_sky");
  if (error) return friendly(error.message, "That invitation couldn't be sent. Please try again.");
  push(); refresh();
  return { ok: true, invitationId: data as string };
}

export async function respondToSky(invitationId: string, accept: boolean): Promise<ActionResult<{ sessionId: string | null }>> {
  const ctx = await getMemberContext();
  if (!ctx) return NOT_SIGNED_IN;
  if (!isUuid(invitationId)) return GENERIC_FAILURE("That couldn't be answered.");
  const { data, error } = await ctx.supabase.rpc("respond_to_sky", { inv: invitationId, accept });
  if (error) return friendly(error.message, "That couldn't be answered. Please try again.");
  push(); refresh();
  return { ok: true, sessionId: (data as string | null) ?? null };
}

export async function cancelSkyInvitation(invitationId: string): Promise<ActionResult> {
  const ctx = await getMemberContext();
  if (!ctx) return NOT_SIGNED_IN;
  if (!isUuid(invitationId)) return GENERIC_FAILURE("That couldn't be withdrawn.");
  const { error } = await ctx.supabase.rpc("cancel_sky_invitation", { inv: invitationId });
  if (error) return GENERIC_FAILURE("That couldn't be withdrawn.");
  refresh();
  return { ok: true };
}

/** Arrive in a shared sky. Returns whether both of you are now there. */
export async function joinSkySession(sessionId: string): Promise<ActionResult<{ bothHere: boolean }>> {
  const ctx = await getMemberContext();
  if (!ctx) return NOT_SIGNED_IN;
  if (!isUuid(sessionId)) return GENERIC_FAILURE("That couldn't be joined.");
  const { data, error } = await ctx.supabase.rpc("join_sky_session", { sess: sessionId });
  if (error) return friendly(error.message, "The shared sky couldn't be opened just now.");
  return { ok: true, bothHere: data === true };
}

export async function makeWish(input: { content: string; clientToken: string }): Promise<ActionResult<{ wishId: string }>> {
  const ctx = await getMemberContext();
  if (!ctx) return NOT_SIGNED_IN;
  const content = String(input.content ?? "").trim();
  if (!content) return { ok: false, error: "Write your wish first. ⭐" };
  if (content.length > 500) return { ok: false, error: "That's a big wish! Try keeping it under 500 characters." };
  if (!isUuid(input.clientToken)) return GENERIC_FAILURE("That wish couldn't be saved.");
  const { data, error } = await ctx.supabase
    .from("wishes").insert({ relationship_id: ctx.relationshipId, author_id: ctx.userId, content, client_token: input.clientToken })
    .select("id").single();
  if (error?.code === "23505") {
    const { data: existing } = await ctx.supabase.from("wishes").select("id").eq("author_id", ctx.userId).eq("client_token", input.clientToken).maybeSingle();
    if (existing) return { ok: true, wishId: existing.id };
  }
  if (error || !data) return GENERIC_FAILURE("That wish couldn't be saved.");
  push(); refresh();
  return { ok: true, wishId: data.id };
}

export async function setWishFulfilled(wishId: string, fulfilled: boolean): Promise<ActionResult> {
  const ctx = await getMemberContext();
  if (!ctx) return NOT_SIGNED_IN;
  if (!isUuid(wishId)) return GENERIC_FAILURE("That couldn't be saved.");
  const { error } = await ctx.supabase.from("wishes").update({ fulfilled_at: fulfilled ? new Date().toISOString() : null }).eq("id", wishId);
  if (error) return GENERIC_FAILURE("That couldn't be saved.");
  push(); refresh();
  return { ok: true };
}

export async function deleteWish(wishId: string): Promise<ActionResult> {
  const ctx = await getMemberContext();
  if (!ctx) return NOT_SIGNED_IN;
  if (!isUuid(wishId)) return GENERIC_FAILURE("That couldn't be removed.");
  const { data: files } = await ctx.supabase.from("media_attachments").select("storage_path").eq("wish_id", wishId);
  const { error, count } = await ctx.supabase.from("wishes").delete({ count: "exact" }).eq("id", wishId);
  if (error || !count) return GENERIC_FAILURE("That couldn't be removed.");
  if (files?.length) await ctx.supabase.storage.from("media").remove(files.map((f) => f.storage_path));
  refresh();
  return { ok: true };
}
