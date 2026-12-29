import type { Metadata } from "next";
import Link from "next/link";
import { notFound, redirect } from "next/navigation";
import DiaryLive from "@/components/diary/DiaryLive";
import PostCard from "@/components/diary/PostCard";
import { getCurrentUser } from "@/lib/auth/current";
import { formatDateKey, isDateKey } from "@/lib/diary";
import { getMemberContext } from "@/lib/server/context";
import { loadPosts } from "@/lib/server/diary";

export const metadata: Metadata = { title: "Our Day Together" };
export const dynamic = "force-dynamic";

const addDays = (key: string, n: number) => new Date(new Date(`${key}T00:00:00Z`).getTime() + n * 86_400_000).toISOString().slice(0, 10);

/** "Our Day Together": both people's moments for one day, side by side. Only what was actually shared — nothing generated. */
export default async function DayPage({ params }: { params: Promise<{ date: string }> }) {
  const me = await getCurrentUser();
  if (!me) redirect("/welcome");
  const { date } = await params;
  if (!isDateKey(date)) notFound();
  const ctx = await getMemberContext();
  if (!ctx) notFound();

  const posts = (await loadPosts(ctx, { day: date })).sort((a, b) => (a.publishedAt < b.publishedAt ? -1 : 1));
  const otherName = ctx.person === "saihaj" ? "Dumbo" : "Saihaj";
  const saihaj = posts.filter((p) => p.authorPerson === "saihaj");
  const dumbo = posts.filter((p) => p.authorPerson === "dumbo");

  const col = (name: string, list: typeof posts) => (
    <section aria-label={`${name}'s moments`} className="space-y-8">
      <h2 className="text-center font-hand text-3xl text-cream">{name}</h2>
      {list.length === 0 ? <p className="text-center font-serif italic text-mauve">Nothing shared this day.</p> : list.map((p, i) => <PostCard otherName={otherName} key={p.id} post={p} index={i} />)}
    </section>
  );

  return (
    <main className="mx-auto min-h-screen max-w-5xl px-5 py-16 sm:py-24">
      <DiaryLive />
      <Link href="/diary" className="text-sm text-mauve transition hover:text-rose">← Back to the diary</Link>
      <header className="mb-10 mt-8 text-center">
        <p className="text-xs uppercase tracking-[0.3em] text-mauve">Our Day Together</p>
        <h1 className="mt-2 font-serif text-3xl text-cream sm:text-4xl">{formatDateKey(date)}</h1>
        <nav aria-label="Neighbouring days" className="mt-4 flex justify-center gap-6 text-sm text-mauve">
          <Link href={`/diary/day/${addDays(date, -1)}`} className="hover:text-rose">← Day before</Link>
          <Link href={`/diary/day/${addDays(date, 1)}`} className="hover:text-rose">Day after →</Link>
        </nav>
      </header>
      {posts.length === 0 ? (
        <p className="mx-auto max-w-md text-center font-serif text-xl italic text-blush">No little moments on this day. Ordinary days deserve to be remembered too.</p>
      ) : (
        <div className="grid gap-12 md:grid-cols-2 md:gap-8">{col("Saihaj", saihaj)}{col("Dumbo", dumbo)}</div>
      )}
    </main>
  );
}
