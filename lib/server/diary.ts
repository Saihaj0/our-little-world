import "server-only";
import type { MemberContext } from "@/lib/server/context";
import { signMedia, type MediaItem } from "@/lib/server/media";
import { PEOPLE, type PersonId } from "@/lib/supabase/config";
import { likePattern, monthBounds, type MoodId, type ReactionId } from "@/lib/diary";
import type { MediaKind } from "@/lib/media";

export interface PostView {
  id: string;
  authorPerson: PersonId;
  authorName: string;
  mine: boolean;
  content: string;
  mood: MoodId | null;
  location: string | null;
  published: boolean;
  /** When it was shared (published) — or created, for an unfinished draft. */
  publishedAt: string;
  attachments: MediaItem[];
  myReaction: ReactionId | null;
  theirReaction: ReactionId | null;
  replyCount: number;
  favourite: boolean;
  kept: { title: string | null } | null;
}

export interface FeedQuery {
  who?: "together" | PersonId;
  month?: string;
  day?: string;
  search?: string;
  media?: MediaKind;
  favouritesOnly?: boolean;
  keptOnly?: boolean;
  limit?: number;
}

const COLUMNS = "id, author_id, content, mood, location_text, status, created_at, published_at, posted_on";

/** Loads diary posts the signed-in person is allowed to see, with media (signed), reactions, reply counts, favourites and kept status. */
export async function loadPosts(ctx: MemberContext, q: FeedQuery = {}): Promise<PostView[]> {
  const sb = ctx.supabase;
  let ids: string[] | null = null;

  const restrict = (list: string[]) => { ids = ids ? ids.filter((i) => list.includes(i)) : list; };
  if (q.media) {
    const { data } = await sb.from("media_attachments").select("post_id").eq("media_type", q.media).not("post_id", "is", null).limit(1000);
    restrict([...new Set((data ?? []).map((r) => r.post_id as string))]);
  }
  if (q.favouritesOnly) {
    const { data } = await sb.from("favourites").select("post_id").not("post_id", "is", null);
    restrict((data ?? []).map((r) => r.post_id as string));
  }
  if (q.keptOnly) {
    const { data } = await sb.from("kept_memories").select("post_id");
    restrict((data ?? []).map((r) => r.post_id as string));
  }
  if (ids !== null && (ids as string[]).length === 0) return [];

  let query = sb.from("daily_posts").select(COLUMNS).eq("status", "published");
  if (ids) query = query.in("id", ids);
  if (q.who && q.who !== "together") {
    const authorId = Object.entries(ctx.people).find(([, p]) => p === q.who)?.[0];
    if (!authorId) return [];
    query = query.eq("author_id", authorId);
  }
  if (q.day) query = query.eq("posted_on", q.day);
  else if (q.month) { const { from, to } = monthBounds(q.month); query = query.gte("posted_on", from).lt("posted_on", to); }
  if (q.search?.trim()) query = query.ilike("content", likePattern(q.search));
  const { data: rows } = await query.order("published_at", { ascending: false }).limit(q.limit ?? 150);
  return hydratePosts(ctx, rows ?? []);
}

/** The signed-in person's own unfinished posts (drafts nobody else can see). */
export async function loadMyDrafts(ctx: MemberContext): Promise<PostView[]> {
  const { data } = await ctx.supabase.from("daily_posts").select(COLUMNS).eq("author_id", ctx.userId).eq("status", "draft").order("created_at", { ascending: false }).limit(10);
  return hydratePosts(ctx, data ?? []);
}

/** Days (YYYY-MM-DD) in a month that contain at least one published moment. */
export async function loadDaysWithPosts(ctx: MemberContext, month: string): Promise<Set<string>> {
  const { from, to } = monthBounds(month);
  const { data } = await ctx.supabase.from("daily_posts").select("posted_on").eq("status", "published").gte("posted_on", from).lt("posted_on", to).limit(1000);
  return new Set((data ?? []).map((r) => r.posted_on as string));
}

interface PostRow { id: string; author_id: string; content: string; mood: string | null; location_text: string | null; status: string; created_at: string; published_at: string | null }

async function hydratePosts(ctx: MemberContext, rows: PostRow[]): Promise<PostView[]> {
  if (rows.length === 0) return [];
  const sb = ctx.supabase;
  const ids = rows.map((r) => r.id);
  const [media, reactions, replies, favs, kept] = await Promise.all([
    sb.from("media_attachments").select("id, post_id, storage_path, media_type, mime_type, duration_seconds").in("post_id", ids).order("created_at"),
    sb.from("post_reactions").select("post_id, user_id, reaction_type").in("post_id", ids),
    sb.from("replies").select("post_id").in("post_id", ids).eq("publication_status", "published"),
    sb.from("favourites").select("post_id").in("post_id", ids),
    sb.from("kept_memories").select("post_id, title").in("post_id", ids),
  ]);
  const signed = await signMedia(sb, media.data ?? []);
  const mediaBy = new Map<string, MediaItem[]>();
  (media.data ?? []).forEach((m, i) => mediaBy.set(m.post_id, [...(mediaBy.get(m.post_id) ?? []), signed[i]]));
  const replyCount = new Map<string, number>();
  (replies.data ?? []).forEach((r) => replyCount.set(r.post_id, (replyCount.get(r.post_id) ?? 0) + 1));
  const faved = new Set((favs.data ?? []).map((f) => f.post_id));
  const keptBy = new Map((kept.data ?? []).map((k) => [k.post_id, k.title as string | null]));

  return rows.map((r) => {
    const person = ctx.people[r.author_id] ?? "saihaj";
    const mine = r.author_id === ctx.userId;
    const rs = (reactions.data ?? []).filter((x) => x.post_id === r.id);
    return {
      id: r.id,
      authorPerson: person,
      authorName: PEOPLE[person].name,
      mine,
      content: r.content,
      mood: (r.mood as MoodId | null) ?? null,
      location: r.location_text,
      published: r.status === "published",
      publishedAt: r.published_at ?? r.created_at,
      attachments: mediaBy.get(r.id) ?? [],
      myReaction: (rs.find((x) => x.user_id === ctx.userId)?.reaction_type as ReactionId | undefined) ?? null,
      theirReaction: (rs.find((x) => x.user_id !== ctx.userId)?.reaction_type as ReactionId | undefined) ?? null,
      replyCount: replyCount.get(r.id) ?? 0,
      favourite: faved.has(r.id),
      kept: keptBy.has(r.id) ? { title: keptBy.get(r.id) ?? null } : null,
    };
  });
}
