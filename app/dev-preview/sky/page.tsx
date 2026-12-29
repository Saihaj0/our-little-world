import { notFound } from "next/navigation";
import SkyPreview from "./SkyPreview";

/** DEV-ONLY: the sky at different moments, with obviously-fake fixture wishes. 404 in production. */
export const dynamic = "force-dynamic";

const wishes = [
  { id: "00000000-0000-4000-8000-0000000000a1", label: "[FIXTURE] wish one", fulfilled: false },
  { id: "00000000-0000-4000-8000-0000000000a2", label: "[FIXTURE] wish two", fulfilled: true },
  { id: "00000000-0000-4000-8000-0000000000a3", label: "[FIXTURE] wish three", fulfilled: false },
];
const cases: { title: string; iso: string; a: string; b: string }[] = [
  { title: "Sunrise here · day there", iso: "2026-12-29T01:00:00Z", a: "Asia/Kolkata", b: "Asia/Tokyo" },
  { title: "Sunset here · day there", iso: "2026-12-29T12:30:00Z", a: "Asia/Kolkata", b: "Europe/London" },
  { title: "Midnight here · afternoon there", iso: "2026-12-29T18:30:00Z", a: "Asia/Kolkata", b: "America/New_York" },
  { title: "Night in both", iso: "2026-12-29T20:00:00Z", a: "Asia/Kolkata", b: "Asia/Dubai" },
];

export default function Page() {
  if (process.env.NODE_ENV === "production") notFound();
  return (
    <main className="mx-auto max-w-5xl space-y-10 px-4 py-12">
      <p className="text-center text-xs uppercase tracking-[0.3em] text-mauve">Dev preview — fixture data, not real content</p>
      {cases.map((c, i) => (
        <section key={c.title} aria-label={c.title}>
          <h2 className="mb-2 text-center text-sm text-mauve">{c.title}</h2>
          <SkyPreview saihaj={{ timezone: c.a, label: "Mumbai" }} dumbo={{ timezone: c.b, label: c.b.split("/")[1].replace("_", " ") }} now={Date.parse(c.iso)} wishes={wishes} shared={i === 3} burstKey={1} />
        </section>
      ))}
    </main>
  );
}
