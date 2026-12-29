"use client";

/* Blob previews of not-yet-uploaded files can't go through next/image. */
/* eslint-disable @next/next/no-img-element */

import { useRef, useState } from "react";
import { ImagePlus, Mic, Video, X } from "lucide-react";
import { compressImage } from "@/lib/client/image";
import type { PendingMedia } from "@/lib/client/upload";
import { checkUpload, formatDuration, type MediaKind } from "@/lib/media";
import VoiceRecorder from "./VoiceRecorder";

interface Props {
  items: PendingMedia[];
  onChange: (next: PendingMedia[]) => void;
  allow: MediaKind[];
  disabled?: boolean;
  /** "paper" for light stationery surfaces, "night" for dark ones. */
  tone?: "paper" | "night";
}

/** Choose photos / videos or record a voice note; previews before anything is uploaded. */
export default function MediaPicker({ items, onChange, allow, disabled, tone = "paper" }: Props) {
  const [recording, setRecording] = useState(false);
  const [problem, setProblem] = useState<string | null>(null);
  const photoInput = useRef<HTMLInputElement>(null);
  const videoInput = useRef<HTMLInputElement>(null);

  const text = tone === "paper" ? "text-burgundy border-burgundy/30 hover:bg-burgundy/10" : "text-cream border-cream/25 hover:bg-cream/10";
  const chip = `inline-flex items-center gap-2 rounded-full border px-4 py-2 text-sm transition disabled:opacity-50 ${text}`;

  async function addFiles(files: FileList | null, kind: MediaKind) {
    if (!files) return;
    setProblem(null);
    const next: PendingMedia[] = [];
    for (const file of Array.from(files)) {
      const blob = kind === "image" ? await compressImage(file) : file;
      const mime = blob.type || file.type;
      const check = checkUpload(mime, blob.size);
      if (!check.ok || check.kind !== kind) { setProblem(check.ok ? "That isn't the right kind of file." : check.error); continue; }
      next.push({ id: crypto.randomUUID(), blob, name: file.name, mime: check.mime, kind, previewUrl: URL.createObjectURL(blob), status: "ready" });
    }
    onChange([...items, ...next]);
  }

  function remove(id: string) {
    const gone = items.find((i) => i.id === id);
    if (gone) URL.revokeObjectURL(gone.previewUrl);
    onChange(items.filter((i) => i.id !== id));
  }

  return (
    <div className="space-y-3">
      <div className="flex flex-wrap gap-2">
        {allow.includes("image") && (
          <button type="button" className={chip} disabled={disabled} onClick={() => photoInput.current?.click()}>
            <ImagePlus className="h-4 w-4" aria-hidden /> Add a photo
          </button>
        )}
        {allow.includes("audio") && (
          <button type="button" className={chip} disabled={disabled || recording} onClick={() => setRecording(true)}>
            <Mic className="h-4 w-4" aria-hidden /> Voice note
          </button>
        )}
        {allow.includes("video") && (
          <button type="button" className={chip} disabled={disabled} onClick={() => videoInput.current?.click()}>
            <Video className="h-4 w-4" aria-hidden /> Add a video
          </button>
        )}
        <input ref={photoInput} type="file" accept="image/*" multiple className="sr-only" aria-label="Choose photos" onChange={(e) => { void addFiles(e.target.files, "image"); e.target.value = ""; }} />
        <input ref={videoInput} type="file" accept="video/*" className="sr-only" aria-label="Choose a video" onChange={(e) => { void addFiles(e.target.files, "video"); e.target.value = ""; }} />
      </div>

      {recording && (
        <VoiceRecorder
          onCancel={() => setRecording(false)}
          onDone={({ blob, mime, seconds }) => {
            const check = checkUpload(mime, blob.size);
            if (!check.ok) { setProblem(check.error); setRecording(false); return; }
            onChange([...items, { id: crypto.randomUUID(), blob, name: "voice note", mime: check.mime, kind: "audio", previewUrl: URL.createObjectURL(blob), durationSeconds: seconds, status: "ready" }]);
            setRecording(false);
          }}
        />
      )}

      {problem && <p role="alert" className="text-sm text-red-700">{problem}</p>}

      {items.length > 0 && (
        <ul className="flex flex-wrap gap-3">
          {items.map((it) => (
            <li key={it.id} className="relative max-w-full rounded-xl border border-burgundy/20 bg-white/60 p-2 text-burgundy">
              {it.kind === "image" && <img src={it.previewUrl} alt={`Preview of ${it.name}`} className="h-24 w-24 rounded-lg object-cover" />}
              {it.kind === "video" && <video src={it.previewUrl} className="h-24 rounded-lg" muted playsInline aria-label={`Preview of ${it.name}`} />}
              {it.kind === "audio" && <div className="flex items-center gap-2 px-1 py-2 text-sm"><Mic className="h-4 w-4" aria-hidden />{it.durationSeconds ? formatDuration(it.durationSeconds) : "Voice note"}<audio controls src={it.previewUrl} className="h-8 w-44" /></div>}
              <p className="mt-1 text-xs" aria-live="polite">
                {it.status === "uploading" && "Uploading…"}{it.status === "done" && "Added ✓"}{it.status === "failed" && (it.error ?? "Couldn't upload — try again")}
              </p>
              {it.status !== "uploading" && it.status !== "done" && (
                <button type="button" onClick={() => remove(it.id)} aria-label={`Remove ${it.name}`} className="absolute -right-2 -top-2 rounded-full border border-burgundy/30 bg-cream p-1 text-burgundy shadow">
                  <X className="h-3 w-3" aria-hidden />
                </button>
              )}
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}
