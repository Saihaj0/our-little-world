import type { Metadata } from "next";
import Link from "next/link";
import { redirect } from "next/navigation";
import ScenePeek from "@/components/characters/ScenePeek";
import { celebrationToday } from "@/lib/characters";
import { getCurrentUser } from "@/lib/auth/current";
import { getMemberContext } from "@/lib/server/context";
import { signMedia, type MediaItem } from "@/lib/server/media";
import { parseDateOnly, unlockedCount } from "@/lib/monthsary";
import MonthsaryClient, { type LetterItem } from "./MonthsaryClient";

export const metadata: Metadata = { title: "Monthsary letters" };
export const dynamic = "force-dynamic";

export default async function MonthsaryPage({ searchParams }: { searchParams: Promise<{ open?: string }> }) {
  const me = await getCurrentUser();
  if (!me) redirect("/welcome");
  const ctx = me.mode === "supabase" ? await getMemberContext() : null;
  const isOwner = ctx?.person === "saihaj";

  if (!ctx) {
    return (
      <Shell isOwner={false}>
        <p className="text-center text-mauve">
          {me.mode === "supabase" ? "The shared world isn't set up yet." : "Monthsary letters switch on once the shared-world backend is configured."}
        </p>
      </Shell>
    );
  }

  const start = parseDateOnly(ctx.startDate);
  const now = new Date();

  // Row Level Security decides what comes back. For Dumbo that is ONLY letters
  // that are published AND past their unlock time; locked content never leaves the database.
  const [{ data: letters }, { data: reads }, { data: next }, { data: media }] = await Promise.all([
    ctx.supabase.from("monthsary_letters").select("id, milestone_number, title, content, unlock_at, publication_status").order("milestone_number"),
    ctx.supabase.from("letter_reads").select("letter_id"),
    ctx.supabase.rpc("next_letter_unlock", { rel: ctx.relationshipId }),
    ctx.supabase.from("media_attachments").select("id, letter_id, storage_path, media_type, mime_type, duration_seconds").not("letter_id", "is", null).order("created_at"),
  ]);

  const signed = await signMedia(ctx.supabase, media ?? []);
  const byLetter = new Map<string, MediaItem[]>();
  (media ?? []).forEach((m, i) => byLetter.set(m.letter_id, [...(byLetter.get(m.letter_id) ?? []), signed[i]]));
  const opened = new Set((reads ?? []).map((r) => r.letter_id));

  const items: LetterItem[] = (letters ?? []).map((l) => ({
    id: l.id,
    milestone: l.milestone_number,
    title: l.title,
    content: l.content,
    unlockAt: l.unlock_at,
    status: l.publication_status as "draft" | "published",
    opened: opened.has(l.id),
    attachments: byLetter.get(l.id) ?? [],
  }));

  const celebrate = celebrationToday(start, now);
  const wanted = Number((await searchParams).open);
  return (
    <Shell isOwner={isOwner}>
      {celebrate && <ScenePeek ctx={ctx} event={celebrate} className="mb-10" />}
      <MonthsaryClient
        items={items}
        isOwner={isOwner}
        startDate={ctx.startDate}
        unlockedByNow={unlockedCount(start, now)}
        nextUnlockAt={typeof next === "string" ? next : null}
        nowIso={now.toISOString()}
        initialOpen={Number.isInteger(wanted) ? wanted : null}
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
        <h1 className="mt-4 font-serif text-4xl text-cream sm:text-5xl">A Little Letter for Every Month of Us 💌</h1>
        <p className="mx-auto mt-4 max-w-md text-[15px] text-mauve">One more month of loving you, choosing you and being grateful for you.</p>
      </header>
      {children}
    </main>
  );
}
