"use client";

import { useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { confirmReunion } from "@/lib/actions/characters";

/** A reunion is only ever recorded by hand — by one of you, for a day you were really together. */
export default function ReunionForm({ max, min, past }: { max: string; min: string; past: { id: string; metOn: string }[] }) {
  const router = useRouter();
  const [day, setDay] = useState(max);
  const [pending, start] = useTransition();
  const [note, setNote] = useState<string | null>(null);
  const fmt = (d: string) => new Date(`${d}T00:00:00+05:30`).toLocaleDateString("en-IN", { day: "numeric", month: "long", year: "numeric", timeZone: "Asia/Kolkata" });
  return (
    <section aria-label="Mark a reunion" className="glass mx-auto mt-12 max-w-xl rounded-2xl p-6 text-center">
      <h3 className="font-serif text-xl text-cream">Together again?</h3>
      <p className="mt-1 text-sm text-mauve">Either of you can mark a day you were with each other. It&apos;s never guessed — only you can say.</p>
      <div className="mt-4 flex flex-wrap items-center justify-center gap-3">
        <input type="date" aria-label="The day you met" value={day} min={min} max={max} onChange={(e) => setDay(e.target.value)} className="rounded-lg border border-cream/20 bg-transparent px-3 py-1.5 text-sm text-cream" />
        <button type="button" disabled={pending || !day} onClick={() => start(async () => { const r = await confirmReunion(day); setNote(r.ok ? (r.isNew ? "Noted. 🧳" : "That day was already marked.") : r.error); if (r.ok) router.refresh(); })}
          className="rounded-full bg-rose px-5 py-2 text-sm font-medium text-ink disabled:opacity-50">We were together</button>
      </div>
      <p role="status" aria-live="polite" className="mt-2 min-h-5 text-sm text-blush">{note}</p>
      {past.length > 0 && <p className="mt-2 text-xs text-mauve">Marked: {past.map((p) => fmt(p.metOn)).join(" · ")}</p>}
    </section>
  );
}
