"use client";

import { useEffect, useState } from "react";
import { BearDefs, BearGroup } from "@/components/characters/Bear";
import { dayPartFor, hourIST, sceneFor, type DayPart, type Look, type Pose, type SceneEvent } from "@/lib/characters";

export type Extra = "cake" | "balloons" | "moon" | "photo" | "hearts" | "suitcase";

interface PairProps {
  saihaj: Look; dumbo: Look; pose: Pose; extras?: Extra[]; photoUrl?: string | null; className?: string; label?: string;
}

const MIRROR: Pose[] = ["hug", "hold_hands", "stargaze", "look"];
const LAYOUT: Partial<Record<Pose, [number, number]>> = { hug: [24, 176], hold_hands: [30, 170] };

/** Both bears together, with whatever props the moment calls for. Pure: pass the pose in. */
export function CharacterPairView({ saihaj, dumbo, pose, extras = [], photoUrl, className = "", label }: PairProps) {
  const [xl, xr] = LAYOUT[pose] ?? (MIRROR.includes(pose) ? [20, 180] : [0, 200]);
  const mirror = MIRROR.includes(pose);
  return (
    <svg viewBox="0 -40 400 310" role="img" aria-label={label ?? "Two little bears, together"} className={className}>
      <BearDefs />
      {extras.includes("moon") && (
        <g aria-hidden>
          <circle cx="200" cy="2" r="40" fill="#fff6d6" opacity=".10" /><circle cx="200" cy="2" r="26" fill="#fff6d6" opacity=".16" />
          <path d="M210 -16 a20 20 0 1 0 0 36 a16 16 0 1 1 0 -36 z" fill="#fff3c4" />
        </g>
      )}
      <g transform={`translate(${xl} 10)`}><BearGroup look={saihaj} pose={pose} /></g>
      <g transform={mirror ? `translate(${xr + 200} 10) scale(-1 1)` : `translate(${xr} 10)`}><BearGroup look={dumbo} pose={pose} /></g>
      {extras.includes("balloons") && (
        <g aria-hidden className="bear-float">
          <path d="M172 96 Q176 50 184 14 M228 96 Q224 50 216 10" stroke="#c9a4ad" strokeWidth="1.6" fill="none" />
          <ellipse cx="185" cy="-6" rx="14" ry="18" fill="#f08fa8" /><ellipse cx="215" cy="-10" rx="14" ry="18" fill="#cdb8ee" />
        </g>
      )}
      {extras.includes("cake") && (
        <g aria-hidden>
          <ellipse cx="200" cy="252" rx="34" ry="7" fill="#fff" opacity=".85" />
          <rect x="178" y="222" width="44" height="28" rx="6" fill="#f7c6d4" /><path d="M178 232 q6 8 11 0 q6 8 11 0 q6 8 11 0 q6 8 11 0 v-4 h-44 z" fill="#fff6f0" />
          <rect x="198" y="208" width="4" height="14" fill="#8fb5c9" /><path className="bear-twinkle" d="M200 196 q5 7 0 12 q-5 -5 0 -12 z" fill="#f2b441" />
        </g>
      )}
      {extras.includes("photo") && (
        <g aria-hidden transform="rotate(-5 200 180)">
          <rect x="174" y="146" width="52" height="64" rx="3" fill="#fff" stroke="#e8dccd" />
          {photoUrl ? <image href={photoUrl} x="178" y="150" width="44" height="44" preserveAspectRatio="xMidYMid slice" /> : <rect x="178" y="150" width="44" height="44" fill="#f3d7de" />}
          <path d="M186 202 h28" stroke="#c9a4ad" strokeWidth="2.4" strokeLinecap="round" />
        </g>
      )}
      {extras.includes("hearts") && (
        <g aria-hidden className="bear-float" fill="#f08fa8">
          {[[200, 14, 1.4], [176, 36, 0.9], [226, 40, 1]].map(([x, y, s], i) => <path key={i} transform={`translate(${x} ${y}) scale(${s})`} d="M0 6 C-18 -10 -8 -22 0 -12 C8 -22 18 -10 0 6 Z" />)}
        </g>
      )}
      {extras.includes("suitcase") && (
        <g aria-hidden><path d="M188 226 v-8 h24 v8" fill="none" stroke="#8a5a3a" strokeWidth="3" /><rect x="176" y="226" width="48" height="32" rx="6" fill="#c98b5f" /><path d="M176 240 H224 M188 226 V258 M212 226 V258" stroke="#a86f45" strokeWidth="2.4" /></g>
      )}
    </svg>
  );
}

interface SceneProps {
  saihaj: Look; dumbo: Look; event?: SceneEvent; photoUrl?: string | null; caption?: boolean; className?: string;
}

/** The contextual pair: reacts to the time of day in India and to real events, never to how long anyone has been away. */
export function CharacterScene({ saihaj, dumbo, event = null, photoUrl, caption = true, className = "" }: SceneProps) {
  const [part, setPart] = useState<DayPart>("day");
  useEffect(() => {
    const tick = () => setPart(dayPartFor(hourIST(new Date())));
    tick();
    const t = setInterval(tick, 5 * 60_000);
    return () => clearInterval(t);
  }, []);
  const s = sceneFor(part, event);
  const a = { ...saihaj, ...(s.override ?? {}) };
  const b = { ...dumbo, ...(s.override ?? {}) };
  return (
    <figure className={className}>
      <CharacterPairView saihaj={a} dumbo={b} pose={s.pose} extras={s.extras} photoUrl={photoUrl} label={s.caption} className="mx-auto w-full max-w-md" />
      {caption && <figcaption className="mt-1 text-center font-serif text-sm italic text-blush">{s.caption}</figcaption>}
    </figure>
  );
}
