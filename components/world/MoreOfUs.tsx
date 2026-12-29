import Link from "next/link";
import type { MemberContext } from "@/lib/server/context";

const CARDS = [
  { href: "/monthsary", title: "A letter for every month", text: "One letter waits for each month of us, and opens at midnight on the day.", icon: "💌" },
  { href: "/replies", title: "Letters from Dumbo", text: "Her little replies, in her own handwriting.", icon: "✍️" },
  { href: "/diary", title: "A day in my life", text: "Small scrapbook pages from the days we're apart.", icon: "📖" },
  { href: "/sky", title: "Same sky, different places", text: "One sky, two places, and the moments we spend under it.", icon: "🌙" },
  { href: "/taps", title: "A little tap", text: "A tiny hello that crosses the distance.", icon: "💗" },
  { href: "/restoration", title: "Memory restoration", text: "Remember a photograph separately, then see both sides together.", icon: "🖼️" },
  { href: "/characters", title: "Our little characters", text: "Two bears, a keepsake shelf and a small room.", icon: "🧸" },
];

/** The doorway from the original site into the shared world. Rendered on the server so the restored-memory list respects the database's access rules. */
export default async function MoreOfUs({ ctx }: { ctx: MemberContext }) {
  const { data } = await ctx.supabase
    .from("memory_restorations").select("id, title, memory_date, approx_text, completed_at")
    .eq("status", "completed").eq("show_in_timeline", true).order("completed_at", { ascending: false }).limit(6);
  return <MoreOfUsView restored={data ?? []} />;
}

export function MoreOfUsView({ restored }: { restored: { id: string; title: string }[] }) {
  return (
    <section id="more-of-us" aria-labelledby="more-of-us-title" className="mx-auto max-w-6xl scroll-mt-24 px-5 py-24 sm:px-8 sm:py-32">
      <div className="mb-12 text-center">
        <span className="text-[11px] uppercase tracking-[0.4em] text-rose/80">Beyond the story</span>
        <h2 id="more-of-us-title" className="mt-4 font-serif text-4xl text-cream sm:text-5xl">A Little More of Us</h2>
        <p className="mx-auto mt-4 max-w-md font-serif italic text-blush">The parts of our world that keep growing.</p>
      </div>
      <ul className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
        {CARDS.map((c) => (
          <li key={c.href}>
            <Link href={c.href} className="glass group block h-full rounded-2xl p-6 transition hover:-translate-y-0.5 hover:border-rose/40">
              <span className="text-3xl" aria-hidden>{c.icon}</span>
              <h3 className="mt-3 font-serif text-xl text-cream">{c.title}</h3>
              <p className="mt-1 text-sm text-mauve">{c.text}</p>
            </Link>
          </li>
        ))}
      </ul>
      {restored.length > 0 && (
        <div className="mt-14">
          <h3 className="mb-4 text-center font-serif text-2xl text-cream">Memories we restored together</h3>
          <ul className="mx-auto max-w-xl space-y-2">
            {restored.map((r) => (
              <li key={r.id}><Link href={`/restoration/${r.id}`} className="glass flex items-center justify-between rounded-xl px-5 py-3 text-cream transition hover:border-rose/40"><span>{r.title}</span><span aria-hidden className="text-rose">→</span></Link></li>
            ))}
          </ul>
        </div>
      )}
      <p className="mt-10 text-center text-sm text-mauve"><Link href="/settings" className="underline decoration-rose/40 underline-offset-4 transition hover:text-rose">Little settings</Link> — notifications and install</p>
    </section>
  );
}
