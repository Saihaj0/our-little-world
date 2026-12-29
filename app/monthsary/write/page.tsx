import type { Metadata } from "next";
import Link from "next/link";
import { notFound, redirect } from "next/navigation";
import { getCurrentUser } from "@/lib/auth/current";
import { getMemberContext } from "@/lib/server/context";
import { signMedia } from "@/lib/server/media";
import { dayMonthYearIST, milestoneLabel, milestoneUnlockAt, parseDateOnly } from "@/lib/monthsary";
import Editor from "./Editor";

export const metadata: Metadata = { title: "Write a monthsary letter" };
export const dynamic = "force-dynamic";

export default async function WritePage({ searchParams }: { searchParams: Promise<{ m?: string }> }) {
  const me = await getCurrentUser();
  if (!me) redirect("/welcome");
  const ctx = await getMemberContext();
  if (!ctx || ctx.person !== "saihaj") notFound();

  const raw = Number((await searchParams).m);
  const milestone = Number.isInteger(raw) && raw >= 1 && raw <= 600 ? raw : 1;
  const start = parseDateOnly(ctx.startDate);

  const { data: all } = await ctx.supabase.from("monthsary_letters").select("id, milestone_number, title, content, publication_status, unlock_at").order("milestone_number");
  const now = Date.now();
  const stateOf = (l?: { publication_status: string; unlock_at: string }) =>
    !l ? "not written" : l.publication_status === "draft" ? "draft" : new Date(l.unlock_at).getTime() > now ? "scheduled" : "published";

  const existing = (all ?? []).find((l) => l.milestone_number === milestone);
  const { data: media } = existing
    ? await ctx.supabase.from("media_attachments").select("id, storage_path, media_type, mime_type, duration_seconds").eq("letter_id", existing.id).order("created_at")
    : { data: [] };
  const attachments = await signMedia(ctx.supabase, media ?? []);

  const highest = Math.max(24, ...(all ?? []).map((l) => l.milestone_number + 3));
  const options = Array.from({ length: highest }, (_, i) => {
    const n = i + 1;
    const l = (all ?? []).find((x) => x.milestone_number === n);
    return { n, label: `${milestoneLabel(n)} · ${dayMonthYearIST(milestoneUnlockAt(start, n))} · ${stateOf(l)}` };
  });

  return (
    <main className="mx-auto min-h-screen max-w-3xl px-5 py-16 sm:py-24">
      <Link href="/monthsary" className="text-sm text-mauve transition hover:text-rose">← Back to the letters</Link>
      <h1 className="mt-8 font-serif text-4xl text-cream">Letter for {milestoneLabel(milestone)}</h1>
      <p className="mt-2 text-sm text-mauve">
        Unlocks for Dumbo on {dayMonthYearIST(milestoneUnlockAt(start, milestone))} at midnight IST — unless you choose another day below. Status: <strong className="text-blush">{stateOf(existing)}</strong>.
      </p>
      <Editor
        key={milestone}
        options={options}
        initial={{
          milestone,
          title: existing?.title ?? "",
          content: existing?.content ?? "",
          published: existing?.publication_status === "published",
          unlockDate: existing ? new Date(new Date(existing.unlock_at).getTime() + 330 * 60000).toISOString().slice(0, 10) : "",
          defaultUnlockDate: new Date(milestoneUnlockAt(start, milestone).getTime() + 330 * 60000).toISOString().slice(0, 10),
          attachments,
          letterId: existing?.id ?? null,
        }}
      />
    </main>
  );
}
