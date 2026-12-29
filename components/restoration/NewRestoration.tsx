"use client";

/* Blob previews and chosen site photos aren't suited to next/image. */
/* eslint-disable @next/next/no-img-element */

import { useRef, useState } from "react";
import { useRouter } from "next/navigation";
import MediaPicker from "@/components/media/MediaPicker";
import { createRestorationDraft, deleteRestoration, openRestoration } from "@/lib/actions/restorations";
import { uploadPending, type PendingMedia } from "@/lib/client/upload";
import { DATE_PRECISIONS, DEFAULT_QUESTIONS, MAX_CUSTOM_QUESTIONS } from "@/lib/restoration";

const PRECISION_LABEL: Record<(typeof DATE_PRECISIONS)[number], string> = {
  unknown: "I'm not sure when", exact: "An exact day", month: "A month", year: "A year", approximate: "In my own words",
};

export default function NewRestoration({ otherName, gallery }: { otherName: string; gallery: { src: string; alt: string }[] }) {
  const router = useRouter();
  const [title, setTitle] = useState("");
  const [precision, setPrecision] = useState<(typeof DATE_PRECISIONS)[number]>("unknown");
  const [date, setDate] = useState("");
  const [approx, setApprox] = useState("");
  const [place, setPlace] = useState("");
  const [photo, setPhoto] = useState<PendingMedia[]>([]);
  const [chosen, setChosen] = useState<string | null>(null);
  const [picked, setPicked] = useState<number[]>(DEFAULT_QUESTIONS.map((_, i) => i).slice(0, 5));
  const [custom, setCustom] = useState<string[]>([]);
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState<string | null>(null);
  const token = useRef(crypto.randomUUID());
  const update = (id: string, patch: Partial<PendingMedia>) => setPhoto((m) => m.map((x) => (x.id === id ? { ...x, ...patch } : x)));

  async function go(invite: boolean) {
    if (busy) return;
    setBusy(true); setMessage(null);
    try {
      const dateValue = precision === "month" ? `${date.slice(0, 7)}-01` : precision === "year" ? `${date.slice(0, 4)}-01-01` : date;
      const res = await createRestorationDraft({
        title, datePrecision: precision, memoryDate: dateValue || null, approxText: approx, locationText: place,
        staticPhotoSrc: chosen, clientToken: token.current, defaults: picked, custom,
      });
      if (!res.ok) { setMessage(res.error); return; }
      if (photo.length) {
        const ok = await uploadPending(photo, { column: "restoration_id", id: res.id }, update);
        if (!ok) { setMessage("The photograph couldn't be uploaded. Your draft is safe — try again."); return; }
      }
      if (invite) {
        const opened = await openRestoration(res.id);
        if (!opened.ok) { setMessage(opened.error); if (!photo.length && !chosen) await deleteRestoration(res.id); return; }
      }
      router.push(`/restoration/${res.id}`);
    } finally { setBusy(false); }
  }

  const field = "w-full border-b border-burgundy/25 bg-transparent py-1 text-burgundy placeholder:text-burgundy/40 focus:border-burgundy focus:outline-none";
  const chip = (on: boolean) => `rounded-full border px-3 py-1 text-sm transition ${on ? "border-burgundy bg-burgundy/15 text-burgundy" : "border-burgundy/25 text-burgundy/80 hover:bg-burgundy/10"}`;
  return (
    <section className="stationery mx-auto max-w-2xl space-y-6 rounded-sm p-5 sm:p-7" aria-label="Start a memory to restore">
      <label className="block"><span className="text-xs uppercase tracking-[0.25em] text-burgundy/60">What should we call this memory?</span>
        <input value={title} onChange={(e) => setTitle(e.target.value.slice(0, 120))} disabled={busy} placeholder="e.g. The evening we got lost" className={`${field} mt-1 font-serif text-xl italic`} /></label>

      <fieldset disabled={busy}>
        <legend className="mb-2 text-xs uppercase tracking-[0.25em] text-burgundy/60">The photograph</legend>
        <MediaPicker items={photo} onChange={(n) => { setPhoto(n.slice(-1)); if (n.length) setChosen(null); }} allow={["image"]} />
        {gallery.length > 0 && (
          <div className="mt-3">
            <p className="text-sm text-burgundy/70">…or choose one that&apos;s already in our world:</p>
            <ul className="mt-2 flex gap-2 overflow-x-auto pb-2">
              {gallery.map((g) => (
                <li key={g.src}><button type="button" aria-pressed={chosen === g.src} onClick={() => { setChosen(chosen === g.src ? null : g.src); setPhoto([]); }}
                  className={`block h-20 w-20 overflow-hidden rounded-sm border-2 ${chosen === g.src ? "border-burgundy" : "border-transparent"}`}>
                  <img src={g.src} alt={g.alt} loading="lazy" className="h-full w-full object-cover" /></button></li>
              ))}
            </ul>
          </div>
        )}
      </fieldset>

      <fieldset disabled={busy}>
        <legend className="mb-2 text-xs uppercase tracking-[0.25em] text-burgundy/60">When was it?</legend>
        <div className="flex flex-wrap gap-2">{DATE_PRECISIONS.map((p) => <button key={p} type="button" aria-pressed={precision === p} onClick={() => setPrecision(p)} className={chip(precision === p)}>{PRECISION_LABEL[p]}</button>)}</div>
        {precision === "exact" && <input type="date" aria-label="Date" value={date} onChange={(e) => setDate(e.target.value)} className={`${field} mt-3 max-w-xs`} />}
        {precision === "month" && <input type="month" aria-label="Month" value={date.slice(0, 7)} onChange={(e) => setDate(`${e.target.value}-01`)} className={`${field} mt-3 max-w-xs`} />}
        {precision === "year" && <input type="number" min={2000} max={2100} aria-label="Year" value={date.slice(0, 4)} onChange={(e) => setDate(`${e.target.value}-01-01`)} className={`${field} mt-3 max-w-xs`} />}
        {precision === "approximate" && <input value={approx} onChange={(e) => setApprox(e.target.value.slice(0, 80))} placeholder="e.g. somewhere around the rains" className={`${field} mt-3`} />}
      </fieldset>

      <label className="block"><span className="sr-only">Where was it? (optional)</span>
        <input value={place} onChange={(e) => setPlace(e.target.value.slice(0, 80))} disabled={busy} placeholder="📍 Where was it? (optional)" className={field} /></label>

      <fieldset disabled={busy}>
        <legend className="mb-2 text-xs uppercase tracking-[0.25em] text-burgundy/60">Questions you&apos;ll both answer</legend>
        <ul className="space-y-1.5">
          {DEFAULT_QUESTIONS.map((q, i) => (
            <li key={q}><label className="flex cursor-pointer items-start gap-2 text-sm text-burgundy">
              <input type="checkbox" className="mt-1" checked={picked.includes(i)} onChange={() => setPicked((p) => (p.includes(i) ? p.filter((x) => x !== i) : [...p, i]))} />{q}</label></li>
          ))}
        </ul>
        {custom.map((c, i) => (
          <div key={i} className="mt-2 flex gap-2"><input value={c} onChange={(e) => setCustom((cs) => cs.map((x, j) => (j === i ? e.target.value.slice(0, 300) : x)))} placeholder="Your own question" className={field} />
            <button type="button" onClick={() => setCustom((cs) => cs.filter((_, j) => j !== i))} className="text-sm text-burgundy/70 underline">remove</button></div>
        ))}
        {custom.length < MAX_CUSTOM_QUESTIONS && <button type="button" onClick={() => setCustom((c) => [...c, ""])} className="mt-3 text-sm text-burgundy underline underline-offset-4">+ Add a question of your own</button>}
      </fieldset>

      <div className="flex flex-wrap items-center justify-between gap-3">
        <p role="status" aria-live="polite" className="min-h-5 flex-1 text-sm text-burgundy/80">{busy ? "Setting up your memory…" : message}</p>
        <div className="flex gap-2">
          <button type="button" onClick={() => go(false)} disabled={busy || !title.trim()} className="rounded-full border border-burgundy/40 px-5 py-2.5 text-sm text-burgundy disabled:opacity-40">Save as a draft</button>
          <button type="button" onClick={() => go(true)} disabled={busy || !title.trim() || (photo.length === 0 && !chosen)} className="rounded-full bg-burgundy px-6 py-2.5 text-sm font-medium text-cream shadow disabled:opacity-40">Invite {otherName} to remember 📷</button>
        </div>
      </div>
    </section>
  );
}
