/* eslint-disable @next/next/no-img-element */
import type { Metadata } from "next";
import Link from "next/link";
import { notFound, redirect } from "next/navigation";
import AnswerForm from "@/components/restoration/AnswerForm";
import CompletedExtras from "@/components/restoration/CompletedExtras";
import RestorationLive from "@/components/restoration/RestorationLive";
import RevealStage, { type Side } from "@/components/restoration/RevealStage";
import ScenePeek from "@/components/characters/ScenePeek";
import { getCurrentUser } from "@/lib/auth/current";
import { isUuid } from "@/lib/media";
import { getMemberContext } from "@/lib/server/context";
import { loadRestoration } from "@/lib/server/restorations";
import { PEOPLE } from "@/lib/supabase/config";
import RestorationActions from "./RestorationActions";
import FirstViewFlag from "./FirstViewFlag";

export const metadata: Metadata = { title: "A restored memory" };
export const dynamic = "force-dynamic";

export default async function RestorationPage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const me = await getCurrentUser();
  if (!me) redirect("/welcome");
  const ctx = await getMemberContext();
  if (!ctx || !isUuid(id)) notFound();
  const r = await loadRestoration(ctx, id);
  if (!r) notFound();

  const toMap = (a: { questionId: string; text: string }[]) => Object.fromEntries(a.map((x) => [x.questionId, x.text]));
  const mine = toMap(r.myAnswers), theirs = toMap(r.theirAnswers);
  const meIsSaihaj = ctx.person === "saihaj";
  const sides: [Side, Side] = [
    { name: PEOPLE.saihaj.name, person: "saihaj", answers: meIsSaihaj ? mine : theirs },
    { name: PEOPLE.dumbo.name, person: "dumbo", answers: meIsSaihaj ? theirs : mine },
  ];
  const accent = ctx.person === "dumbo" ? "text-[#9c2f4f]" : "text-burgundy";
  const qs = r.questions.map((q) => ({ id: q.id, text: q.text }));

  return (
    <main className="mx-auto min-h-screen max-w-4xl px-5 py-16 sm:py-24">
      <RestorationLive />
      <Link href="/restoration" className="text-sm text-mauve transition hover:text-rose">← Back to the Restoration Room</Link>
      <header className="mb-10 mt-8 text-center">
        <h1 className="font-serif text-4xl text-cream sm:text-5xl">{r.title}</h1>
        <p className="mt-2 text-sm text-mauve">{[r.dateText, r.locationText].filter(Boolean).join(" · ") || "A moment worth remembering"}</p>
      </header>

      {r.stage === "completed" ? (
        <>
          <FirstViewFlag id={r.id}>{(animate) => (
            <RevealStage title={r.title} dateText={r.dateText} locationText={r.locationText} photoUrl={r.photoUrl} questions={qs} sides={sides} animate={animate} />
          )}</FirstViewFlag>
          <ScenePeek ctx={ctx} event="restoration" photoUrl={r.photoUrl} className="mt-10" />
          <CompletedExtras id={r.id} caption={r.sharedCaption} version={r.captionVersion} favourite={r.favourite} onTimeline={r.onTimeline} extra={r.extraMedia} completedAt={r.completedAt} />
        </>
      ) : (
        <>
          {r.photoUrl && <figure className="mx-auto mb-10 max-w-sm -rotate-1 rounded-sm bg-white p-3 pb-8 shadow-2xl"><img src={r.photoUrl} alt={`The photograph for “${r.title}”`} className="max-h-96 w-full object-cover" /></figure>}
          {r.stage === "draft" && <RestorationActions id={r.id} otherName={r.otherName} mode="draft" />}
          {r.stage === "waiting_for_me" && (
            <>
              <p className="mb-8 text-center font-serif italic text-blush">{r.creatorName} would like to remember this with you. Your answers stay private until you&apos;ve both handed in your side. 🤍</p>
              <AnswerForm restorationId={r.id} questions={qs} initial={mine} otherName={r.otherName} accent={accent} />
              <StatusLines r={r} />
              {r.mine && <RestorationActions id={r.id} otherName={r.otherName} mode="open" />}
            </>
          )}
          {r.stage === "waiting_for_them" && (
            <div className="mx-auto max-w-md text-center">
              <p className="font-serif text-2xl text-cream">Your side is safely handed in. 🤍</p>
              <p className="mt-3 text-mauve">When {r.otherName} has shared theirs, this memory will come back to life — for both of you at once.</p>
              <StatusLines r={r} />
              {r.mine && <RestorationActions id={r.id} otherName={r.otherName} mode="open" />}
            </div>
          )}
        </>
      )}
    </main>
  );
}

function StatusLines({ r }: { r: NonNullable<Awaited<ReturnType<typeof loadRestoration>>> }) {
  return (
    <ul className="mx-auto mt-8 max-w-md space-y-1 text-center text-sm text-mauve" aria-label="Who has finished">
      <li>{r.statusLines.me}</li>
      <li>{r.statusLines.them}</li>
    </ul>
  );
}
