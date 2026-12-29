"use client";

import { formatDuration } from "@/lib/media";
import type { MediaItem } from "@/lib/server/media";

/** Shows already-uploaded media through its short-lived signed URL. */
export default function MediaGallery({ items, tone = "paper" }: { items: MediaItem[]; tone?: "paper" | "night" }) {
  if (items.length === 0) return null;
  const caption = tone === "paper" ? "text-burgundy/70" : "text-mauve";
  return (
    <ul className="mt-4 flex flex-wrap items-start gap-4">
      {items.map((m) => (
        <li key={m.id} className="max-w-full">
          {!m.url ? (
            <p className={`text-xs ${caption}`}>This attachment can&apos;t be shown right now.</p>
          ) : m.type === "image" ? (
            <a href={m.url} target="_blank" rel="noreferrer" className="block -rotate-1 rounded-sm bg-white p-2 pb-6 shadow-md transition hover:rotate-0">
              {/* eslint-disable-next-line @next/next/no-img-element */}
              <img src={m.url} alt="A photo attached to this note" loading="lazy" className="max-h-64 max-w-[16rem] object-cover" />
            </a>
          ) : m.type === "video" ? (
            <video src={m.url} controls playsInline preload="metadata" className="max-h-72 max-w-full rounded-lg" aria-label="A short video" />
          ) : (
            <div>
              <audio src={m.url} controls preload="none" className="max-w-full" aria-label="A voice note" />
              {m.durationSeconds ? <p className={`mt-1 text-xs ${caption}`}>{formatDuration(m.durationSeconds)}</p> : null}
            </div>
          )}
        </li>
      ))}
    </ul>
  );
}
