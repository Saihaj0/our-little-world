"use server";

import { revalidatePath } from "next/cache";
import type { ActionResult } from "@/lib/server/context";
import { getCurrentUser } from "@/lib/auth/current";
import { createSupabaseServerClient } from "@/lib/supabase/server";
import { istMidnight, milestoneUnlockAt, parseDateOnly } from "@/lib/monthsary";

export type { ActionResult };

/** Owner only. The unlock time is computed HERE from the milestone number —
 *  the browser can't choose it. RLS enforces owner-only writes regardless. */
export async function saveLetter(input: {
  milestone: number;
  title: string;
  content: string;
  publish: boolean;
  /** Optional "YYYY-MM-DD" to unlock on a different day than the monthsary itself (00:00 IST). */
  unlockDate?: string;
}): Promise<ActionResult<{ letterId: string }>> {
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

  let unlockAt: string;
  try {
    unlockAt = (input.unlockDate ? istMidnight(parseDateOnly(input.unlockDate)) : milestoneUnlockAt(parseDateOnly(rel.start_date), milestone)).toISOString();
  } catch {
    return { ok: false, error: "That unlock date doesn't look right." };
  }
  const status = input.publish ? "published" : "draft";
  const { data: existing, error: findError } = await supabase
    .from("monthsary_letters").select("id").eq("milestone_number", milestone).maybeSingle();
  if (findError) return { ok: false, error: "Couldn't save the letter. Please try again." };

  let letterId = existing?.id as string | undefined;
  if (letterId) {
    const { error } = await supabase.from("monthsary_letters")
      .update({ title, content, unlock_at: unlockAt, publication_status: status }).eq("id", letterId);
    if (error) return { ok: false, error: "Couldn't save the letter. Please try again." };
  } else {
    const { data, error } = await supabase.from("monthsary_letters").insert({
      relationship_id: rel.id, author_id: me.userId, milestone_number: milestone,
      title, content, unlock_at: unlockAt, publication_status: status,
    }).select("id").single();
    if (error || !data) return { ok: false, error: "Couldn't save the letter. Please try again." };
    letterId = data.id;
  }

  revalidatePath("/monthsary");
  return { ok: true, letterId: letterId! };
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
