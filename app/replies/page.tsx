import type { Metadata } from "next";
import Link from "next/link";
import { notFound, redirect } from "next/navigation";
import MediaGallery from "@/components/media/MediaGallery";
import { getReplyTarget } from "@/lib/content/replyTargets";
import { getCurrentUser } from "@/lib/auth/current";
import { getMemberContext } from "@/lib/server/context";
import { hydrateReplies } from "@/lib/server/replies";
import FavouriteButton from "./FavouriteButton";

export const metadata: Metadata = { title: "Letters from Dumbo" };
export const dynamic = "force-dynamic";

const when = (iso: string | null) =>
  iso ? new Date(iso).toLocaleDateString("en-IN", { day: "numeric", month: "long", year: "numeric", timeZone: "Asia/Kolkata" }) : "";

export default async function RepliesPage({ searchParams }: { searchParams: Promise<{ fav?: string; order?: string }> }) {
  const me = await getCurrentUser();
  if (!me) redirect("/welcome");
  const ctx = await getMemberContext();
  if (!ctx) notFound();
  const { fav, order } = await searchParams;
  const onlyFavourites = fav === "1";
  const oldestFirst = order === "asc";

  const dumboId = Object.entries(ctx.people).find(([, p]) => p === "dumbo")?.[0] ?? null;
  const { data: rows } = dumboId
    ? await ctx.supabase
        .from("replies")
        .select("id, author_id, content, publication_status, created_at, published_at, static_kind, static_key, monthsary_letter_id, monthsary_letters(title, milestone_number)")
        .eq("author_id", dumboId)
        .eq("publication_status", "published")
        .order("published_at", { ascending: oldestFirst })
    : { data: [] };

  let replies = await hydrateReplies(ctx, rows ?? []);
  if (onlyFavourites) replies = replies.filter((r) => r.favourite);
  const meta = new Map((rows ?? []).map((r) => [r.id, r]));

  const { data: draftRows } = await ctx.supabase
    .from("replies").select("id, content, static_kind, static_key")
    .eq("author_id", ctx.userId).eq("publication_status", "draft").order("updated_at", { ascending: false });

  const isDumbo = ctx.person === "dumbo";
  const link = (params: Record<string, string>) => `/replies?${new URLSearchParams(params).toString()}`;

  return (
    <main className="mx-auto min-h-screen max-w-3xl px-5 py-16 sm:py-24">
      <Link href="/" className="text-sm text-mauve transition hover:text-rose">← Back to our world</Link>
      <header className="mb-10 mt-8 text-center">
        <span className="text-[11px] uppercase tracking-[0.4em] text-rose/80">A little something from you</span>
        <h1 className="mt-4 font-serif text-4xl text-cream sm:text-5xl">Letters from Dumbo 💌</h1>
        <p className="mx-auto mt-4 max-w-md text-[15px] text-mauve">A little collection of words from my favourite person.</p>
      </header>

      <nav aria-label="Filters" className="mb-8 flex flex-wrap justify-center gap-3 text-sm">
        <Link href={link({ ...(oldestFirst ? { order: "asc" } : {}) })} className={`rounded-full border px-4 py-1.5 ${!onlyFavourites ? "border-rose/60 text-rose" : "border-cream/15 text-mauve"}`}>All</Link>
        <Link href={link({ fav: "1", ...(oldestFirst ? { order: "asc" } : {}) })} className={`rounded-full border px-4 py-1.5 ${onlyFavourites ? "border-rose/60 text-rose" : "border-cream/15 text-mauve"}`}>Favourites</Link>
        <Link href={link({ ...(onlyFavourites ? { fav: "1" } : {}), ...(oldestFirst ? {} : { order: "asc" }) })} className="rounded-full border border-cream/15 px-4 py-1.5 text-mauve">{oldestFirst ? "Newest first" : "Oldest first"}</Link>
      </nav>

      {replies.length === 0 ? (
        <p className="mx-auto max-w-md text-center font-serif text-xl italic text-blush">
          {onlyFavourites ? "No favourites yet — tap the heart on a note you want to keep close." : isDumbo ? "This little corner is waiting for your words, Dumbo." : "This little corner is waiting for Dumbo's words."}
        </p>
      ) : (
        <ul className="space-y-8">
          {replies.map((r) => {
            const row = meta.get(r.id) as unknown as { static_kind?: string; static_key?: string; monthsary_letter_id?: string; monthsary_letters?: { title: string; milestone_number: number } | null };
            const info = row?.static_key ? getReplyTarget(row.static_kind ?? "", row.static_key) : null;
            const title = info?.title ?? (row?.monthsary_letters ? row.monthsary_letters.title || `Monthsary ${row.monthsary_letters.milestone_number}` : "A little letter");
            const href = info?.href ?? (row?.monthsary_letters ? `/monthsary?open=${row.monthsary_letters.milestone_number}` : "/");
            return (
              <li key={r.id} className="stationery -rotate-[0.3deg] rounded-sm p-6 sm:p-8">
                <p className="text-[11px] uppercase tracking-[0.3em] opacity-70">In reply to</p>
                <Link href={href} className="font-serif text-xl underline-offset-4 hover:underline">{title}</Link>
                <p className="mt-5 whitespace-pre-line font-hand text-2xl leading-[34px]">{r.content}</p>
                <MediaGallery items={r.attachments} />
                <div className="mt-5 flex items-center justify-between font-hand text-xl">
                  <span>— {r.authorName}, {when(r.publishedAt)}</span>
                  <FavouriteButton replyId={r.id} initial={r.favourite} />
                </div>
              </li>
            );
          })}
        </ul>
      )}

      {(draftRows?.length ?? 0) > 0 && (
        <section className="mt-16 border-t border-dashed border-rose/20 pt-8" aria-label="Your drafts">
          <h2 className="font-serif text-2xl text-cream">Your unsent drafts</h2>
          <p className="mt-1 text-sm text-mauve">Only you can see these.</p>
          <ul className="mt-4 space-y-2 text-sm text-blush">
            {draftRows!.map((d) => {
              const info = d.static_key ? getReplyTarget(d.static_kind ?? "", d.static_key) : null;
              return (
                <li key={d.id}>
                  <Link href={info?.href ?? "/monthsary"} className="underline underline-offset-4 hover:text-rose">{info?.title ?? "A monthsary letter"}</Link>
                  <span className="text-mauve"> — “{d.content.slice(0, 60)}{d.content.length > 60 ? "…" : ""}”</span>
                </li>
              );
            })}
          </ul>
        </section>
      )}
    </main>
  );
}
