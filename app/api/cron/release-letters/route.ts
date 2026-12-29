import { timingSafeEqual } from "node:crypto";
import { flushPush } from "@/lib/server/push";
import { NextResponse } from "next/server";
import { createSupabaseAdminClient } from "@/lib/supabase/admin";

export const dynamic = "force-dynamic";

function authorised(request: Request): boolean {
  const secret = process.env.CRON_SECRET;
  if (!secret || secret.length < 16) return false; // refuse to run unprotected
  const given = request.headers.get("authorization") ?? "";
  const expected = `Bearer ${secret}`;
  const a = Buffer.from(given);
  const b = Buffer.from(expected);
  return a.length === b.length && timingSafeEqual(a, b);
}

/**
 * Daily job (Vercel Cron sends `Authorization: Bearer $CRON_SECRET`).
 * Creates one deduplicated "a new letter is waiting" notification per newly
 * unlocked letter. Letters are unlocked by the database clock regardless of
 * whether this job runs — it only drives notifications.
 */
export async function GET(request: Request) {
  if (!authorised(request)) return NextResponse.json({ error: "Unauthorised" }, { status: 401 });
  try {
    const { data, error } = await createSupabaseAdminClient().rpc("release_due_letters");
    if (error) throw error;
    const push = await flushPush().catch(() => ({ sent: 0 })); // pushes the new-letter notifications
    return NextResponse.json({ released: data, pushed: push.sent });
  } catch {
    return NextResponse.json({ error: "Release job failed" }, { status: 500 });
  }
}
