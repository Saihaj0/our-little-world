"use server";

import { randomUUID } from "node:crypto";
import { buildStoragePath, checkUpload, isUuid, isValidStoragePath } from "@/lib/media";
import { getMemberContext, GENERIC_FAILURE, NOT_SIGNED_IN, type ActionResult } from "@/lib/server/context";

/** Columns a file may be attached to. Each is a real foreign key in the database. */
const PARENT_COLUMNS = ["reply_id", "post_id", "wish_id", "restoration_id", "letter_id"] as const;
export type AttachmentParent = { column: (typeof PARENT_COLUMNS)[number]; id: string };

/**
 * Step 1 of an upload: check the file's claimed type/size, then hand the
 * browser a one-time signed upload URL for a path WE choose (under the user's
 * own folder). The browser can't pick the path, name or extension.
 */
export async function prepareUpload(input: { mime: string; size: number }): Promise<ActionResult<{ path: string; token: string; mime: string }>> {
  const ctx = await getMemberContext();
  if (!ctx) return NOT_SIGNED_IN;
  const check = checkUpload(String(input.mime), Number(input.size));
  if (!check.ok) return { ok: false, error: check.error };

  const path = buildStoragePath(ctx.relationshipId, ctx.userId, randomUUID(), check.ext);
  const { data, error } = await ctx.supabase.storage.from("media").createSignedUploadUrl(path);
  if (error || !data) return GENERIC_FAILURE("That little moment couldn't be uploaded.");
  return { ok: true, path, token: data.token, mime: check.mime };
}

/**
 * Step 2: after the browser has uploaded, record the file against its parent.
 * Size and type are re-read from storage itself, never trusted from the browser.
 */
export async function registerAttachment(input: {
  path: string;
  parent: AttachmentParent;
  durationSeconds?: number | null;
}): Promise<ActionResult<{ id: string }>> {
  const ctx = await getMemberContext();
  if (!ctx) return NOT_SIGNED_IN;
  if (!isValidStoragePath(input.path, ctx.relationshipId, ctx.userId)) return GENERIC_FAILURE("That upload wasn't recognised.");
  if (!PARENT_COLUMNS.includes(input.parent?.column) || !isUuid(input.parent?.id)) return GENERIC_FAILURE("That upload wasn't recognised.");

  const { data: info, error: infoError } = await ctx.supabase.storage.from("media").info(input.path);
  if (infoError || !info) return GENERIC_FAILURE("That little moment couldn't be uploaded.");
  const check = checkUpload(String(info.contentType ?? ""), Number(info.size ?? 0));
  if (!check.ok) {
    await ctx.supabase.storage.from("media").remove([input.path]);
    return { ok: false, error: check.error };
  }

  let duration: number | null = null;
  if (typeof input.durationSeconds === "number" && Number.isFinite(input.durationSeconds)) {
    duration = Math.min(3600, Math.max(0, Math.round(input.durationSeconds * 10) / 10));
  }
  const { data, error } = await ctx.supabase
    .from("media_attachments")
    .insert({
      relationship_id: ctx.relationshipId,
      owner_id: ctx.userId,
      storage_path: input.path,
      media_type: check.kind,
      mime_type: check.mime,
      file_size: Number(info.size),
      duration_seconds: duration,
      [input.parent.column]: input.parent.id,
    })
    .select("id")
    .single();
  if (error || !data) {
    await ctx.supabase.storage.from("media").remove([input.path]);
    return GENERIC_FAILURE("That little moment couldn't be saved.");
  }
  return { ok: true, id: data.id };
}

/** Remove one of your own attachments (file and record). */
export async function deleteAttachment(attachmentId: string): Promise<ActionResult> {
  const ctx = await getMemberContext();
  if (!ctx) return NOT_SIGNED_IN;
  if (!isUuid(attachmentId)) return GENERIC_FAILURE("That couldn't be removed.");
  const { data: row } = await ctx.supabase.from("media_attachments").select("storage_path").eq("id", attachmentId).maybeSingle();
  if (!row) return { ok: true };
  const { error } = await ctx.supabase.from("media_attachments").delete().eq("id", attachmentId);
  if (error) return GENERIC_FAILURE("That couldn't be removed.");
  await ctx.supabase.storage.from("media").remove([row.storage_path]);
  return { ok: true };
}
