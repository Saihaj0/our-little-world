import type { Metadata } from "next";
import Link from "next/link";
import { notFound, redirect } from "next/navigation";
import ScenePeek from "@/components/characters/ScenePeek";
import { getCurrentUser } from "@/lib/auth/current";
import { getMemberContext } from "@/lib/server/context";
import { TAP_TYPES, TAPS } from "@/lib/taps";
import { timeAgo } from "@/lib/notifications";
import MarkSeen from "./MarkSeen";

export const metadata: Metadata = { title: "Little moments" };
export const dynamic = "force-dynamic";

export default async function TapsPage({ searchParams }: { searchParams: Promise<{ view?: string }> }) {
  const me = await getCurrentUser();
  if (!me) redirect("/welcome");
  const ctx = await getMemberContext();
  if (!ctx) notFound();
  const sent = (await searchParams).view === "sent";

  const { data } = await ctx.supabase
    .from("little_taps").select("id, tap_type, created_at, read_at")
    .eq(sent ? "sender_id" : "recipient_id", ctx.userId)
    .order("created_at", { ascending: false }).limit(100);
  const rows = data ?? [];
  const otherName = ctx.person === "saihaj" ? "Dumbo" : "Saihaj";
  const unreadIds = sent ? [] : rows.filter((r) => !r.read_at).map((r) => r.id);

  return (
    <main className="mx-auto min-h-screen max-w-2xl px-5 py-16 sm:py-24">
      <Link href="/" className="text-sm text-mauve transition hover:text-rose">← Back to our world</Link>
      <header className="mb-8 mt-8 text-center">
        <h1 className="font-serif text-4xl text-cream sm:text-5xl">Little moments you thought of me</h1>
        <p className="mt-3 text-blush">Tiny hellos that crossed the distance.</p>
      </header>
      <ScenePeek ctx={ctx} event="tap" className="mb-8" />
      <nav aria-label="Which taps" className="mb-8 flex justify-center gap-3 text-sm">
        <Link href="/taps" className={`rounded-full border px-4 py-1.5 ${!sent ? "border-rose/60 text-rose" : "border-cream/15 text-mauve"}`}>From {otherName}</Link>
        <Link href="/taps?view=sent" className={`rounded-full border px-4 py-1.5 ${sent ? "border-rose/60 text-rose" : "border-cream/15 text-mauve"}`}>Ones I sent</Link>
      </nav>
      {rows.length === 0 ? (
        <p className="text-center font-serif text-xl italic text-blush">
          {sent ? `You haven't sent ${otherName} a little tap yet — the heart in the corner is waiting.` : "No little moments yet. When someone thinks of you, it will appear here."}
        </p>
      ) : (
        <ul className="space-y-3">
          {rows.map((r) => {
            const t = TAP_TYPES.includes(r.tap_type) ? TAPS[r.tap_type as keyof typeof TAPS] : null;
            return (
              <li key={r.id} className="glass flex items-center gap-4 rounded-2xl px-5 py-4">
                <span className="text-3xl" aria-hidden>{t?.icon ?? "💗"}</span>
                <span className="flex-1 text-cream">{t?.label ?? "A little tap"}</span>
                <time dateTime={r.created_at} className="text-xs text-mauve">{timeAgo(r.created_at)}</time>
              </li>
            );
          })}
        </ul>
      )}
      <MarkSeen ids={unreadIds} />
    </main>
  );
}
