import type { Metadata } from "next";
import { notFound, redirect } from "next/navigation";
import Bear from "@/components/characters/Bear";
import { CharacterScene } from "@/components/characters/CharacterPair";
import Customizer from "@/components/characters/Customizer";
import { getCurrentUser } from "@/lib/auth/current";
import { celebrationToday } from "@/lib/characters";
import { parseDateOnly } from "@/lib/monthsary";
import { getMemberContext } from "@/lib/server/context";
import { loadCharacters } from "@/lib/server/characters";
import { PEOPLE } from "@/lib/supabase/config";

export const metadata: Metadata = { title: "Our Little Characters" };
export const dynamic = "force-dynamic";

export default async function CharactersPage() {
  const me = await getCurrentUser();
  if (!me) redirect("/welcome");
  const ctx = await getMemberContext();
  if (!ctx) notFound();
  const data = await loadCharacters(ctx);
  const other = ctx.person === "saihaj" ? "dumbo" : "saihaj";
  const today = celebrationToday(parseDateOnly(ctx.startDate), new Date());
  return (
    <>
      <CharacterScene saihaj={data.looks.saihaj} dumbo={data.looks.dumbo} event={today} className="mb-12" />
      <h2 className="mb-6 text-center font-serif text-2xl text-cream">Dress {PEOPLE[ctx.person].name}&apos;s bear</h2>
      <Customizer initial={data.looks[ctx.person]} unlocked={Object.keys(data.unlocked)} name={PEOPLE[ctx.person].name} />
      <section aria-label={`${PEOPLE[other].name}'s bear`} className="mt-16 text-center">
        <h2 className="font-serif text-2xl text-cream">{PEOPLE[other].name}&apos;s bear</h2>
        <p className="mt-1 text-sm text-mauve">Dressed by {PEOPLE[other].name}. You&apos;ll see any change here as soon as it&apos;s saved.</p>
        <Bear look={data.looks[other]} label={`${PEOPLE[other].name}'s bear`} className="mx-auto mt-4 w-full max-w-[14rem]" />
      </section>
    </>
  );
}
