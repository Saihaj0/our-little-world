import type { Metadata } from "next";
import Link from "next/link";
import { notFound, redirect } from "next/navigation";
import CalendarGrid from "@/components/diary/CalendarGrid";
import Composer from "@/components/diary/Composer";
import DiaryLive from "@/components/diary/DiaryLive";
import PostCard from "@/components/diary/PostCard";
import { getCurrentUser } from "@/lib/auth/current";
import { currentMonthIST, formatDateKey, groupByDay, isMonthKey, istDateKey } from "@/lib/diary";
import { getMemberContext } from "@/lib/server/context";
import { loadDaysWithPosts, loadMyDrafts, loadPosts } from "@/lib/server/diary";
import type { MediaKind } from "@/lib/media";

export const metadata: Metadata = { title: "A Day in My Life" };
export const dynamic = "force-dynamic";

type SP = { who?: string; month?: string; q?: string; media?: string; fav?: string; kept?: string };

export default async function DiaryPage({ searchParams }: { searchParams: Promise<SP> }) {
  const me = await getCurrentUser();
  if (!me) redirect("/welcome");
  const ctx = await getMemberContext();
  if (!ctx) notFound();
  const sp = await searchParams;

  const who = sp.who === "saihaj" || sp.who === "dumbo" ? sp.who : "together";
  const media = sp.media === "image" || sp.media === "video" || sp.media === "audio" ? (sp.media as MediaKind) : undefined;
  const month = isMonthKey(sp.month) ? sp.month : undefined;
  const search = sp.q?.slice(0, 80);
  const fav = sp.fav === "1";
  const kept = sp.kept === "1";
  const calMonth = month ?? currentMonthIST();
  const filtered = !!(month || search || media || fav || kept);

  const [posts, drafts, daysWithPosts] = await Promise.all([
    loadPosts(ctx, { who, month, search, media, favouritesOnly: fav, keptOnly: kept }),
    loadMyDrafts(ctx),
    loadDaysWithPosts(ctx, calMonth),
  ]);
  const groups = groupByDay(posts);
  const otherName = ctx.person === "saihaj" ? "Dumbo" : "Saihaj";

  const href = (over: Partial<SP>) => {
    const p = new URLSearchParams();
    const merged = { who: sp.who, month: sp.month, q: sp.q, media: sp.media, fav: sp.fav, kept: sp.kept, ...over };
    for (const [k, v] of Object.entries(merged)) if (v) p.set(k, v);
    const s = p.toString();
    return s ? `/diary?${s}` : "/diary";
  };
  const chip = (on: boolean) => `rounded-full border px-4 py-1.5 text-sm transition ${on ? "border-rose/60 text-rose" : "border-cream/15 text-mauve hover:text-cream"}`;

  return (
    <main className="mx-auto min-h-screen max-w-3xl px-5 py-16 sm:py-24">
      <DiaryLive />
      <Link href="/" className="text-sm text-mauve transition hover:text-rose">← Back to our world</Link>
      <header className="mb-10 mt-8 text-center">
        <h1 className="font-serif text-4xl text-cream sm:text-5xl">A Day in My Life</h1>
        <p className="mt-3 font-serif italic text-blush">The little things I wish you were here for.</p>
      </header>

      <Composer otherName={otherName} />

      {drafts.length > 0 && (
        <section aria-label="Unfinished moments" className="mx-auto mt-10 max-w-2xl space-y-6">
          <h2 className="text-center text-xs uppercase tracking-[0.3em] text-mauve">Unfinished — only you can see these</h2>
          {drafts.map((d, i) => <PostCard otherName={otherName} key={d.id} post={d} index={i} />)}
        </section>
      )}

      <nav aria-label="Whose moments" className="mt-14 flex flex-wrap justify-center gap-3">
        {([["together", "Together"], ["saihaj", "Saihaj"], ["dumbo", "Dumbo"]] as const).map(([id, label]) => (
          <Link key={id} href={href({ who: id === "together" ? undefined : id })} aria-current={who === id ? "page" : undefined} className={chip(who === id)}>{label}</Link>
        ))}
      </nav>

      <form action="/diary" method="get" className="mx-auto mt-6 flex max-w-md gap-2">
        {sp.who && <input type="hidden" name="who" value={sp.who} />}
        {sp.month && <input type="hidden" name="month" value={sp.month} />}
        {sp.media && <input type="hidden" name="media" value={sp.media} />}
        <label htmlFor="diary-search" className="sr-only">Search the diary</label>
        <input id="diary-search" name="q" defaultValue={search} placeholder="Search our little moments…" className="glass flex-1 rounded-full px-4 py-2 text-sm text-cream placeholder:text-mauve focus:outline-none focus:ring-1 focus:ring-rose" />
        <button className="rounded-full border border-rose/50 px-4 text-sm text-rose hover:bg-rose/10">Search</button>
      </form>
      <nav aria-label="Filter by kind" className="mt-4 flex flex-wrap justify-center gap-2">
        <Link href={href({ media: undefined })} className={chip(!media)}>Everything</Link>
        <Link href={href({ media: "image" })} className={chip(media === "image")}>📷 Photos</Link>
        <Link href={href({ media: "audio" })} className={chip(media === "audio")}>🎙️ Voice notes</Link>
        <Link href={href({ media: "video" })} className={chip(media === "video")}>🎞️ Videos</Link>
        <Link href={href({ fav: fav ? undefined : "1" })} className={chip(fav)}>♥ Favourites</Link>
        <Link href={href({ kept: kept ? undefined : "1" })} className={chip(kept)}>📌 Kept memories</Link>
      </nav>

      <div className="mt-10">
        <CalendarGrid month={calMonth} withPosts={daysWithPosts} today={istDateKey(new Date().toISOString())} hrefForMonth={(m) => href({ month: m })} />
        {month && <p className="mt-3 text-center text-sm"><Link href={href({ month: undefined })} className="text-mauve underline underline-offset-4 hover:text-rose">Show every month</Link></p>}
      </div>

      <div className="mt-14 space-y-14">
        {groups.length === 0 ? (
          <p className="mx-auto max-w-md text-center font-serif text-xl italic text-blush">
            {filtered ? "Nothing matches that — try another filter." : "No little moments yet. Ordinary days deserve to be remembered too."}
          </p>
        ) : (
          groups.map((g) => (
            <section key={g.day} aria-label={formatDateKey(g.day)}>
              <h2 className="mb-6 text-center font-serif text-2xl text-cream">
                <Link href={`/diary/day/${g.day}`} className="underline-offset-4 hover:underline">{formatDateKey(g.day)}</Link>
              </h2>
              <div className="space-y-8">
                {g.posts.map((p, i) => <PostCard otherName={otherName} key={p.id} post={p} index={i} />)}
              </div>
            </section>
          ))
        )}
      </div>
    </main>
  );
}
