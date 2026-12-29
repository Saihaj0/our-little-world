"use client";

import { useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { Heart } from "lucide-react";
import MediaGallery from "@/components/media/MediaGallery";
import MediaPicker from "@/components/media/MediaPicker";
import ReplyBox from "@/components/replies/ReplyBox";
import { setRestorationTimeline, toggleFavouriteRestoration, updateSharedCaption } from "@/lib/actions/restorations";
import { uploadPending, type PendingMedia } from "@/lib/client/upload";
import { MAX_CAPTION_LENGTH } from "@/lib/restoration";
import type { MediaItem } from "@/lib/server/media";

interface Props { id: string; caption: string; version: number; favourite: boolean; onTimeline: boolean; extra: MediaItem[]; completedAt: string | null }

/** Everything you can do with a restored memory: a caption you write together, more photos, a place on our timeline, a reply. */
export default function CompletedExtras({ id, caption, version, favourite, onTimeline, extra, completedAt }: Props) {
  const router = useRouter();
  const [pending, start] = useTransition();
  const [text, setText] = useState(caption);
  const [ver, setVer] = useState(version);
  const [note, setNote] = useState<string | null>(null);
  const [fav, setFav] = useState(favourite);
  const [tl, setTl] = useState(onTimeline);
  const [media, setMedia] = useState<PendingMedia[]>([]);
  const [uploading, setUploading] = useState(false);
  const update = (mid: string, patch: Partial<PendingMedia>) => setMedia((m) => m.map((x) => (x.id === mid ? { ...x, ...patch } : x)));

  function saveCaption() {
    start(async () => {
      const res = await updateSharedCaption(id, ver, text);
      if (res.ok) { setVer(res.version); setNote("Caption saved for both of you. 💗"); router.refresh(); return; }
      setNote(res.error);
      if (res.error.includes("changed the caption")) router.refresh(); // pull in the latest; the typed text stays so nothing is lost
    });
  }
  async function addMedia() {
    setUploading(true);
    const ok = await uploadPending(media, { column: "restoration_id", id }, update);
    setUploading(false);
    if (ok) { setMedia([]); router.refresh(); } else setNote("Some of that couldn't be uploaded. You can try again.");
  }
  const when = completedAt ? new Date(completedAt).toLocaleDateString("en-IN", { day: "numeric", month: "long", year: "numeric", timeZone: "Asia/Kolkata" }) : null;

  return (
    <div className="mt-14 space-y-10">
      {when && <p className="text-center font-serif italic text-blush">Restored together on {when} ✦</p>}
      <section aria-label="Our caption" className="stationery mx-auto max-w-xl rounded-sm p-5">
        <label htmlFor="caption" className="text-xs uppercase tracking-[0.25em] text-burgundy/60">Our caption — written together</label>
        <textarea id="caption" rows={2} value={text} onChange={(e) => setText(e.target.value.slice(0, MAX_CAPTION_LENGTH))} placeholder="A line for this memory, from both of us…"
          className="mt-2 w-full resize-y bg-transparent font-hand text-2xl text-burgundy placeholder:text-burgundy/35 focus:outline-none" />
        <div className="flex items-center justify-between gap-3">
          <p role="status" aria-live="polite" className="min-h-5 flex-1 text-sm text-burgundy/80">{note}</p>
          <button type="button" onClick={saveCaption} disabled={pending} className="rounded-full bg-burgundy px-5 py-2 text-sm text-cream disabled:opacity-40">Save caption</button>
        </div>
      </section>

      <section aria-label="More from this day" className="mx-auto max-w-xl text-center">
        <h3 className="font-serif text-xl text-cream">More from this day</h3>
        <MediaGallery items={extra} tone="night" />
        <div className="mt-4 flex justify-center"><div className="w-full max-w-md text-left"><MediaPicker items={media} onChange={setMedia} allow={["image", "audio"]} tone="night" disabled={uploading} /></div></div>
        {media.length > 0 && <button type="button" onClick={addMedia} disabled={uploading} className="mt-3 rounded-full bg-rose px-5 py-2 text-sm font-medium text-ink disabled:opacity-40">{uploading ? "Adding…" : "Add to this memory"}</button>}
      </section>

      <div className="flex flex-wrap justify-center gap-3">
        <button type="button" aria-pressed={fav} onClick={() => { const n = !fav; setFav(n); start(async () => { const r = await toggleFavouriteRestoration(id, n); if (!r.ok) { setFav(!n); setNote(r.error); } }); }}
          className={`inline-flex items-center gap-2 rounded-full border px-4 py-2 text-sm transition ${fav ? "border-rose/60 text-rose" : "border-cream/20 text-mauve hover:text-cream"}`}><Heart className="h-4 w-4" aria-hidden fill={fav ? "currentColor" : "none"} /> {fav ? "A favourite" : "Make it a favourite"}</button>
        <button type="button" aria-pressed={tl} onClick={() => { const n = !tl; setTl(n); start(async () => { const r = await setRestorationTimeline(id, n); if (!r.ok) { setTl(!n); setNote(r.error); } }); }}
          className={`rounded-full border px-4 py-2 text-sm transition ${tl ? "border-rose/60 text-rose" : "border-cream/20 text-mauve hover:text-cream"}`}>{tl ? "On our timeline ✓" : "Add to our timeline"}</button>
      </div>

      <ReplyBox target={{ kind: "restoration", restorationId: id }} heading="Something to add, from you" />
    </div>
  );
}
