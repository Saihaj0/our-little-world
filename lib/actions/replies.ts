"use server";

import { revalidatePath } from "next/cache";
import { getReplyTarget } from "@/lib/content/replyTargets";
import { isUuid } from "@/lib/media";
import { getMemberContext, GENERIC_FAILURE, NOT_SIGNED_IN, type ActionResult } from "@/lib/server/context";
import { hydrateReplies, type ReplyView } from "@/lib/server/replies";

export type { ReplyView };

export type ReplyTarget =
  | { kind: "static"; staticKind: "letter" | "memory" | "story"; key: string }
  | { kind: "monthsary"; letterId: string }
  | { kind: "post"; postId: string }
  | { kind: "restoration"; restorationId: string };

const MAX_LEN = 10000;

function targetColumns(target: ReplyTarget): Record<string, string> | null {
  if (target.kind === "restoration") return isUuid(target.restorationId) ? { restoration_id: target.restorationId } : null;
  if (target.kind === "post") return isUuid(target.postId) ? { post_id: target.postId } : null;
  if (target.kind === "monthsary") return isUuid(target.letterId) ? { monthsary_letter_id: target.letterId } : null;
  return getReplyTarget(target.staticKind, target.key) ? { static_kind: target.staticKind, static_key: target.key } : null;
}

/** Replies for one letter/memory/story: both people's sealed replies, plus your own drafts. */
export async function loadReplies(target: ReplyTarget): Promise<ActionResult<{ replies: ReplyView[] }>> {
  const ctx = await getMemberContext();
  if (!ctx) return NOT_SIGNED_IN;
  const cols = targetColumns(target);
  if (!cols) return GENERIC_FAILURE("Those words couldn't be found.");
  let q = ctx.supabase.from("replies").select("id, author_id, content, publication_status, created_at, published_at");
  for (const [k, v] of Object.entries(cols)) q = q.eq(k, v);
  const { data, error } = await q.order("created_at");
  if (error) return GENERIC_FAILURE("Those words couldn't be loaded.");
  return { ok: true, replies: await hydrateReplies(ctx, data ?? []) };
}

/** Create a draft (first save) or update an existing reply's words. `clientToken`
 *  makes a double-tap or a retry create only one reply. */
export async function saveReply(input: { target: ReplyTarget; content: string; replyId?: string; clientToken: string }): Promise<ActionResult<{ replyId: string }>> {
  const ctx = await getMemberContext();
  if (!ctx) return NOT_SIGNED_IN;
  const content = String(input.content ?? "");
  if (content.length > MAX_LEN) return { ok: false, error: "That's a little too long to fit on one page." };

  if (input.replyId) {
    if (!isUuid(input.replyId)) return GENERIC_FAILURE("That reply couldn't be saved.");
    const { error } = await ctx.supabase.from("replies").update({ content }).eq("id", input.replyId);
    if (error) return GENERIC_FAILURE("That reply couldn't be saved.");
    return { ok: true, replyId: input.replyId };
  }

  const cols = targetColumns(input.target);
  if (!cols || !isUuid(input.clientToken)) return GENERIC_FAILURE("That reply couldn't be saved.");
  const { data, error } = await ctx.supabase
    .from("replies")
    .insert({ relationship_id: ctx.relationshipId, author_id: ctx.userId, content, client_token: input.clientToken, ...cols })
    .select("id").single();
  if (error?.code === "23505") {
    // Same token again → this is a retry of a save that already worked.
    const { data: existing } = await ctx.supabase.from("replies").select("id").eq("author_id", ctx.userId).eq("client_token", input.clientToken).maybeSingle();
    if (existing) return { ok: true, replyId: existing.id };
  }
  if (error || !data) return GENERIC_FAILURE("That reply couldn't be saved.");
  return { ok: true, replyId: data.id };
}

/** Seal a reply: it becomes visible to the other person, who is notified (once). */
export async function sealReply(replyId: string): Promise<ActionResult> {
  const ctx = await getMemberContext();
  if (!ctx) return NOT_SIGNED_IN;
  if (!isUuid(replyId)) return GENERIC_FAILURE("That reply couldn't be sealed.");
  const { error } = await ctx.supabase.from("replies").update({ publication_status: "published" }).eq("id", replyId);
  if (error) return { ok: false, error: "Write at least a few words before sealing it. 💌" };
  revalidatePath("/replies");
  return { ok: true };
}

export async function deleteReply(replyId: string): Promise<ActionResult> {
  const ctx = await getMemberContext();
  if (!ctx) return NOT_SIGNED_IN;
  if (!isUuid(replyId)) return GENERIC_FAILURE("That couldn't be removed.");
  const { data: files } = await ctx.supabase.from("media_attachments").select("storage_path").eq("reply_id", replyId);
  const { error } = await ctx.supabase.from("replies").delete().eq("id", replyId);
  if (error) return GENERIC_FAILURE("That couldn't be removed.");
  if (files?.length) await ctx.supabase.storage.from("media").remove(files.map((f) => f.storage_path));
  revalidatePath("/replies");
  return { ok: true };
}

export async function toggleFavouriteReply(replyId: string, on: boolean): Promise<ActionResult> {
  const ctx = await getMemberContext();
  if (!ctx) return NOT_SIGNED_IN;
  if (!isUuid(replyId)) return GENERIC_FAILURE("That couldn't be saved.");
  const { error } = on
    ? await ctx.supabase.from("favourites").insert({ user_id: ctx.userId, relationship_id: ctx.relationshipId, reply_id: replyId })
    : await ctx.supabase.from("favourites").delete().eq("reply_id", replyId);
  if (error && error.code !== "23505") return GENERIC_FAILURE("That couldn't be saved.");
  revalidatePath("/replies");
  return { ok: true };
}
