import "server-only";
import type { MemberContext } from "@/lib/server/context";
import { signMedia, type MediaItem } from "@/lib/server/media";
import { PEOPLE, type PersonId } from "@/lib/supabase/config";

export interface PersonPlace { person: PersonId; name: string; city: string | null; timezone: string; lat: number | null; lng: number | null }
export interface WishView {
  id: string; authorPerson: PersonId; authorName: string; mine: boolean; content: string;
  createdAt: string; fulfilledAt: string | null; fulfilledByName: string | null; photo: MediaItem | null;
}
export interface InvitationView { id: string; mine: boolean; status: string; expiresAt: string; createdAt: string }
export interface SessionView { id: string; startedAt: string; completedAt: string | null }

export async function loadSky(ctx: MemberContext) {
  const sb = ctx.supabase;
  const [{ data: profiles }, { data: wishRows }, { data: invRows }, { data: sessRows }] = await Promise.all([
    sb.from("profiles").select("id, display_name, timezone, city_name, latitude, longitude"),
    sb.from("wishes").select("id, author_id, content, created_at, fulfilled_at, fulfilled_by").order("created_at"),
    sb.from("sky_invitations").select("id, sender_id, status, expires_at, created_at").order("created_at", { ascending: false }).limit(5),
    sb.from("sky_sessions").select("id, started_at, completed_at").order("started_at", { ascending: false }).limit(1),
  ]);

  const places: Partial<Record<PersonId, PersonPlace>> = {};
  for (const p of profiles ?? []) {
    const person = ctx.people[p.id];
    if (!person) continue;
    places[person] = { person, name: PEOPLE[person].name, city: p.city_name, timezone: p.timezone, lat: p.latitude, lng: p.longitude };
  }

  const ids = (wishRows ?? []).map((w) => w.id);
  const { data: media } = ids.length ? await sb.from("media_attachments").select("id, wish_id, storage_path, media_type, mime_type, duration_seconds").in("wish_id", ids) : { data: [] };
  const signed = await signMedia(sb, media ?? []);
  const photoBy = new Map<string, MediaItem>();
  (media ?? []).forEach((m, i) => photoBy.set(m.wish_id, signed[i]));

  const wishes: WishView[] = (wishRows ?? []).map((w) => {
    const person = ctx.people[w.author_id] ?? "saihaj";
    return {
      id: w.id, authorPerson: person, authorName: PEOPLE[person].name, mine: w.author_id === ctx.userId, content: w.content,
      createdAt: w.created_at, fulfilledAt: w.fulfilled_at,
      fulfilledByName: w.fulfilled_by && ctx.people[w.fulfilled_by] ? PEOPLE[ctx.people[w.fulfilled_by]].name : null,
      photo: photoBy.get(w.id) ?? null,
    };
  });
  const invitations: InvitationView[] = (invRows ?? []).map((i) => ({ id: i.id, mine: i.sender_id === ctx.userId, status: i.status, expiresAt: i.expires_at, createdAt: i.created_at }));
  const s = sessRows?.[0];
  const session: SessionView | null = s ? { id: s.id, startedAt: s.started_at, completedAt: s.completed_at } : null;
  return { places, wishes, invitations, session };
}
