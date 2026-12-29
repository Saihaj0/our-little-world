"use client";

/**
 * Records a voice note with the browser's MediaRecorder — only after the person
 * presses "Record" (the browser then asks for microphone permission itself).
 * Pause/resume where supported, a live level meter, preview, and re-record.
 * Browsers without recording support get an audio-file upload instead.
 */

import { useCallback, useEffect, useRef, useState } from "react";
import { Mic, Pause, Play, Square, Trash2, Upload } from "lucide-react";
import { formatDuration } from "@/lib/media";

interface Props {
  onDone: (result: { blob: Blob; mime: string; seconds: number }) => void;
  onCancel: () => void;
}

type Phase = "idle" | "asking" | "recording" | "paused" | "recorded" | "denied" | "error";

function pickMime(): string | undefined {
  if (typeof MediaRecorder === "undefined") return undefined;
  return ["audio/webm;codecs=opus", "audio/webm", "audio/mp4", "audio/ogg;codecs=opus"].find((m) => MediaRecorder.isTypeSupported(m));
}

export default function VoiceRecorder({ onDone, onCancel }: Props) {
  const supported = typeof window !== "undefined" && !!navigator.mediaDevices?.getUserMedia && typeof MediaRecorder !== "undefined";
  const [phase, setPhase] = useState<Phase>("idle");
  const [seconds, setSeconds] = useState(0);
  const [level, setLevel] = useState<number[]>(() => Array(18).fill(0.08));
  const [preview, setPreview] = useState<{ url: string; blob: Blob; mime: string } | null>(null);
  const recorder = useRef<MediaRecorder | null>(null);
  const chunks = useRef<Blob[]>([]);
  const stream = useRef<MediaStream | null>(null);
  const tick = useRef<ReturnType<typeof setInterval> | null>(null);
  const raf = useRef<number | null>(null);
  const audioCtx = useRef<AudioContext | null>(null);
  const secondsRef = useRef(0);

  const releaseMic = useCallback(() => {
    if (tick.current) clearInterval(tick.current);
    if (raf.current) cancelAnimationFrame(raf.current);
    stream.current?.getTracks().forEach((t) => t.stop());
    void audioCtx.current?.close().catch(() => undefined);
    stream.current = null;
    audioCtx.current = null;
  }, []);

  useEffect(() => releaseMic, [releaseMic]);
  useEffect(() => () => { if (preview) URL.revokeObjectURL(preview.url); }, [preview]);

  async function start() {
    setPhase("asking");
    try {
      const s = await navigator.mediaDevices.getUserMedia({ audio: true });
      stream.current = s;
      const mime = pickMime();
      const rec = new MediaRecorder(s, mime ? { mimeType: mime } : undefined);
      recorder.current = rec;
      chunks.current = [];
      rec.ondataavailable = (e) => { if (e.data.size) chunks.current.push(e.data); };
      rec.onstop = () => {
        const type = (rec.mimeType || mime || "audio/webm");
        const blob = new Blob(chunks.current, { type });
        releaseMic();
        setPreview({ url: URL.createObjectURL(blob), blob, mime: type });
        setPhase("recorded");
      };
      // level meter
      const ctx = new AudioContext();
      audioCtx.current = ctx;
      const analyser = ctx.createAnalyser();
      analyser.fftSize = 64;
      ctx.createMediaStreamSource(s).connect(analyser);
      const data = new Uint8Array(analyser.frequencyBinCount);
      const draw = () => {
        analyser.getByteFrequencyData(data);
        setLevel(Array.from({ length: 18 }, (_, i) => Math.max(0.08, (data[i] ?? 0) / 255)));
        raf.current = requestAnimationFrame(draw);
      };
      draw();
      secondsRef.current = 0;
      setSeconds(0);
      tick.current = setInterval(() => {
        if (recorder.current?.state === "recording") { secondsRef.current += 1; setSeconds(secondsRef.current); }
        if (secondsRef.current >= 600) stop(); // 10-minute ceiling keeps files small
      }, 1000);
      rec.start(1000);
      setPhase("recording");
    } catch (err) {
      releaseMic();
      setPhase((err as DOMException)?.name === "NotAllowedError" ? "denied" : "error");
    }
  }

  function stop() { if (recorder.current && recorder.current.state !== "inactive") recorder.current.stop(); }
  function togglePause() {
    const rec = recorder.current;
    if (!rec) return;
    if (rec.state === "recording") { rec.pause(); setPhase("paused"); }
    else if (rec.state === "paused") { rec.resume(); setPhase("recording"); }
  }
  function discard() { if (preview) URL.revokeObjectURL(preview.url); setPreview(null); setSeconds(0); setPhase("idle"); }

  function onFile(file: File | undefined) {
    if (!file) return;
    const probe = document.createElement("audio");
    const url = URL.createObjectURL(file);
    probe.src = url;
    probe.onloadedmetadata = () => { onDone({ blob: file, mime: file.type, seconds: Number.isFinite(probe.duration) ? probe.duration : 0 }); URL.revokeObjectURL(url); };
    probe.onerror = () => { onDone({ blob: file, mime: file.type, seconds: 0 }); URL.revokeObjectURL(url); };
  }

  const btn = "inline-flex items-center gap-2 rounded-full border border-burgundy/30 px-4 py-2 text-sm text-burgundy transition hover:bg-burgundy/10 focus-visible:outline-burgundy";

  return (
    <div className="rounded-2xl border border-burgundy/20 bg-white/40 p-4 text-burgundy" role="group" aria-label="Voice note">
      {!supported && (
        <div className="space-y-3">
          <p className="text-sm">Recording isn&apos;t available in this browser, but you can add an audio file instead.</p>
          <label className={`${btn} cursor-pointer`}>
            <Upload className="h-4 w-4" aria-hidden /> Choose an audio file
            <input type="file" accept="audio/*" className="sr-only" onChange={(e) => onFile(e.target.files?.[0])} />
          </label>
        </div>
      )}

      {supported && (phase === "idle" || phase === "asking") && (
        <button type="button" className={btn} onClick={start} disabled={phase === "asking"}>
          <Mic className="h-4 w-4" aria-hidden /> {phase === "asking" ? "Waiting for the microphone…" : "Record"}
        </button>
      )}

      {phase === "denied" && (
        <p role="alert" className="text-sm">The microphone is switched off for this site. Allow it in your browser settings and try again — or add an audio file below.
          <label className={`${btn} ml-2 cursor-pointer`}><Upload className="h-4 w-4" aria-hidden /> Audio file
            <input type="file" accept="audio/*" className="sr-only" onChange={(e) => onFile(e.target.files?.[0])} /></label></p>
      )}
      {phase === "error" && <p role="alert" className="text-sm">The recorder couldn&apos;t start. Please try again.</p>}

      {(phase === "recording" || phase === "paused") && (
        <div className="space-y-3">
          <div className="flex h-10 items-end gap-[3px]" aria-hidden>
            {level.map((v, i) => <span key={i} className="w-1.5 rounded-full bg-burgundy/60" style={{ height: `${Math.round((phase === "paused" ? 0.08 : v) * 100)}%` }} />)}
          </div>
          <p className="font-mono text-sm" role="timer" aria-live="off">{phase === "paused" ? "Paused · " : "Recording · "}{formatDuration(seconds)}</p>
          <div className="flex flex-wrap gap-2">
            {typeof MediaRecorder !== "undefined" && "pause" in MediaRecorder.prototype && (
              <button type="button" className={btn} onClick={togglePause}>
                {phase === "paused" ? <Play className="h-4 w-4" aria-hidden /> : <Pause className="h-4 w-4" aria-hidden />}
                {phase === "paused" ? "Resume" : "Pause"}
              </button>
            )}
            <button type="button" className={btn} onClick={stop}><Square className="h-4 w-4" aria-hidden /> Stop</button>
          </div>
        </div>
      )}

      {phase === "recorded" && preview && (
        <div className="space-y-3">
          <audio controls src={preview.url} className="w-full" aria-label="Preview of your voice note" />
          <p className="text-sm">{formatDuration(seconds)} · listen first, then add it.</p>
          <div className="flex flex-wrap gap-2">
            <button type="button" className={btn} onClick={() => onDone({ blob: preview.blob, mime: preview.mime, seconds })}>Add this voice note</button>
            <button type="button" className={btn} onClick={discard}><Trash2 className="h-4 w-4" aria-hidden /> Re-record</button>
          </div>
        </div>
      )}

      <button type="button" onClick={() => { releaseMic(); onCancel(); }} className="mt-3 text-xs underline underline-offset-2 opacity-70 hover:opacity-100">Never mind</button>
    </div>
  );
}
