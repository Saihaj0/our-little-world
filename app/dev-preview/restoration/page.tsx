import { notFound } from "next/navigation";
import RevealStage from "@/components/restoration/RevealStage";

/** DEV-ONLY preview with obviously-fake fixture text, to check the reveal's look without a Supabase project. 404 in production. */
export const dynamic = "force-dynamic";

const questions = [
  { id: "q1", text: "What do you remember most about this moment?" },
  { id: "q2", text: "What were you feeling at that time?" },
];

export default function Page() {
  if (process.env.NODE_ENV === "production") notFound();
  return (
    <main className="mx-auto max-w-4xl px-5 py-16">
      <p className="mb-8 text-center text-xs uppercase tracking-[0.3em] text-mauve">Dev preview — fixture data, not real content</p>
      <h1 className="mb-8 text-center font-serif text-4xl text-cream">[FIXTURE] A sample memory</h1>
      <RevealStage title="[FIXTURE] A sample memory" dateText="1 July 2026" locationText="Sample place" photoUrl="/photos/WhatsApp Image 2026-10-14 at 2.44.47 PM.jpeg" questions={questions}
        sides={[
          { name: "Saihaj", person: "saihaj", answers: { q1: "[FIXTURE] Sample words from one side, to check the handwriting and layout.", q2: "[FIXTURE] Sample feelings." } },
          { name: "Dumbo", person: "dumbo", answers: { q1: "[FIXTURE] Sample words from the other side, a little longer so the two notes sit at different heights beside each other on wide screens." } },
        ]} animate />
    </main>
  );
}
