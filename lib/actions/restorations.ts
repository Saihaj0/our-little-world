"use server";

import { revalidatePath } from "next/cache";
import { after } from "next/server";
import { isUuid } from "@/lib/media";
import { buildQuestionList, isDatePrecision, isValidStaticPhoto, MAX_ANSWER_LENGTH, MAX_CAPTION_LENGTH } from "@/lib/restoration";
import { getMemberContext, GENERIC_FAILURE, NOT_SIGNED_IN, type ActionResult } from "@/lib/server/context";
import { flushPush } from "@/lib/server/push";

const refresh = (id?: string) => { revalidatePath("/restoration"); if (id) revalidatePath(`/restoration/${id}`); };
const push = () => after(() => flushPush().catch(() => undefined));

export interface RestorationInput {
  title: string; memoryDate?: string | null; datePrecision?: string; approxText?: string | null; locationText?: string | null; staticPhotoSrc?: string | null;
}
function cleanInput(i: RestorationInput) {
  const title = String(i.title ?? "").trim();
  if (!title) return { ok: false as const, error: "Give this memory a little title first." };
  if (title.length > 120) return { ok: false as const, error: "That title is a little long — 120 characters at most." };
  const precision = i.datePrecision ?? "unknown";
  if (!isDatePrecision(precision)) return { ok: false as const, error: "That date style isn't recognised." };
  let date: string | null = null;
  if (precision === "exact" || precision === "month" || precision === "year") {
    if (!i.memoryDate || !/^\d{4}-\d{2}-\d{2}$/.test(i.memoryDate) || Number.isNaN(Date.parse(i.memoryDate))) return { ok: false as const, error: "Please choose a date, or pick “I'm not sure when”." };
    date = i.memoryDate;
  }
  const approx = precision === "approximate" ? String(i.approxText ?? "").trim().slice(0, 80) || null : null;
  if (precision === "approximate" && !approx) return { ok: false as const, error: "Say roughly when, in your own words." };
  const place = String(i.locationText ?? "").trim().slice(0, 80) || null;
  const src = i.staticPhotoSrc ? (isValidStaticPhoto(i.staticPhotoSrc) ? i.staticPhotoSrc : "invalid") : null;
  if (src === "invalid") return { ok: false as const, error: "That photograph couldn't be chosen." };
  return { ok: true as const, row: { title, memory_date: date, date_precision: precision, approx_text: approx, location_text: place, static_photo_src: src } };
}

const MESSAGES: Record<string, string> = {
  needs_photo: "Add the photograph first — it's what you'll both be remembering. 📷",
  needs_question: "Choose at least one question.",
  no_partner: "Your person hasn't joined yet — the world is still being set up.",
  not_a_draft: "This memory has already been shared.",
  needs_an_answer: "Write at least one little memory before you hand in your side.",
  already_submitted: "You've already handed in your side.",
  already_completed: "This memory has already been restored.",
  conflict: "Someone changed the caption while you were writing. Here's the latest — have another look. 💗",
  not_completed: "The caption opens once you've both shared your side.",
  too_long: "That caption is a little too long.",
};
const friendly = (msg: string, fallback: string) => ({ ok: false as const, error: MESSAGES[Object.keys(MESSAGES).find((k) => msg.includes(k)) ?? ""] ?? fallback });

/** Step 1: create a draft with its questions. Only you can see it until you invite the other person. */
export async function createRestorationDraft(input: RestorationInput & { clientToken: string; defaults: number[]; custom: string[] }): Promise<ActionResult<{ id: string }>> {
  const ctx = await getMemberContext();
  if (!ctx) return NOT_SIGNED_IN;
  if (!isUuid(input.clientToken)) return GENERIC_FAILURE("That couldn't be saved.");
  const c = cleanInput(input);
  if (!c.ok) return c;
  const qs = buildQuestionList(input.defaults ?? [], input.custom ?? []);
  if (!qs.ok) return { ok: false, error: qs.error };

  const { data, error } = await ctx.supabase.from("memory_restorations")
    .insert({ relationship_id: ctx.relationshipId, creator_id: ctx.userId, client_token: input.clientToken, ...c.row }).select("id").single();
  if (error?.code === "23505") {
    // Same token again (double tap / retry): hand back the draft already created.
    const { data: existing } = await ctx.supabase.from("memory_restorations").select("id").eq("creator_id", ctx.userId).eq("client_token", input.clientToken).maybeSingle();
    if (existing) return { ok: true, id: existing.id };
  }
  if (error || !data) return GENERIC_FAILURE("That memory couldn't be started.");
  const { error: qErr } = await ctx.supabase.from("restoration_questions")
    .insert(qs.questions.map((q, i) => ({ restoration_id: data.id, question_text: q.text, display_order: i, is_custom: q.custom })));
  if (qErr) {
    await ctx.supabase.from("memory_restorations").delete().eq("id", data.id);
    return GENERIC_FAILURE("That memory couldn't be started.");
  }
  refresh();
  return { ok: true, id: data.id };
}

/** Edit descriptive details while it is still a draft. */
export async function updateRestorationDraft(id: string, input: RestorationInput): Promise<ActionResult> {
  const ctx = await getMemberContext();
  if (!ctx) return NOT_SIGNED_IN;
  if (!isUuid(id)) return GENERIC_FAILURE("That couldn't be saved.");
  const c = cleanInput(input);
  if (!c.ok) return c;
  const { data, error } = await ctx.supabase.from("memory_restorations").update(c.row).eq("id", id).select("id");
  if (error || !data?.length) return GENERIC_FAILURE("That couldn't be saved.");
  refresh(id);
  return { ok: true };
}

/** Invite the other person to remember it too. */
export async function openRestoration(id: string): Promise<ActionResult> {
  const ctx = await getMemberContext();
  if (!ctx) return NOT_SIGNED_IN;
  if (!isUuid(id)) return GENERIC_FAILURE("That couldn't be shared.");
  const { error } = await ctx.supabase.rpc("open_restoration", { rest: id });
  if (error) return friendly(error.message, "That couldn't be shared. Please try again.");
  push(); refresh(id);
  return { ok: true };
}

/** Save (or clear) one answer as you write. Skippable: an empty answer simply removes it. */
export async function saveAnswer(input: { restorationId: string; questionId: string; text: string }): Promise<ActionResult> {
  const ctx = await getMemberContext();
  if (!ctx) return NOT_SIGNED_IN;
  if (!isUuid(input.restorationId) || !isUuid(input.questionId)) return GENERIC_FAILURE("That couldn't be saved.");
  const text = String(input.text ?? "").trim();
  if (text.length > MAX_ANSWER_LENGTH) return { ok: false, error: "That's a little too long for one answer." };
  const sb = ctx.supabase;
  const { data: existing } = await sb.from("restoration_answers").select("id").eq("question_id", input.questionId).eq("author_id", ctx.userId).maybeSingle();
  if (!text) {
    if (existing) await sb.from("restoration_answers").delete().eq("id", existing.id);
    return { ok: true };
  }
  if (existing) {
    const { data, error } = await sb.from("restoration_answers").update({ answer_text: text }).eq("id", existing.id).select("id");
    if (error || !data?.length) return { ok: false, error: "Your side has already been handed in, so it can't be changed." };
    return { ok: true };
  }
  const { error } = await sb.from("restoration_answers").insert({ restoration_id: input.restorationId, question_id: input.questionId, author_id: ctx.userId, answer_text: text });
  if (error?.code === "23505") return { ok: true };
  if (error) return { ok: false, error: "That couldn't be saved — your side may already have been handed in." };
  return { ok: true };
}

/** Hand in your side. Once you do it is locked; the other person's words stay hidden until they have too. */
export async function submitPerspective(id: string): Promise<ActionResult<{ completed: boolean }>> {
  const ctx = await getMemberContext();
  if (!ctx) return NOT_SIGNED_IN;
  if (!isUuid(id)) return GENERIC_FAILURE("That couldn't be handed in.");
  const { data, error } = await ctx.supabase.rpc("submit_perspective", { rest: id });
  if (error) return friendly(error.message, "That couldn't be handed in. Please try again.");
  push(); refresh(id);
  return { ok: true, completed: data === true };
}

/** Shared caption. You must say which version you saw, so two people editing never silently overwrite each other. */
export async function updateSharedCaption(id: string, expectedVersion: number, caption: string): Promise<ActionResult<{ version: number }>> {
  const ctx = await getMemberContext();
  if (!ctx) return NOT_SIGNED_IN;
  if (!isUuid(id) || !Number.isInteger(expectedVersion)) return GENERIC_FAILURE("That couldn't be saved.");
  const text = String(caption ?? "").trim();
  if (text.length > MAX_CAPTION_LENGTH) return friendly("too_long", "");
  const { data, error } = await ctx.supabase.rpc("update_shared_caption", { rest: id, expected_version: expectedVersion, new_caption: text });
  if (error) return friendly(error.message, "That couldn't be saved. Please try again.");
  refresh(id);
  return { ok: true, version: data as number };
}

export async function setRestorationTimeline(id: string, on: boolean): Promise<ActionResult> {
  const ctx = await getMemberContext();
  if (!ctx) return NOT_SIGNED_IN;
  if (!isUuid(id)) return GENERIC_FAILURE("That couldn't be saved.");
  const { error } = await ctx.supabase.rpc("set_restoration_timeline", { rest: id, on_timeline: on });
  if (error) return GENERIC_FAILURE("That couldn't be saved.");
  refresh(id);
  return { ok: true };
}

/** Remove an unfinished memory (draft or still waiting). Completed ones are kept for both of you. */
export async function deleteRestoration(id: string): Promise<ActionResult> {
  const ctx = await getMemberContext();
  if (!ctx) return NOT_SIGNED_IN;
  if (!isUuid(id)) return GENERIC_FAILURE("That couldn't be removed.");
  const { data: files } = await ctx.supabase.from("media_attachments").select("storage_path").eq("restoration_id", id).eq("owner_id", ctx.userId);
  const { data, error } = await ctx.supabase.from("memory_restorations").delete().eq("id", id).select("id");
  if (error || !data?.length) return { ok: false, error: "Only unfinished memories you started can be removed." };
  if (files?.length) await ctx.supabase.storage.from("media").remove(files.map((f) => f.storage_path));
  refresh();
  return { ok: true };
}

export async function toggleFavouriteRestoration(id: string, on: boolean): Promise<ActionResult> {
  const ctx = await getMemberContext();
  if (!ctx) return NOT_SIGNED_IN;
  if (!isUuid(id)) return GENERIC_FAILURE("That couldn't be saved.");
  const { error } = on
    ? await ctx.supabase.from("favourites").insert({ user_id: ctx.userId, relationship_id: ctx.relationshipId, restoration_id: id })
    : await ctx.supabase.from("favourites").delete().eq("restoration_id", id);
  if (error && error.code !== "23505") return GENERIC_FAILURE("That couldn't be saved.");
  refresh(id);
  return { ok: true };
}
