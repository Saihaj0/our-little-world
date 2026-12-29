"use client";

import { prepareUpload, registerAttachment, type AttachmentParent } from "@/lib/actions/media";
import { getBrowserSupabase } from "@/lib/supabase/browser";
import type { MediaKind } from "@/lib/media";

export interface PendingMedia {
  id: string;
  blob: Blob;
  name: string;
  mime: string;
  kind: MediaKind;
  previewUrl: string;
  durationSeconds?: number;
  status: "ready" | "uploading" | "done" | "failed";
  error?: string;
}

/** Uploads every not-yet-done item. Resolves true only if all succeed; failed
 *  items stay in the list (status "failed") so the user can retry. */
export async function uploadPending(
  items: PendingMedia[],
  parent: AttachmentParent,
  update: (id: string, patch: Partial<PendingMedia>) => void,
): Promise<boolean> {
  const supabase = getBrowserSupabase();
  let allOk = true;
  for (const item of items) {
    if (item.status === "done") continue;
    update(item.id, { status: "uploading", error: undefined });
    try {
      if (!supabase) throw new Error("offline");
      const prep = await prepareUpload({ mime: item.mime, size: item.blob.size });
      if (!prep.ok) { update(item.id, { status: "failed", error: prep.error }); allOk = false; continue; }
      const { error } = await supabase.storage.from("media").uploadToSignedUrl(prep.path, prep.token, item.blob, { contentType: prep.mime });
      if (error) throw error;
      const reg = await registerAttachment({ path: prep.path, parent, durationSeconds: item.durationSeconds ?? null });
      if (!reg.ok) { update(item.id, { status: "failed", error: reg.error }); allOk = false; continue; }
      update(item.id, { status: "done" });
    } catch {
      update(item.id, { status: "failed", error: "That little moment couldn't be uploaded. Would you like to try again?" });
      allOk = false;
    }
  }
  return allOk;
}
