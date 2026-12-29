"use client";

import Link from "next/link";
import { useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { Heart, MessageCircle, PenLine, Pin, Trash2 } from "lucide-react";
import MediaGallery from "@/components/media/MediaGallery";
import ReplyBox from "@/components/replies/ReplyBox";
import { deletePost, keepAsMemory, publishPost, setReaction, toggleFavouritePost, unkeepMemory, updatePost } from "@/lib/actions/diary";
import { formatTimeIST, MOODS, REACTIONS, REACTION_IDS, type ReactionId } from "@/lib/diary";
import type { PostView } from "@/lib/server/diary";

export default function PostCard({ post, otherName, index = 0, showDayLink = false, day }: { post: PostView; otherName: string; index?: number; showDayLink?: boolean; day?: string }) {
  const router = useRouter();
  const [pending, start] = useTransition();
  const [replying, setReplying] = useState(false);
  const [editing, setEditing] = useState(false);
  const [draft, setDraft] = useState(post.content);
  const [note, setNote] = useState<string | null>(null);
  const [mine, setMine] = useState<ReactionId | null>(post.myReaction);
  const [fav, setFav] = useState(post.favourite);

  const tilt = index % 2 === 0 ? "-rotate-[0.6deg]" : "rotate-[0.5deg]";
  const accent = post.authorPerson === "dumbo" ? "text-[#9c2f4f]" : "text-burgundy";
  const run = (fn: () => Promise<{ ok: boolean; error?: string }>, after?: () => void) =>
    start(async () => { const r = await fn(); if (!r.ok) setNote(r.error ?? "That didn't work."); else { setNote(null); after?.(); router.refresh(); } });

  function react(r: ReactionId) {
    const next = mine === r ? null : r;
    const before = mine;
    setMine(next);
    start(async () => { const res = await setReaction(post.id, next); if (!res.ok) { setMine(before); setNote(res.error); } else router.refresh(); });
  }
  function toggleFav() {
    const next = !fav; setFav(next);
    start(async () => { const res = await toggleFavouritePost(post.id, next); if (!res.ok) { setFav(!next); setNote(res.error); } });
  }

  return (
    <article className={`stationery relative rounded-sm p-5 shadow-lg sm:p-6 ${tilt}`} aria-label={`Moment from ${post.authorName}`}>
      <span aria-hidden className="absolute -top-3 left-1/2 h-6 w-20 -translate-x-1/2 rotate-2 bg-blush/50" />
      <header className="flex items-baseline justify-between gap-3">
        <p className={`font-hand text-2xl ${accent}`}>{post.authorName}</p>
        <p className="text-xs text-burgundy/60">
          {showDayLink && day ? <Link href={`/diary/day/${day}`} className="underline underline-offset-2">Our day</Link> : null}
          {showDayLink && day ? " · " : ""}{formatTimeIST(post.publishedAt)}
        </p>
      </header>
      {(post.mood || post.location) && (
        <p className="mt-1 text-sm text-burgundy/70">
          {post.mood && <span>{MOODS[post.mood].icon} {MOODS[post.mood].label}</span>}
          {post.mood && post.location && " · "}
          {post.location && <span>📍 {post.location}</span>}
        </p>
      )}
      {editing ? (
        <div className="mt-3">
          <label htmlFor={`edit-${post.id}`} className="sr-only">Edit your words</label>
          <textarea id={`edit-${post.id}`} value={draft} onChange={(e) => setDraft(e.target.value)} rows={4}
            className="w-full resize-y bg-transparent font-hand text-2xl leading-[34px] text-burgundy focus:outline-none" />
          <div className="mt-2 flex gap-3 text-sm">
            <button type="button" disabled={pending} className="rounded-full bg-burgundy px-4 py-1.5 text-cream" onClick={() => run(() => updatePost(post.id, { content: draft, mood: post.mood, location: post.location }), () => setEditing(false))}>Save</button>
            <button type="button" className="text-burgundy/70 underline" onClick={() => { setEditing(false); setDraft(post.content); }}>Cancel</button>
          </div>
        </div>
      ) : (
        post.content && <p className="mt-3 whitespace-pre-line font-hand text-2xl leading-[34px] text-burgundy">{post.content}</p>
      )}
      <MediaGallery items={post.attachments} />

      {!post.published ? (
        <div className="mt-4 flex flex-wrap items-center gap-3 text-sm">
          <span className="text-burgundy/70">Unfinished — only you can see this.</span>
          <button type="button" disabled={pending} className="rounded-full bg-burgundy px-4 py-1.5 text-cream" onClick={() => run(() => publishPost(post.id))}>Share it</button>
          <button type="button" disabled={pending} className="underline" onClick={() => confirm("Delete this unfinished moment?") && run(() => deletePost(post.id))}>Delete</button>
        </div>
      ) : (
        <>
          <div className="mt-4 flex flex-wrap items-center gap-2" role="group" aria-label="React">
            {REACTION_IDS.map((r) => (
              <button key={r} type="button" aria-pressed={mine === r} aria-label={REACTIONS[r].label} title={REACTIONS[r].label} onClick={() => react(r)}
                className={`rounded-full border px-2.5 py-1 text-lg leading-none transition ${mine === r ? "border-burgundy bg-burgundy/15" : "border-burgundy/20 hover:bg-burgundy/10"}`}>{REACTIONS[r].icon}</button>
            ))}
            {post.theirReaction && <span className="ml-1 text-sm text-burgundy/70">{otherName} reacted {REACTIONS[post.theirReaction].icon}</span>}
          </div>
          <div className="mt-3 flex flex-wrap items-center gap-4 border-t border-dashed border-burgundy/20 pt-3 text-xs text-burgundy/80">
            <button type="button" onClick={() => setReplying((o) => !o)} aria-expanded={replying} className="inline-flex items-center gap-1 underline-offset-2 hover:underline">
              <MessageCircle size={14} aria-hidden />{post.replyCount ? `${post.replyCount} ${post.replyCount === 1 ? "reply" : "replies"}` : "Reply"}
            </button>
            <button type="button" onClick={toggleFav} aria-pressed={fav} className="inline-flex items-center gap-1 hover:underline"><Heart size={14} aria-hidden fill={fav ? "currentColor" : "none"} />{fav ? "Favourite" : "Favourite"}</button>
            {post.kept ? (
              <button type="button" disabled={pending} onClick={() => run(() => unkeepMemory(post.id))} className="inline-flex items-center gap-1 hover:underline" title="Stop keeping it as a memory"><Pin size={14} aria-hidden fill="currentColor" />Kept as a memory</button>
            ) : (
              <button type="button" disabled={pending} onClick={() => run(() => keepAsMemory(post.id))} className="inline-flex items-center gap-1 hover:underline"><Pin size={14} aria-hidden />Keep as a memory</button>
            )}
            {post.mine && (
              <span className="ml-auto flex gap-3">
                <button type="button" onClick={() => setEditing(true)} className="inline-flex items-center gap-1 hover:underline"><PenLine size={14} aria-hidden />Edit</button>
                <button type="button" disabled={pending} onClick={() => confirm("Delete this moment? Its photos and voice notes will go too. This can't be undone.") && run(() => deletePost(post.id))} className="inline-flex items-center gap-1 hover:underline"><Trash2 size={14} aria-hidden />Delete</button>
              </span>
            )}
          </div>
          {replying && <ReplyBox target={{ kind: "post", postId: post.id }} heading="A little something back" />}
        </>
      )}
      <p role="status" aria-live="polite" className="mt-2 min-h-4 text-xs text-burgundy/70">{note}</p>
    </article>
  );
}
