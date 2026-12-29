"use client";

import { useRef, useState } from "react";
import { useRouter } from "next/navigation";
import { AnimatePresence, motion } from "framer-motion";
import MediaPicker from "@/components/media/MediaPicker";
import { createDraftPost, publishPost } from "@/lib/actions/diary";
import { uploadPending, type PendingMedia } from "@/lib/client/upload";
import { MAX_LOCATION_LENGTH, MAX_POST_LENGTH, MOODS, MOOD_IDS, type MoodId } from "@/lib/diary";

/** "Add a little moment" — words, mood, place, photos, voice notes, video. Previews first; nothing is shared until you press the button. */
export default function Composer({ otherName, resume }: { otherName: string; resume?: { id: string; content: string } | null }) {
  const router = useRouter();
  const [text, setText] = useState(resume?.content ?? "");
  const [mood, setMood] = useState<MoodId | null>(null);
  const [place, setPlace] = useState("");
  const [media, setMedia] = useState<PendingMedia[]>([]);
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState<string | null>(null);
  const [shared, setShared] = useState(false);
  // One token per moment: a double-tap or retry can never create two posts.
  const token = useRef(crypto.randomUUID());
  const draftId = useRef<string | null>(resume?.id ?? null);

  const updateMedia = (id: string, patch: Partial<PendingMedia>) => setMedia((m) => m.map((x) => (x.id === id ? { ...x, ...patch } : x)));
  const nothing = !text.trim() && media.length === 0;

  async function share() {
    if (busy || nothing) return;
    setBusy(true); setMessage(null);
    try {
      if (!draftId.current) {
        const draft = await createDraftPost({ content: text, mood, location: place, clientToken: token.current });
        if (!draft.ok) { setMessage(draft.error); return; }
        if (draft.alreadyPublished) { reset(); router.refresh(); return; }
        draftId.current = draft.postId;
      }
      const ok = media.length === 0 || (await uploadPending(media, { column: "post_id", id: draftId.current }, updateMedia));
      if (!ok) { setMessage("That little moment couldn't be uploaded. Would you like to try again? Your words are safe."); return; }
      const res = await publishPost(draftId.current);
      if (!res.ok) { setMessage(res.error); return; }
      setShared(true);
      setTimeout(() => setShared(false), 2600);
      reset();
      router.refresh();
    } finally {
      setBusy(false);
    }
  }
  function reset() {
    setText(""); setMood(null); setPlace(""); setMedia([]);
    draftId.current = null; token.current = crypto.randomUUID();
  }

  return (
    <section aria-label="Add a little moment" className="stationery relative mx-auto max-w-2xl rounded-sm p-5 sm:p-7">
      <h2 className="font-serif text-2xl italic text-burgundy">Add a little moment</h2>
      <label htmlFor="moment-text" className="sr-only">What happened today?</label>
      <textarea id="moment-text" value={text} onChange={(e) => setText(e.target.value.slice(0, MAX_POST_LENGTH))} disabled={busy} rows={4}
        placeholder="Something you wish the other person was here for…"
        className="mt-3 w-full resize-y bg-transparent font-hand text-2xl leading-[34px] text-burgundy placeholder:text-burgundy/40 focus:outline-none" />
      <fieldset className="mt-3" disabled={busy}>
        <legend className="mb-2 text-xs uppercase tracking-[0.25em] text-burgundy/60">How are you feeling?</legend>
        <div className="flex flex-wrap gap-2">
          {MOOD_IDS.map((m) => (
            <button key={m} type="button" aria-pressed={mood === m} onClick={() => setMood(mood === m ? null : m)}
              className={`rounded-full border px-3 py-1 text-sm transition ${mood === m ? "border-burgundy bg-burgundy/15 text-burgundy" : "border-burgundy/25 text-burgundy/80 hover:bg-burgundy/10"}`}>
              <span aria-hidden>{MOODS[m].icon}</span> {MOODS[m].label}
            </button>
          ))}
        </div>
      </fieldset>
      <label className="mt-4 block text-sm text-burgundy/80">
        <span className="sr-only">Where are you? (optional)</span>
        <input value={place} onChange={(e) => setPlace(e.target.value.slice(0, MAX_LOCATION_LENGTH))} disabled={busy} placeholder="📍 Where are you? (optional — only if you like)"
          className="w-full border-b border-burgundy/25 bg-transparent py-1 placeholder:text-burgundy/40 focus:border-burgundy focus:outline-none" />
      </label>
      <div className="mt-4"><MediaPicker items={media} onChange={setMedia} allow={["image", "video", "audio"]} disabled={busy} /></div>
      <div className="mt-5 flex flex-wrap items-center justify-between gap-3">
        <p role="status" aria-live="polite" className="min-h-5 flex-1 text-sm text-burgundy/80">{busy ? "Sharing your little moment…" : message}</p>
        <button type="button" onClick={share} disabled={busy || nothing}
          className="rounded-full bg-burgundy px-6 py-2.5 text-sm font-medium text-cream shadow transition hover:bg-burgundy/90 disabled:opacity-40">
          Share with {otherName}
        </button>
      </div>
      <AnimatePresence>
        {shared && (
          <motion.div initial={{ opacity: 0, scale: 0.9 }} animate={{ opacity: 1, scale: 1 }} exit={{ opacity: 0 }} role="status"
            className="absolute inset-0 grid place-items-center rounded-sm bg-paper/95 text-center">
            <p className="font-serif text-3xl italic text-burgundy">Pinned to our scrapbook 📌</p>
          </motion.div>
        )}
      </AnimatePresence>
    </section>
  );
}
