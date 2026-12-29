import "server-only";
import type { SupabaseClient } from "@supabase/supabase-js";
import type { MediaKind } from "@/lib/media";

export interface MediaItem {
  id: string;
  type: MediaKind;
  mime: string;
  url: string | null;
  durationSeconds: number | null;
}

interface MediaRow {
  id: string;
  storage_path: string;
  media_type: MediaKind;
  mime_type: string;
  duration_seconds: number | null;
}

/** Turns attachment rows into short-lived signed URLs (1 hour). The user's own
 *  session signs them, so storage policies decide whether a URL is issued at all. */
export async function signMedia(supabase: SupabaseClient, rows: MediaRow[]): Promise<MediaItem[]> {
  if (rows.length === 0) return [];
  const { data } = await supabase.storage.from("media").createSignedUrls(rows.map((r) => r.storage_path), 3600);
  const urlByPath = new Map<string, string>();
  for (const entry of data ?? []) if (entry.path && entry.signedUrl) urlByPath.set(entry.path, entry.signedUrl);
  return rows.map((r) => ({
    id: r.id,
    type: r.media_type,
    mime: r.mime_type,
    url: urlByPath.get(r.storage_path) ?? null,
    durationSeconds: r.duration_seconds === null ? null : Number(r.duration_seconds),
  }));
}
