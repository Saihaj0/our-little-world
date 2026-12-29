import "server-only";
import { DEFAULT_ROOM, defaultLook, sanitizeLook, type Look, type Placed, type PersonKey } from "@/lib/characters";
import type { MemberContext } from "@/lib/server/context";

export interface CharacterData {
  looks: Record<PersonKey, Look>;
  /** keepsake id → unlocked_at (ISO) */
  unlocked: Record<string, string>;
  room: { layout: Placed[]; version: number; isDefault: boolean };
  reunions: { id: string; metOn: string }[];
}

/** Everything the character pages need, read as the signed-in person (RLS decides what comes back). */
export async function loadCharacters(ctx: MemberContext): Promise<CharacterData> {
  const sb = ctx.supabase;
  // Time-based keepsakes (a monthsary letter that has opened, the first anniversary) are re-checked on a visit. Idempotent.
  await sb.rpc("sync_collectibles");
  const [{ data: profiles }, { data: unlocked }, { data: room }, { data: reunions }] = await Promise.all([
    sb.from("character_profiles").select("user_id, outfit, accessories, held_item, expression, background"),
    sb.from("unlocked_collectibles").select("collectible_id, unlocked_at"),
    sb.from("room_layouts").select("layout, version").maybeSingle(),
    sb.from("reunions").select("id, met_on").order("met_on", { ascending: false }).limit(20),
  ]);
  const looks: Record<PersonKey, Look> = { saihaj: defaultLook("saihaj"), dumbo: defaultLook("dumbo") };
  for (const p of profiles ?? []) {
    const person = ctx.people[p.user_id];
    if (person) looks[person] = sanitizeLook(person, { outfit: p.outfit, accessories: p.accessories, held: p.held_item, expression: p.expression, background: p.background });
  }
  const layout = room && Array.isArray(room.layout) ? (room.layout as Placed[]) : null;
  const version = room?.version ?? 0;
  return {
    looks,
    unlocked: Object.fromEntries((unlocked ?? []).map((u) => [u.collectible_id, u.unlocked_at])),
    room: { layout: version === 0 || !layout ? DEFAULT_ROOM : layout, version, isDefault: version === 0 },
    reunions: (reunions ?? []).map((r) => ({ id: r.id, metOn: r.met_on })),
  };
}
