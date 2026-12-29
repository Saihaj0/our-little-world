import "server-only";
import type { MemberContext } from "@/lib/server/context";
import { signMedia, type MediaItem } from "@/lib/server/media";
import { PEOPLE, type PersonId } from "@/lib/supabase/config";
import { describeMemoryDate, perspectiveStatus, stageFor, type RestorationStage } from "@/lib/restoration";

export interface RestorationSummary {
  id: string; title: string; stage: RestorationStage; dateText: string | null; locationText: string | null;
  creatorName: string; mine: boolean; photoUrl: string | null; createdAt: string; completedAt: string | null;
  favourite: boolean; onTimeline: boolean;
}
export interface QuestionView { id: string; text: string; order: number; custom: boolean }
export interface AnswerView { questionId: string; text: string }
export interface RestorationDetail extends RestorationSummary {
  status: string; sharedCaption: string; captionVersion: number; memoryDate: string | null; datePrecision: string; approxText: string | null;
  staticPhotoSrc: string | null; photo: MediaItem | null;
  questions: QuestionView[];
  /** Your own answers — always. */
  myAnswers: AnswerView[];
  /** The other person's answers — filled ONLY when completed (the database refuses to return them earlier). */
  theirAnswers: AnswerView[];
  iSubmitted: boolean; theyHaveSubmitted: boolean;
  otherName: string; myName: string;
  statusLines: { me: string; them: string };
  extraMedia: MediaItem[];
}

const stageOf = (status: string, iSubmitted: boolean) => stageFor(status, iSubmitted);

export async function loadArchive(ctx: MemberContext): Promise<RestorationSummary[]> {
  const sb = ctx.supabase;
  const [{ data: rows }, { data: subs }, { data: favs }] = await Promise.all([
    sb.from("memory_restorations").select("id, creator_id, title, memory_date, date_precision, approx_text, location_text, static_photo_src, status, created_at, completed_at, show_in_timeline").order("created_at", { ascending: false }),
    sb.from("restoration_submissions").select("restoration_id, user_id"),
    sb.from("favourites").select("restoration_id").not("restoration_id", "is", null),
  ]);
  const ids = (rows ?? []).map((r) => r.id);
  const { data: media } = ids.length
    ? await sb.from("media_attachments").select("id, restoration_id, storage_path, media_type, mime_type, duration_seconds, created_at").in("restoration_id", ids).eq("media_type", "image").order("created_at")
    : { data: [] };
  const signed = await signMedia(sb, media ?? []);
  const photoBy = new Map<string, string | null>();
  (media ?? []).forEach((m, i) => { if (!photoBy.has(m.restoration_id)) photoBy.set(m.restoration_id, signed[i].url); });
  const mySubmitted = new Set((subs ?? []).filter((s) => s.user_id === ctx.userId).map((s) => s.restoration_id));
  const faved = new Set((favs ?? []).map((f) => f.restoration_id));
  return (rows ?? []).map((r) => ({
    id: r.id, title: r.title, stage: stageOf(r.status, mySubmitted.has(r.id)),
    dateText: describeMemoryDate(r.memory_date, r.date_precision, r.approx_text), locationText: r.location_text,
    creatorName: PEOPLE[ctx.people[r.creator_id] ?? "saihaj"].name, mine: r.creator_id === ctx.userId,
    photoUrl: r.static_photo_src ?? photoBy.get(r.id) ?? null, createdAt: r.created_at, completedAt: r.completed_at,
    favourite: faved.has(r.id), onTimeline: r.show_in_timeline,
  }));
}

export async function loadRestoration(ctx: MemberContext, id: string): Promise<RestorationDetail | null> {
  const sb = ctx.supabase;
  const { data: r } = await sb.from("memory_restorations")
    .select("id, creator_id, title, memory_date, date_precision, approx_text, location_text, static_photo_src, status, shared_caption, caption_version, show_in_timeline, created_at, completed_at")
    .eq("id", id).maybeSingle();
  if (!r) return null;
  const [{ data: qs }, { data: answers }, { data: subs }, { data: media }, { data: fav }] = await Promise.all([
    sb.from("restoration_questions").select("id, question_text, display_order, is_custom").eq("restoration_id", id).order("display_order"),
    // RLS decides which answers come back: yours always, theirs only once completed.
    sb.from("restoration_answers").select("question_id, author_id, answer_text").eq("restoration_id", id),
    sb.from("restoration_submissions").select("user_id").eq("restoration_id", id),
    sb.from("media_attachments").select("id, owner_id, storage_path, media_type, mime_type, duration_seconds, created_at").eq("restoration_id", id).order("created_at"),
    sb.from("favourites").select("id").eq("restoration_id", id).maybeSingle(),
  ]);
  const signed = await signMedia(sb, media ?? []);
  const items = (media ?? []).map((m, i) => ({ row: m, item: signed[i] }));
  const original = items.find((x) => x.row.owner_id === r.creator_id && x.row.media_type === "image" && x.row.created_at <= (r.completed_at ?? "9999")) ?? null;
  const photo = r.static_photo_src ? null : original?.item ?? null;
  const extra = items.filter((x) => x !== original).map((x) => x.item);

  const mySubmitted = (subs ?? []).some((s) => s.user_id === ctx.userId);
  const theirSubmitted = (subs ?? []).some((s) => s.user_id !== ctx.userId);
  const other: PersonId = ctx.person === "saihaj" ? "dumbo" : "saihaj";
  const myName = PEOPLE[ctx.person].name, otherName = PEOPLE[other].name;
  const completed = r.status === "completed";
  return {
    id: r.id, title: r.title, status: r.status, stage: stageOf(r.status, mySubmitted),
    dateText: describeMemoryDate(r.memory_date, r.date_precision, r.approx_text), locationText: r.location_text,
    creatorName: PEOPLE[ctx.people[r.creator_id] ?? "saihaj"].name, mine: r.creator_id === ctx.userId,
    photoUrl: r.static_photo_src ?? photo?.url ?? null, createdAt: r.created_at, completedAt: r.completed_at,
    favourite: !!fav, onTimeline: r.show_in_timeline,
    sharedCaption: r.shared_caption, captionVersion: r.caption_version, memoryDate: r.memory_date, datePrecision: r.date_precision, approxText: r.approx_text,
    staticPhotoSrc: r.static_photo_src, photo,
    questions: (qs ?? []).map((q) => ({ id: q.id, text: q.question_text, order: q.display_order, custom: q.is_custom })),
    myAnswers: (answers ?? []).filter((a) => a.author_id === ctx.userId).map((a) => ({ questionId: a.question_id, text: a.answer_text })),
    theirAnswers: completed ? (answers ?? []).filter((a) => a.author_id !== ctx.userId).map((a) => ({ questionId: a.question_id, text: a.answer_text })) : [],
    iSubmitted: mySubmitted, theyHaveSubmitted: theirSubmitted || completed,
    myName, otherName,
    statusLines: { me: perspectiveStatus(myName, mySubmitted), them: perspectiveStatus(otherName, theirSubmitted || completed) },
    extraMedia: extra,
  };
}
