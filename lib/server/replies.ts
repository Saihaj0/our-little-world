import "server-only";
import type { MemberContext } from "@/lib/server/context";
import { signMedia, type MediaItem } from "@/lib/server/media";
import { PEOPLE } from "@/lib/supabase/config";

export interface ReplyView {
  id: string;
  mine: boolean;
  authorName: string;
  content: string;
  sealed: boolean;
  createdAt: string;
  publishedAt: string | null;
  attachments: MediaItem[];
  favourite: boolean;
}

export interface ReplyRow {
  id: string;
  author_id: string;
  content: string;
  publication_status: string;
  created_at: string;
  published_at: string | null;
}

/** Adds attachments (with signed URLs) and this person's favourites to raw reply rows. */
export async function hydrateReplies(ctx: MemberContext, rows: ReplyRow[]): Promise<ReplyView[]> {
  if (rows.length === 0) return [];
  const ids = rows.map((r) => r.id);
  const [{ data: media }, { data: favs }] = await Promise.all([
    ctx.supabase.from("media_attachments").select("id, reply_id, storage_path, media_type, mime_type, duration_seconds").in("reply_id", ids).order("created_at"),
    ctx.supabase.from("favourites").select("reply_id").in("reply_id", ids),
  ]);
  const signed = await signMedia(ctx.supabase, media ?? []);
  const byReply = new Map<string, MediaItem[]>();
  (media ?? []).forEach((m, i) => byReply.set(m.reply_id, [...(byReply.get(m.reply_id) ?? []), signed[i]]));
  const faved = new Set((favs ?? []).map((f) => f.reply_id));
  return rows.map((r) => ({
    id: r.id,
    mine: r.author_id === ctx.userId,
    authorName: PEOPLE[ctx.people[r.author_id] ?? "dumbo"].name,
    content: r.content,
    sealed: r.publication_status === "published",
    createdAt: r.created_at,
    publishedAt: r.published_at,
    attachments: byReply.get(r.id) ?? [],
    favourite: faved.has(r.id),
  }));
}
