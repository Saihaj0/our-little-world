/* eslint-disable @next/next/no-img-element */
import type { Metadata } from "next";
import Link from "next/link";
import { notFound, redirect } from "next/navigation";
import RestorationLive from "@/components/restoration/RestorationLive";
import { getCurrentUser } from "@/lib/auth/current";
import { getMemberContext } from "@/lib/server/context";
import { loadArchive } from "@/lib/server/restorations";
import type { RestorationStage } from "@/lib/restoration";

export const metadata: Metadata = { title: "The Memory Restoration Room" };
export const dynamic = "force-dynamic";

const STAGE_LABEL: Record<RestorationStage, string> = { draft: "Draft — only you can see this", waiting_for_me: "Waiting for your side", waiting_for_them: "Waiting for their side", completed: "Restored" };
const SECTION: { key: string; title: string; match: (s: RestorationStage) => boolean }[] = [
  { key: "mine", title: "Waiting for you", match: (s) => s === "waiting_for_me" },
  { key: "theirs", title: "Waiting for them", match: (s) => s === "waiting_for_them" },
  { key: "drafts", title: "Drafts", match: (s) => s === "draft" },
  { key: "done", title: "Restored memories", match: (s) => s === "completed" },
];

export default async function RestorationArchive({ searchParams }: { searchParams: Promise<{ q?: string; fav?: string }> }) {
  const me = await getCurrentUser();
  if (!me) redirect("/welcome");
  const ctx = await getMemberContext();
  if (!ctx) notFound();
  const { q, fav } = await searchParams;
  const all = await loadArchive(ctx);
  const needle = q?.trim().toLowerCase().slice(0, 60);
  const items = all.filter((r) => (!needle || r.title.toLowerCase().includes(needle)) && (fav !== "1" || r.favourite));
  const otherName = ctx.person === "saihaj" ? "Dumbo" : "Saihaj";

  return (
    <main className="mx-auto min-h-screen max-w-4xl px-5 py-16 sm:py-24">
      <RestorationLive />
      <Link href="/" className="text-sm text-mauve transition hover:text-rose">← Back to our world</Link>
      <header className="mb-10 mt-8 text-center">
        <h1 className="font-serif text-4xl text-cream sm:text-5xl">The Memory Restoration Room</h1>
        <p className="mx-auto mt-3 max-w-md font-serif italic text-blush">Some memories deserve to be remembered twice — once through your eyes, and once through mine.</p>
        <Link href="/restoration/new" className="mt-6 inline-block rounded-full bg-rose px-6 py-2.5 text-sm font-medium text-ink shadow transition hover:bg-blush">Restore a memory with {otherName}</Link>
      </header>

      <form className="mb-10 flex flex-wrap items-center justify-center gap-3" role="search">
        <input name="q" defaultValue={q} placeholder="Search memories" aria-label="Search memories" className="rounded-full border border-cream/20 bg-transparent px-4 py-1.5 text-sm text-cream placeholder:text-mauve" />
        <label className="flex items-center gap-2 text-sm text-mauve"><input type="checkbox" name="fav" value="1" defaultChecked={fav === "1"} /> Favourites only</label>
        <button className="rounded-full border border-cream/20 px-4 py-1.5 text-sm text-cream">Filter</button>
      </form>

      {all.length === 0 ? (
        <p className="mx-auto max-w-md text-center font-serif italic text-mauve">No memories here yet. Pick a photograph that holds a moment, and see how each of you remembers it.</p>
      ) : items.length === 0 ? (
        <p className="text-center text-mauve">Nothing matches that. Try a different word.</p>
      ) : (
        SECTION.map((s) => {
          const list = items.filter((r) => s.match(r.stage));
          if (!list.length) return null;
          return (
            <section key={s.key} className="mb-12" aria-label={s.title}>
              <h2 className="mb-4 font-serif text-2xl text-cream">{s.title}</h2>
              <ul className="grid gap-6 sm:grid-cols-2">
                {list.map((r, i) => (
                  <li key={r.id}>
                    <Link href={`/restoration/${r.id}`} className={`block rounded-sm bg-white p-3 pb-5 shadow-xl transition hover:rotate-0 ${i % 2 ? "rotate-1" : "-rotate-1"}`}>
                      {r.photoUrl ? <img src={r.photoUrl} alt="" loading="lazy" className="h-48 w-full object-cover" /> : <div className="grid h-48 place-items-center bg-blush/30 text-burgundy/50">📷</div>}
                      <p className="mt-3 font-hand text-2xl text-burgundy">{r.title}{r.favourite ? " ♥" : ""}</p>
                      <p className="text-xs text-burgundy/70">{[r.dateText, r.locationText].filter(Boolean).join(" · ")}</p>
                      <p className="mt-1 text-xs uppercase tracking-[0.2em] text-burgundy/60">{STAGE_LABEL[r.stage]}{r.onTimeline ? " · on our timeline" : ""}</p>
                    </Link>
                  </li>
                ))}
              </ul>
            </section>
          );
        })
      )}
    </main>
  );
}
