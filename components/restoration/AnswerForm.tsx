"use client";

import { useEffect, useRef, useState } from "react";
import { useRouter } from "next/navigation";
import { saveAnswer, submitPerspective } from "@/lib/actions/restorations";
import { MAX_ANSWER_LENGTH } from "@/lib/restoration";

interface Props { restorationId: string; questions: { id: string; text: string }[]; initial: Record<string, string>; otherName: string; accent: string }

/** Your side of the memory. Saves as you write, every question can be skipped, and nothing is shared until you hand it in. */
export default function AnswerForm({ restorationId, questions, initial, otherName, accent }: Props) {
  const router = useRouter();
  const [answers, setAnswers] = useState<Record<string, string>>(initial);
  const [saved, setSaved] = useState<Record<string, "saving" | "saved" | "error">>({});
  const [busy, setBusy] = useState(false);
  const [confirm, setConfirm] = useState(false);
  const [message, setMessage] = useState<string | null>(null);
  const timers = useRef<Record<string, ReturnType<typeof setTimeout>>>({});
  const lastSaved = useRef<Record<string, string>>({ ...initial });
  useEffect(() => { const t = timers.current; return () => Object.values(t).forEach(clearTimeout); }, []);

  async function persist(qid: string, text: string) {
    if ((lastSaved.current[qid] ?? "") === text.trim()) { setSaved((s) => ({ ...s, [qid]: "saved" })); return true; }
    setSaved((s) => ({ ...s, [qid]: "saving" }));
    const res = await saveAnswer({ restorationId, questionId: qid, text });
    if (res.ok) { lastSaved.current[qid] = text.trim(); setSaved((s) => ({ ...s, [qid]: "saved" })); return true; }
    setSaved((s) => ({ ...s, [qid]: "error" })); setMessage(res.error); return false;
  }
  function change(qid: string, text: string) {
    const t = text.slice(0, MAX_ANSWER_LENGTH);
    setAnswers((a) => ({ ...a, [qid]: t }));
    clearTimeout(timers.current[qid]);
    timers.current[qid] = setTimeout(() => void persist(qid, t), 900);
  }
  async function submit() {
    setBusy(true); setMessage(null);
    try {
      Object.values(timers.current).forEach(clearTimeout);
      for (const q of questions) if (!(await persist(q.id, answers[q.id] ?? ""))) return;
      const res = await submitPerspective(restorationId);
      if (!res.ok) { setMessage(res.error); return; }
      router.refresh();
    } finally { setBusy(false); setConfirm(false); }
  }
  const any = questions.some((q) => (answers[q.id] ?? "").trim());

  return (
    <section aria-label="Your side of the memory" className="space-y-6">
      {questions.map((q) => (
        <div key={q.id} className="stationery rounded-sm p-5 shadow-lg">
          <label htmlFor={`a-${q.id}`} className="font-serif text-lg italic text-burgundy">{q.text}</label>
          <textarea id={`a-${q.id}`} rows={3} value={answers[q.id] ?? ""} onChange={(e) => change(q.id, e.target.value)} onBlur={() => { clearTimeout(timers.current[q.id]); void persist(q.id, answers[q.id] ?? ""); }}
            disabled={busy} placeholder="Whatever you remember — or leave it blank, that's okay."
            className={`mt-2 w-full resize-y bg-transparent font-hand text-2xl leading-[34px] placeholder:text-burgundy/35 focus:outline-none ${accent}`} />
          <p aria-live="polite" className="min-h-4 text-xs text-burgundy/60">{saved[q.id] === "saving" ? "Saving…" : saved[q.id] === "saved" ? "Saved — only you can see this" : saved[q.id] === "error" ? "Not saved yet" : ""}</p>
        </div>
      ))}
      <div className="text-center">
        <p role="status" aria-live="polite" className="mb-3 min-h-5 text-sm text-blush">{message}</p>
        {!confirm ? (
          <button type="button" disabled={!any || busy} onClick={() => setConfirm(true)} className="rounded-full bg-rose px-7 py-3 font-medium text-ink shadow transition hover:bg-blush disabled:opacity-40">Hand in my side</button>
        ) : (
          <div role="alertdialog" aria-label="Hand in your side" className="glass mx-auto max-w-md rounded-2xl p-5">
            <p className="font-serif text-lg text-cream">Once you hand it in, your words are locked.</p>
            <p className="mt-1 text-sm text-mauve">{otherName} will only see them when they&apos;ve shared theirs too.</p>
            <div className="mt-4 flex justify-center gap-3">
              <button type="button" onClick={() => setConfirm(false)} disabled={busy} className="rounded-full border border-cream/25 px-5 py-2 text-sm text-cream">Keep writing</button>
              <button type="button" onClick={submit} disabled={busy} className="rounded-full bg-rose px-6 py-2 text-sm font-medium text-ink">{busy ? "Handing in…" : "Hand it in"}</button>
            </div>
          </div>
        )}
      </div>
    </section>
  );
}
