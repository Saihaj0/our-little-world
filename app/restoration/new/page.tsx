import type { Metadata } from "next";
import Link from "next/link";
import { notFound, redirect } from "next/navigation";
import NewRestoration from "@/components/restoration/NewRestoration";
import { getCurrentUser } from "@/lib/auth/current";
import { gallery } from "@/lib/content/gallery";
import { isValidStaticPhoto } from "@/lib/restoration";
import { getMemberContext } from "@/lib/server/context";

export const metadata: Metadata = { title: "Restore a memory" };
export const dynamic = "force-dynamic";

export default async function NewRestorationPage() {
  const me = await getCurrentUser();
  if (!me) redirect("/welcome");
  const ctx = await getMemberContext();
  if (!ctx) notFound();
  const otherName = ctx.person === "saihaj" ? "Dumbo" : "Saihaj";
  const photos = gallery.filter((g) => isValidStaticPhoto(g.src)).map((g) => ({ src: g.src, alt: g.alt }));
  return (
    <main className="mx-auto min-h-screen max-w-3xl px-5 py-16 sm:py-24">
      <Link href="/restoration" className="text-sm text-mauve transition hover:text-rose">← Back to the Restoration Room</Link>
      <header className="mb-10 mt-8 text-center">
        <h1 className="font-serif text-4xl text-cream">Restore a memory</h1>
        <p className="mt-3 font-serif italic text-blush">You&apos;ll each write your side, privately. Neither of you sees the other&apos;s until you&apos;ve both finished.</p>
      </header>
      <NewRestoration otherName={otherName} gallery={photos} />
    </main>
  );
}
