import "server-only";
import { cache } from "react";
import type { SupabaseClient } from "@supabase/supabase-js";
import { getCurrentUser } from "@/lib/auth/current";
import { PEOPLE, type PersonId } from "@/lib/supabase/config";
import { createSupabaseServerClient } from "@/lib/supabase/server";

export type ActionResult<T = object> = ({ ok: true } & T) | { ok: false; error: string };

export interface MemberContext {
  supabase: SupabaseClient;
  userId: string;
  person: PersonId;
  relationshipId: string;
  startDate: string;
  /** The other member of the relationship (null until both accounts are set up). */
  otherUserId: string | null;
  /** Map of user id → which person they are. */
  people: Record<string, PersonId>;
}

/**
 * Who is acting, and in which relationship? Null unless the request carries a
 * valid session for one of the two authorised accounts.
 *
 * This only gathers context. It is NOT the security boundary: every query that
 * follows runs as the signed-in user, so Row Level Security decides what is allowed.
 */
export const getMemberContext = cache(async (): Promise<MemberContext | null> => {
  const me = await getCurrentUser();
  if (!me || me.mode !== "supabase") return null;
  const supabase = await createSupabaseServerClient();
  const { data: rel } = await supabase.from("relationships").select("id, start_date").limit(1).maybeSingle();
  if (!rel) return null;
  const { data: members } = await supabase.from("relationship_members").select("user_id, role");
  const people: Record<string, PersonId> = {};
  let otherUserId: string | null = null;
  for (const m of members ?? []) {
    const person = (Object.keys(PEOPLE) as PersonId[]).find((p) => PEOPLE[p].role === m.role);
    if (person) people[m.user_id] = person;
    if (m.user_id !== me.userId) otherUserId = m.user_id;
  }
  return { supabase, userId: me.userId, person: me.person, relationshipId: rel.id, startDate: rel.start_date, otherUserId, people };
});

export const NOT_SIGNED_IN = { ok: false as const, error: "Please sign in again." };
export const GENERIC_FAILURE = (what: string) => ({ ok: false as const, error: `${what} Please try again.` });
