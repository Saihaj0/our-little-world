import type { Metadata } from "next";
import Link from "next/link";
import { notFound, redirect } from "next/navigation";
import { getCurrentUser } from "@/lib/auth/current";
import { createSupabaseServerClient } from "@/lib/supabase/server";
import { parseDateOnly, unlockedCount } from "@/lib/monthsary";
import MonthsaryClient, { type EnvelopeItem } from "./MonthsaryClient";

export const metadata: Metadata = { title: "Monthsary letters" };
export const dynamic = "force-dynamic";

export default async function MonthsaryPage() {
  const me = await getCurrentUser();
  if (!me) redirect("/welcome");
  if (me.mode !== "supabase") notFound(); // needs the shared-world backend

  const supabase = await createSupabaseServerClient();
  const { data: rel } = await supabase.from("relationships").select("id, start_date").limit(1).maybeSingle();
  const isOwner = me.person === "saihaj";

  if (!rel) {
    return (
      <Shell isOwner={isOwner}>
        <p className="text-center text-mauve">The shared world isn&apos;t set up yet.</p>
      </Shell>
    );
  }

  const start = parseDateOnly(rel.start_date);
  const now = new Date();

  // RLS decides what comes back: the partner only ever receives letters that
  // are published AND past their unlock time. Locked content never leaves the DB.
  const [{ data: letters }, { data: reads }, { data: next }] = await Promise.all([
    supabase.from("monthsary_letters")
      .select("id, milestone_number, title, content, unlock_at, publication_status")
      .order("milestone_number"),
    supabase.from("letter_reads").select("letter_id"),
    supabase.rpc("next_letter_unlock", { rel: rel.id }),
  ]);

  const opened = new Set((reads ?? []).map((r) => r.letter_id));
  const items: EnvelopeItem[] = (letters ?? []).map((l) => ({
    milestone: l.milestone_number,
    id: l.id,
    title: l.title,
    content: l.content,
    unlockAt: l.unlock_at,
    status: l.publication_status as "draft" | "published",
    opened: opened.has(l.id),
  }));

  return (
    <Shell isOwner={isOwner}>
      <MonthsaryClient
        items={items}
        isOwner={isOwner}
        startDate={rel.start_date}
        unlockedByNow={unlockedCount(start, now)}
        nextUnlockAt={typeof next === "string" ? next : null}
        nowIso={now.toISOString()}
      />
    </Shell>
  );
}

function Shell({ children, isOwner }: { children: React.ReactNode; isOwner: boolean }) {
  return (
    <main className="mx-auto min-h-screen max-w-5xl px-5 py-16 sm:py-24">
      <div className="mb-10 flex items-center justify-between text-sm">
        <Link href="/" className="text-mauve transition hover:text-rose">← Back to our world</Link>
        {isOwner && <Link href="/monthsary/write" className="text-rose transition hover:text-blush">Write a letter</Link>}
      </div>
      <header className="mb-12 text-center">
        <span className="text-[11px] uppercase tracking-[0.4em] text-rose/80">Every month, a little letter</span>
        <h1 className="mt-4 font-serif text-4xl text-cream sm:text-5xl">Monthsary letters 💌</h1>
      </header>
      {children}
    </main>
  );
}
