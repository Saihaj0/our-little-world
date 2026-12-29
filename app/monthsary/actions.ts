"use server";

import { revalidatePath } from "next/cache";
import { getCurrentUser } from "@/lib/auth/current";
import { createSupabaseServerClient } from "@/lib/supabase/server";
import { milestoneUnlockAt, parseDateOnly } from "@/lib/monthsary";

export type ActionResult = { ok: true } | { ok: false; error: string };

/** Owner only. The unlock time is computed HERE from the milestone number —
 *  the browser can't choose it. RLS enforces owner-only writes regardless. */
export async function saveLetter(input: {
  milestone: number;
  title: string;
  content: string;
  publish: boolean;
}): Promise<ActionResult> {
  const me = await getCurrentUser();
  if (!me || me.mode !== "supabase" || me.person !== "saihaj") return { ok: false, error: "Only Saihaj can write letters." };

  const milestone = Number(input.milestone);
  if (!Number.isInteger(milestone) || milestone < 1 || milestone > 600) return { ok: false, error: "Choose a valid month number." };
  const title = String(input.title ?? "").trim().slice(0, 200);
  const content = String(input.content ?? "");
  if (content.length > 20000) return { ok: false, error: "That letter is too long." };
  if (input.publish && content.trim().length === 0) return { ok: false, error: "An empty letter can't be published." };

  const supabase = await createSupabaseServerClient();
  const { data: rel, error: relError } = await supabase.from("relationships").select("id, start_date").limit(1).maybeSingle();
  if (relError || !rel) return { ok: false, error: "The shared world isn't set up yet." };

  const unlockAt = milestoneUnlockAt(parseDateOnly(rel.start_date), milestone).toISOString();
  const status = input.publish ? "published" : "draft";
  const { data: existing, error: findError } = await supabase
    .from("monthsary_letters").select("id").eq("milestone_number", milestone).maybeSingle();
  if (findError) return { ok: false, error: "Couldn't save the letter. Please try again." };

  const { error } = existing
    ? await supabase.from("monthsary_letters")
        .update({ title, content, unlock_at: unlockAt, publication_status: status }).eq("id", existing.id)
    : await supabase.from("monthsary_letters").insert({
        relationship_id: rel.id, author_id: me.userId, milestone_number: milestone,
        title, content, unlock_at: unlockAt, publication_status: status,
      });
  if (error) return { ok: false, error: "Couldn't save the letter. Please try again." };

  revalidatePath("/monthsary");
  return { ok: true };
}

/** Records that the signed-in person opened a letter. RLS only allows this
 *  for letters they can already read. */
export async function markOpened(letterId: string): Promise<ActionResult> {
  const me = await getCurrentUser();
  if (!me || me.mode !== "supabase") return { ok: false, error: "Not signed in." };
  const supabase = await createSupabaseServerClient();
  const { error } = await supabase.from("letter_reads").insert({ letter_id: letterId });
  // 23505 = already recorded as opened, which is fine.
  return error && error.code !== "23505" ? { ok: false, error: "Couldn't record that." } : { ok: true };
}
