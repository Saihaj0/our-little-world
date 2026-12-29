"use server";

import { revalidatePath } from "next/cache";
import { availableRoomItems, lockedItemsIn, sanitizeLook, validateRoom, type Placed } from "@/lib/characters";
import { getMemberContext, GENERIC_FAILURE, NOT_SIGNED_IN, type ActionResult } from "@/lib/server/context";
import { todayIST } from "@/lib/characters";

const refresh = () => { revalidatePath("/characters"); revalidatePath("/characters/collection"); revalidatePath("/characters/room"); };

async function unlockedSet(ctx: NonNullable<Awaited<ReturnType<typeof getMemberContext>>>) {
  const { data } = await ctx.supabase.from("unlocked_collectibles").select("collectible_id");
  return new Set((data ?? []).map((r) => r.collectible_id as string));
}

/** Save how YOUR bear looks. Only your own character can be changed; locked keepsake items are refused by the database as well. */
export async function saveLook(input: { outfit: string; accessories: string[]; held: string | null; expression: string; background: string }): Promise<ActionResult> {
  const ctx = await getMemberContext();
  if (!ctx) return NOT_SIGNED_IN;
  const look = sanitizeLook(ctx.person, input);
  const locked = lockedItemsIn(look, await unlockedSet(ctx));
  if (locked.length) return { ok: false, error: "One of those is a keepsake that hasn't been unlocked yet." };
  const row = { outfit: look.outfit, accessories: look.accessories, held_item: look.held, expression: look.expression, background: look.background };
  const { data: existing } = await ctx.supabase.from("character_profiles").select("id").eq("user_id", ctx.userId).maybeSingle();
  let error;
  if (existing) ({ error } = await ctx.supabase.from("character_profiles").update(row).eq("user_id", ctx.userId));
  else {
    ({ error } = await ctx.supabase.from("character_profiles").insert({ user_id: ctx.userId, relationship_id: ctx.relationshipId, ...row }));
    if (error?.code === "23505") ({ error } = await ctx.supabase.from("character_profiles").update(row).eq("user_id", ctx.userId));
  }
  if (error) return error.message.includes("locked_item") ? { ok: false, error: "One of those is a keepsake that hasn't been unlocked yet." } : GENERIC_FAILURE("Your bear couldn't be saved.");
  refresh();
  return { ok: true };
}

const ROOM_MESSAGES: Record<string, string> = {
  conflict: "Someone rearranged the room while you were. Here's the latest — have another look. 💗",
  locked_item: "One of those keepsakes hasn't been unlocked yet.",
  bad_layout: "That arrangement isn't valid.",
};
/** Save the shared room. You must say which version you started from, so two people rearranging never silently overwrite each other. */
export async function saveRoom(expectedVersion: number, layout: Placed[]): Promise<ActionResult<{ version: number }>> {
  const ctx = await getMemberContext();
  if (!ctx) return NOT_SIGNED_IN;
  if (!Number.isInteger(expectedVersion) || expectedVersion < 0) return GENERIC_FAILURE("The room couldn't be saved.");
  const checked = validateRoom(layout, new Set(availableRoomItems(await unlockedSet(ctx))));
  if (!checked.ok) return { ok: false, error: checked.error };
  const { data, error } = await ctx.supabase.rpc("save_room_layout", { expected_version: expectedVersion, new_layout: checked.layout });
  if (error) {
    const key = Object.keys(ROOM_MESSAGES).find((k) => error.message.includes(k));
    return { ok: false, error: key ? ROOM_MESSAGES[key] : "The room couldn't be saved. Please try again." };
  }
  refresh();
  return { ok: true, version: data as number };
}

/** Either of you can mark a day you were together again. Nothing is inferred; this is only ever done by hand. */
export async function confirmReunion(day: string): Promise<ActionResult<{ isNew: boolean }>> {
  const ctx = await getMemberContext();
  if (!ctx) return NOT_SIGNED_IN;
  if (!/^\d{4}-\d{2}-\d{2}$/.test(String(day))) return { ok: false, error: "Please choose a date." };
  const t = todayIST(new Date());
  const today = `${t.year}-${String(t.month).padStart(2, "0")}-${String(t.day).padStart(2, "0")}`;
  if (day > today) return { ok: false, error: "That day hasn't happened yet." };
  const { data, error } = await ctx.supabase.rpc("confirm_reunion", { day });
  if (error) {
    if (error.message.includes("before_start")) return { ok: false, error: "That's before your story began." };
    if (error.message.includes("in_the_future")) return { ok: false, error: "That day hasn't happened yet." };
    return GENERIC_FAILURE("That couldn't be saved.");
  }
  refresh();
  return { ok: true, isNew: data === true };
}
