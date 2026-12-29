"use client";

import { useRef, useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { Bold, Eye, Italic, Trash2 } from "lucide-react";
import MediaGallery from "@/components/media/MediaGallery";
import MediaPicker from "@/components/media/MediaPicker";
import RichText from "@/components/monthsary/RichText";
import { deleteAttachment } from "@/lib/actions/media";
import { uploadPending, type PendingMedia } from "@/lib/client/upload";
import { wrapSelection } from "@/lib/richtext";
import type { MediaItem } from "@/lib/server/media";
import { saveLetter } from "../actions";

interface Props {
  options: { n: number; label: string }[];
  initial: {
    milestone: number; title: string; content: string; published: boolean;
    unlockDate: string; defaultUnlockDate: string; attachments: MediaItem[]; letterId: string | null;
  };
}

export default function Editor({ options, initial }: Props) {
  const router = useRouter();
  const [title, setTitle] = useState(initial.title);
  const [content, setContent] = useState(initial.content);
  const [unlockDate, setUnlockDate] = useState(initial.unlockDate || initial.defaultUnlockDate);
  const [media, setMedia] = useState<PendingMedia[]>([]);
  const [preview, setPreview] = useState(false);
  const [message, setMessage] = useState<string | null>(null);
  const [pending, start] = useTransition();
  const area = useRef<HTMLTextAreaElement>(null);

  const customDate = unlockDate !== initial.defaultUnlockDate;

  function format(marker: "**" | "*") {
    const el = area.current;
    if (!el) return;
    const r = wrapSelection(content, el.selectionStart, el.selectionEnd, marker);
    setContent(r.text);
    requestAnimationFrame(() => { el.focus(); el.setSelectionRange(r.start, r.end); });
  }

  function submit(publish: boolean) {
    setMessage(null);
    start(async () => {
      const res = await saveLetter({ milestone: initial.milestone, title, content, publish, unlockDate: customDate ? unlockDate : undefined });
      if (!res.ok) { setMessage(res.error); return; }
      const ok = media.length === 0 || (await uploadPending(media, { column: "letter_id", id: res.letterId }, (id, patch) => setMedia((m) => m.map((x) => (x.id === id ? { ...x, ...patch } : x)))));
      if (!ok) { setMessage("The letter is saved, but an attachment didn't upload. Try Save again to retry it."); return; }
      setMedia([]);
      setMessage(publish ? "Published. It unlocks for her at midnight IST on the day." : "Saved as a draft — only you can see it.");
      router.refresh();
    });
  }

  const chip = "inline-flex items-center gap-1.5 rounded-lg border border-cream/20 px-3 py-1.5 text-sm text-cream transition hover:border-rose/50";

  return (
    <form className="mt-8 space-y-6" onSubmit={(e) => e.preventDefault()}>
      <label className="block">
        <span className="text-xs uppercase tracking-widest text-mauve">Month</span>
        <select value={initial.milestone} onChange={(e) => router.push(`/monthsary/write?m=${e.target.value}`)}
          className="mt-2 w-full rounded-xl border border-cream/15 bg-ink px-4 py-3 text-cream focus:border-rose/60 focus:outline-none">
          {options.map((o) => <option key={o.n} value={o.n}>{o.label}</option>)}
        </select>
      </label>

      <label className="block">
        <span className="text-xs uppercase tracking-widest text-mauve">Title (optional)</span>
        <input value={title} maxLength={200} onChange={(e) => setTitle(e.target.value)}
          className="mt-2 w-full rounded-xl border border-cream/15 bg-transparent px-4 py-3 text-cream focus:border-rose/60 focus:outline-none" />
      </label>

      <div>
        <div className="flex flex-wrap items-center gap-2">
          <span className="text-xs uppercase tracking-widest text-mauve">Your letter</span>
          <button type="button" className={chip} onClick={() => format("**")} aria-label="Bold"><Bold className="h-4 w-4" aria-hidden /></button>
          <button type="button" className={chip} onClick={() => format("*")} aria-label="Italic"><Italic className="h-4 w-4" aria-hidden /></button>
          <button type="button" className={chip} onClick={() => setPreview((p) => !p)}><Eye className="h-4 w-4" aria-hidden />{preview ? "Keep writing" : "Preview as Dumbo will see it"}</button>
        </div>
        {preview ? (
          <div className="stationery mt-3 rounded-sm p-6 sm:p-10">
            {title && <h2 className="mb-4 font-serif text-3xl">{title}</h2>}
            <RichText text={content || "Nothing written yet."} className="font-serif text-[19px] leading-[34px]" />
            <MediaGallery items={initial.attachments} />
            <p className="mt-6 text-right font-hand text-3xl">— Saihaj</p>
          </div>
        ) : (
          <textarea ref={area} value={content} maxLength={20000} rows={16} onChange={(e) => setContent(e.target.value)}
            aria-label="Your letter"
            className="mt-3 w-full rounded-xl border border-cream/15 bg-transparent px-4 py-3 font-serif text-lg leading-8 text-blush focus:border-rose/60 focus:outline-none" />
        )}
        <p className="mt-1 text-xs text-mauve">Use **bold** and *italic*; a blank line starts a new paragraph.</p>
      </div>

      <div>
        <span className="text-xs uppercase tracking-widest text-mauve">Photos and voice notes</span>
        {initial.attachments.length > 0 && (
          <div className="mt-2">
            <MediaGallery items={initial.attachments} tone="night" />
            <ul className="mt-2 space-y-1 text-sm text-mauve">
              {initial.attachments.map((a, i) => (
                <li key={a.id}>
                  {a.type} {i + 1}{" "}
                  <button type="button" className="inline-flex items-center gap-1 underline underline-offset-2 hover:text-rose"
                    onClick={() => { if (confirm("Remove this attachment?")) start(async () => { await deleteAttachment(a.id); router.refresh(); }); }}>
                    <Trash2 className="h-3 w-3" aria-hidden /> remove
                  </button>
                </li>
              ))}
            </ul>
          </div>
        )}
        <div className="mt-3"><MediaPicker items={media} onChange={setMedia} allow={["image", "audio"]} disabled={pending} tone="night" /></div>
      </div>

      <label className="block">
        <span className="text-xs uppercase tracking-widest text-mauve">Unlocks on (midnight IST)</span>
        <input type="date" value={unlockDate} onChange={(e) => setUnlockDate(e.target.value)}
          className="mt-2 rounded-xl border border-cream/15 bg-transparent px-4 py-3 text-cream focus:border-rose/60 focus:outline-none" />
        <span className="ml-3 text-xs text-mauve">{customDate ? "Custom date" : "The monthsary itself"}</span>
      </label>

      <div className="flex flex-wrap items-center gap-3">
        <button type="button" disabled={pending} onClick={() => submit(false)}
          className="rounded-full border border-cream/25 px-6 py-2.5 text-sm text-cream transition hover:border-rose/50 disabled:opacity-50">Save draft</button>
        <button type="button" disabled={pending || content.trim().length === 0} onClick={() => submit(true)}
          className="rounded-full bg-rose px-6 py-2.5 text-sm font-medium text-ink transition hover:bg-blush disabled:opacity-50">
          {initial.published ? "Update & keep published" : "Publish / schedule"}
        </button>
        {message && <p role="status" className="text-sm text-mauve">{message}</p>}
      </div>
    </form>
  );
}
