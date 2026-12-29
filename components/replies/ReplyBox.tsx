"use client";

/**
 * "A Little Something From You" — a handwritten reply on stationery, for any
 * letter, memory, story or monthsary letter. One component, used everywhere.
 *
 * Nothing here is trusted for security: it only calls server actions, which
 * run as the signed-in person, and the database decides what is allowed.
 */

import { useCallback, useEffect, useRef, useState } from "react";
import { AnimatePresence, motion } from "framer-motion";
import { Eye, PenLine, Trash2 } from "lucide-react";
import MediaGallery from "@/components/media/MediaGallery";
import MediaPicker from "@/components/media/MediaPicker";
import SealingEnvelope from "@/components/replies/SealingEnvelope";
import { useSharedWorld } from "@/components/shared/SharedWorldProvider";
import { deleteReply, loadReplies, saveReply, sealReply, type ReplyTarget, type ReplyView } from "@/lib/actions/replies";
import { useRealtimeTable } from "@/lib/client/realtime";
import { uploadPending, type PendingMedia } from "@/lib/client/upload";

const when = (iso: string | null) =>
  iso ? new Date(iso).toLocaleDateString("en-IN", { day: "numeric", month: "long", year: "numeric", timeZone: "Asia/Kolkata" }) : "";

export default function ReplyBox({ target, heading = "A little something from you" }: { target: ReplyTarget; heading?: string }) {
  const { enabled, person } = useSharedWorld();
  const [replies, setReplies] = useState<ReplyView[] | null>(null);
  const [loadError, setLoadError] = useState(false);
  const [text, setText] = useState("");
  const [editingId, setEditingId] = useState<string | null>(null);
  const [media, setMedia] = useState<PendingMedia[]>([]);
  const [preview, setPreview] = useState(false);
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState<string | null>(null);
  const [sealed, setSealed] = useState(false);
  const token = useRef(crypto.randomUUID());
  const hydratedDraft = useRef(false);

  const key = target.kind === "monthsary" ? target.letterId : target.kind === "post" ? target.postId : target.kind === "restoration" ? target.restorationId : `${target.staticKind}:${target.key}`;
  const filter = target.kind === "monthsary" ? `monthsary_letter_id=eq.${target.letterId}` : target.kind === "post" ? `post_id=eq.${target.postId}` : target.kind === "restoration" ? `restoration_id=eq.${target.restorationId}` : `static_key=eq.${target.key}`;

  const refresh = useCallback(async () => {
    const res = await loadReplies(target);
    if (!res.ok) { setLoadError(true); return; }
    setLoadError(false);
    setReplies(res.replies);
    // Pick my unsent draft back up exactly once.
    if (!hydratedDraft.current) {
      hydratedDraft.current = true;
      const draft = res.replies.find((r) => r.mine && !r.sealed);
      if (draft) { setText(draft.content); setEditingId(draft.id); }
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [key]);

  const { connected } = useRealtimeTable({ channel: `replies:${key}`, table: "replies", filter, enabled, onSync: refresh });
  useEffect(() => { if (enabled) void refresh(); }, [enabled, refresh]);

  if (!enabled) return null;

  const updateMedia = (id: string, patch: Partial<PendingMedia>) => setMedia((m) => m.map((x) => (x.id === id ? { ...x, ...patch } : x)));
  const editing = replies?.find((r) => r.id === editingId) ?? null;
  const sealedAlready = !!editing?.sealed;
  const others = (replies ?? []).filter((r) => r.sealed || r.id !== editingId);
  const shown = others.filter((r) => r.sealed);

  async function submit(seal: boolean) {
    if (busy) return;
    setMessage(null);
    if (seal && !text.trim()) { setMessage("Write a few words first. 💌"); return; }
    setBusy(true);
    try {
      const saved = await saveReply({ target, content: text, replyId: editingId ?? undefined, clientToken: token.current });
      if (!saved.ok) { setMessage(saved.error); return; }
      setEditingId(saved.replyId);
      const ok = media.length === 0 || (await uploadPending(media, { column: "reply_id", id: saved.replyId }, updateMedia));
      if (!ok) { setMessage("A little attachment didn't make it. Try again — your words are safe."); return; }
      if (seal && !sealedAlready) {
        const res = await sealReply(saved.replyId);
        if (!res.ok) { setMessage(res.error); return; }
        setSealed(true);
        setTimeout(() => setSealed(false), 2600);
        setText(""); setEditingId(null); setMedia([]); setPreview(false);
        token.current = crypto.randomUUID();
        hydratedDraft.current = true;
      } else {
        setMessage(seal ? "Saved. 💌" : "Draft saved — only you can see it.");
        setMedia((m) => m.filter((x) => x.status !== "done"));
      }
      await refresh();
    } finally {
      setBusy(false);
    }
  }

  async function remove(id: string) {
    if (!confirm("Delete this reply? This can't be undone.")) return;
    const res = await deleteReply(id);
    if (!res.ok) { setMessage(res.error); return; }
    if (id === editingId) { setText(""); setEditingId(null); }
    await refresh();
  }

  const heart = person === "dumbo" ? "Dumbo" : "Saihaj";

  return (
    <section aria-label={heading} className="mt-10 border-t border-dashed border-rose/25 pt-8">
      <h4 className="font-serif text-xl italic text-rose">{heading}</h4>
      {!connected && replies && <p className="mt-1 text-xs text-mauve">Live updates are catching up…</p>}

      {replies === null && !loadError && <p className="mt-4 text-sm text-mauve">Finding your little words…</p>}
      {loadError && <p role="alert" className="mt-4 text-sm text-mauve">Those words couldn&apos;t be loaded just now. Please try again in a moment.</p>}

      <ul className="mt-4 space-y-5">
        {shown.map((r) => (
          <li key={r.id} className="stationery -rotate-[0.4deg] rounded-sm p-5 sm:p-6">
            <p className="whitespace-pre-line font-hand text-2xl leading-[34px]">{r.content}</p>
            <MediaGallery items={r.attachments} />
            <p className="mt-4 flex flex-wrap items-center justify-between gap-2 font-hand text-xl">
              <span>— {r.authorName}, {when(r.publishedAt)}</span>
              {r.mine && (
                <span className="flex gap-3 font-sans text-xs">
                  <button type="button" onClick={() => { setEditingId(r.id); setText(r.content); setPreview(false); }} className="inline-flex items-center gap-1 underline underline-offset-2"><PenLine className="h-3 w-3" aria-hidden />Edit</button>
                  <button type="button" onClick={() => remove(r.id)} className="inline-flex items-center gap-1 underline underline-offset-2"><Trash2 className="h-3 w-3" aria-hidden />Delete</button>
                </span>
              )}
            </p>
          </li>
        ))}
      </ul>

      <div className="stationery relative mt-6 rounded-sm p-5 sm:p-6">
        <AnimatePresence mode="wait">
          {sealed ? (
            <motion.div key="sealed" initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }} className="py-6 text-center">
              <SealingEnvelope />
              <p role="status" className="mt-3 font-hand text-2xl">Sealed, and on its way. 💌</p>
            </motion.div>
          ) : (
            <motion.div key="write" initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }}>
              <label htmlFor={`reply-${key}`} className="sr-only">Your reply</label>
              {preview ? (
                <p className="min-h-32 whitespace-pre-line font-hand text-2xl leading-[34px]">{text || "Nothing written yet."}</p>
              ) : (
                <textarea
                  id={`reply-${key}`} value={text} maxLength={10000} rows={6} disabled={busy}
                  onChange={(e) => setText(e.target.value)}
                  placeholder="Write whatever your heart wants to say..."
                  className="w-full resize-y bg-transparent font-hand text-2xl leading-[34px] placeholder:text-burgundy/40 focus:outline-none"
                />
              )}
              <div className="mt-3"><MediaPicker items={media} onChange={setMedia} allow={["image", "audio"]} disabled={busy} /></div>
              <p className="mt-4 text-right font-hand text-xl">— {heart}</p>
              {message && <p role="status" className="mt-2 text-sm">{message}</p>}
              <div className="mt-4 flex flex-wrap items-center gap-3 font-sans">
                <button type="button" disabled={busy} onClick={() => submit(true)} className="rounded-full bg-burgundy px-6 py-2.5 text-sm font-medium text-cream transition hover:bg-burgundy-soft disabled:opacity-50">
                  {busy ? "Sealing…" : sealedAlready ? "Save changes" : "Seal my reply 💌"}
                </button>
                {!sealedAlready && (
                  <button type="button" disabled={busy} onClick={() => submit(false)} className="rounded-full border border-burgundy/40 px-5 py-2.5 text-sm text-burgundy transition hover:bg-burgundy/10 disabled:opacity-50">Save as draft</button>
                )}
                <button type="button" onClick={() => setPreview((p) => !p)} className="inline-flex items-center gap-1.5 text-sm underline underline-offset-2"><Eye className="h-4 w-4" aria-hidden />{preview ? "Keep writing" : "Preview"}</button>
                {editingId && (sealedAlready || text) && (
                  <button type="button" onClick={() => { setEditingId(null); setText(""); setMedia([]); }} className="text-sm underline underline-offset-2 opacity-70">Start a new one</button>
                )}
              </div>
            </motion.div>
          )}
        </AnimatePresence>
      </div>
    </section>
  );
}
