"use server";

import { revalidatePath } from "next/cache";
import { after } from "next/server";
import { isMood, isReaction, MAX_LOCATION_LENGTH, MAX_POST_LENGTH } from "@/lib/diary";
import { isUuid } from "@/lib/media";
import { getMemberContext, GENERIC_FAILURE, NOT_SIGNED_IN, type ActionResult } from "@/lib/server/context";
import { flushPush } from "@/lib/server/push";

const refresh = () => { revalidatePath("/diary"); };

interface PostInput { content: string; mood?: string | null; location?: string | null }

function clean(input: PostInput): { ok: true; row: { content: string; mood: string | null; location_text: string | null } } | { ok: false; error: string } {
  const content = String(input.content ?? "");
  if (content.length > MAX_POST_LENGTH) return { ok: false, error: "That's a little long for one moment — maybe split it in two?" };
  const mood = input.mood ? String(input.mood) : null;
  if (mood && !isMood(mood)) return { ok: false, error: "That mood wasn't recognised." };
  const location = String(input.location ?? "").trim().slice(0, MAX_LOCATION_LENGTH) || null;
  return { ok: true, row: { content, mood, location_text: location } };
}

/** Step 1: save the moment as a private draft. Retrying with the same token never makes a second post. */
export async function createDraftPost(input: PostInput & { clientToken: string }): Promise<ActionResult<{ postId: string; alreadyPublished: boolean }>> {
  const ctx = await getMemberContext();
  if (!ctx) return NOT_SIGNED_IN;
  const c = clean(input);
  if (!c.ok) return c;
  if (!isUuid(input.clientToken)) return GENERIC_FAILURE("That little moment couldn't be saved.");
  const { data, error } = await ctx.supabase
    .from("daily_posts")
    .insert({ relationship_id: ctx.relationshipId, author_id: ctx.userId, client_token: input.clientToken, ...c.row })
    .select("id, status").single();
  if (error?.code === "23505") {
    const { data: existing } = await ctx.supabase.from("daily_posts").select("id, status").eq("author_id", ctx.userId).eq("client_token", input.clientToken).maybeSingle();
    if (existing) return { ok: true, postId: existing.id, alreadyPublished: existing.status === "published" };
  }
  if (error || !data) return GENERIC_FAILURE("That little moment couldn't be saved.");
  return { ok: true, postId: data.id, alreadyPublished: false };
}

/** Step 3 (after any files are attached): share it. The other person is notified once. */
export async function publishPost(postId: string): Promise<ActionResult> {
  const ctx = await getMemberContext();
  if (!ctx) return NOT_SIGNED_IN;
  if (!isUuid(postId)) return GENERIC_FAILURE("That little moment couldn't be shared.");
  const { error } = await ctx.supabase.from("daily_posts").update({ status: "published" }).eq("id", postId);
  if (error) return { ok: false, error: "Add a few words, a photo, a voice note or a video first. 📸" };
  after(() => flushPush().catch(() => undefined));
  refresh();
  return { ok: true };
}

export async function updatePost(postId: string, input: PostInput): Promise<ActionResult> {
  const ctx = await getMemberContext();
  if (!ctx) return NOT_SIGNED_IN;
  const c = clean(input);
  if (!c.ok) return c;
  if (!isUuid(postId)) return GENERIC_FAILURE("That couldn't be saved.");
  const { error } = await ctx.supabase.from("daily_posts").update(c.row).eq("id", postId);
  if (error) return GENERIC_FAILURE("That couldn't be saved.");
  refresh();
  return { ok: true };
}

export async function deletePost(postId: string): Promise<ActionResult> {
  const ctx = await getMemberContext();
  if (!ctx) return NOT_SIGNED_IN;
  if (!isUuid(postId)) return GENERIC_FAILURE("That couldn't be removed.");
  const { data: files } = await ctx.supabase.from("media_attachments").select("storage_path").eq("post_id", postId);
  const { data: replyFiles } = await ctx.supabase.from("media_attachments").select("storage_path, replies!inner(post_id)").eq("replies.post_id", postId).eq("owner_id", ctx.userId);
  const { error, count } = await ctx.supabase.from("daily_posts").delete({ count: "exact" }).eq("id", postId);
  if (error || !count) return GENERIC_FAILURE("That couldn't be removed.");
  const paths = [...(files ?? []), ...(replyFiles ?? [])].map((f) => f.storage_path);
  if (paths.length) await ctx.supabase.storage.from("media").remove(paths);
  refresh();
  return { ok: true };
}

/** React with one of five reactions; reacting again with another replaces it, `null` removes it. */
export async function setReaction(postId: string, reaction: string | null): Promise<ActionResult> {
  const ctx = await getMemberContext();
  if (!ctx) return NOT_SIGNED_IN;
  if (!isUuid(postId) || (reaction !== null && !isReaction(reaction))) return GENERIC_FAILURE("That couldn't be saved.");
  if (reaction === null) {
    const { error } = await ctx.supabase.from("post_reactions").delete().eq("post_id", postId).eq("user_id", ctx.userId);
    return error ? GENERIC_FAILURE("That couldn't be saved.") : { ok: true };
  }
  const { data: existing } = await ctx.supabase.from("post_reactions").select("id").eq("post_id", postId).eq("user_id", ctx.userId).maybeSingle();
  const { error } = existing
    ? await ctx.supabase.from("post_reactions").update({ reaction_type: reaction }).eq("id", existing.id)
    : await ctx.supabase.from("post_reactions").insert({ post_id: postId, user_id: ctx.userId, reaction_type: reaction });
  if (error && error.code !== "23505") return GENERIC_FAILURE("That couldn't be saved.");
  return { ok: true };
}

export async function toggleFavouritePost(postId: string, on: boolean): Promise<ActionResult> {
  const ctx = await getMemberContext();
  if (!ctx) return NOT_SIGNED_IN;
  if (!isUuid(postId)) return GENERIC_FAILURE("That couldn't be saved.");
  const { error } = on
    ? await ctx.supabase.from("favourites").insert({ user_id: ctx.userId, relationship_id: ctx.relationshipId, post_id: postId })
    : await ctx.supabase.from("favourites").delete().eq("post_id", postId);
  if (error && error.code !== "23505") return GENERIC_FAILURE("That couldn't be saved.");
  refresh();
  return { ok: true };
}

/** Keep a moment as a permanent memory. It links to the post, so its photos and voice notes are reused, not copied. */
export async function keepAsMemory(postId: string, title?: string): Promise<ActionResult> {
  const ctx = await getMemberContext();
  if (!ctx) return NOT_SIGNED_IN;
  if (!isUuid(postId)) return GENERIC_FAILURE("That couldn't be saved.");
  const t = String(title ?? "").trim().slice(0, 120) || null;
  const { error } = await ctx.supabase.from("kept_memories").insert({ relationship_id: ctx.relationshipId, post_id: postId, kept_by: ctx.userId, title: t });
  if (error && error.code !== "23505") return GENERIC_FAILURE("That couldn't be saved.");
  refresh();
  return { ok: true };
}

export async function unkeepMemory(postId: string): Promise<ActionResult> {
  const ctx = await getMemberContext();
  if (!ctx) return NOT_SIGNED_IN;
  if (!isUuid(postId)) return GENERIC_FAILURE("That couldn't be removed.");
  const { error } = await ctx.supabase.from("kept_memories").delete().eq("post_id", postId).eq("kept_by", ctx.userId);
  if (error) return GENERIC_FAILURE("That couldn't be removed.");
  refresh();
  return { ok: true };
}
