import type { Metadata } from "next";
import Link from "next/link";
import { notFound, redirect } from "next/navigation";
import SkyClient from "@/components/sky/SkyClient";
import ScenePeek from "@/components/characters/ScenePeek";
import { getCurrentUser } from "@/lib/auth/current";
import { getMemberContext } from "@/lib/server/context";
import { loadSky } from "@/lib/server/sky";

export const metadata: Metadata = { title: "Same Sky, Different Places" };
export const dynamic = "force-dynamic";

export default async function SkyPage() {
  const me = await getCurrentUser();
  if (!me) redirect("/welcome");
  const ctx = await getMemberContext();
  if (!ctx) notFound();
  const data = await loadSky(ctx);

  return (
    <main className="mx-auto min-h-screen max-w-5xl px-4 py-14 sm:px-6 sm:py-20">
      <Link href="/" className="text-sm text-mauve transition hover:text-rose">← Back to our world</Link>
      <header className="mb-8 mt-6 text-center">
        <h1 className="font-serif text-4xl text-cream sm:text-5xl">Same Sky, Different Places</h1>
        <p className="mt-3 font-serif text-lg italic text-blush">Somewhere under this same sky, I&apos;m thinking of you.</p>
        <p className="mt-1 text-sm text-mauve">Different places. Different routines. One little world.</p>
      </header>
      <ScenePeek ctx={ctx} event="stargaze" className="mb-8" />
      <SkyClient me={ctx.person} places={data.places} wishes={data.wishes} invitations={data.invitations} session={data.session}
        serverNow={Date.now()} partnerJoined={!!ctx.otherUserId} />
    </main>
  );
}
