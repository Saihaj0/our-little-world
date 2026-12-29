"use client";

import { useId, useMemo } from "react";
import { useReducedMotion } from "framer-motion";
import { localTime, skyColors, starPosition, starVisibility, sunProgress } from "@/lib/sky";

export interface SceneWish { id: string; label: string; fulfilled: boolean }
interface Side { timezone: string; label: string }

const STAR_COUNT = 64;
// Deterministic background stars (so server and client render the same sky).
const BG_STARS = Array.from({ length: STAR_COUNT }, (_, i) => {
  const p = starPosition(`bg-${i}`);
  return { x: p.x * 12, y: p.y * 6.2, r: 0.8 + ((i * 37) % 10) / 9, delay: (i * 0.37) % 5, dur: 2.5 + ((i * 13) % 30) / 10 };
});

/**
 * The cinematic sky: two places under one moon. An artistic reading of each
 * person's local time (not an astronomical simulation). SVG + CSS only.
 */
export default function SkyScene({
  saihaj, dumbo, now, wishes, onWish, shared, burstKey,
}: {
  saihaj: Side; dumbo: Side; now: number; wishes: SceneWish[]; onWish: (id: string) => void; shared: boolean; burstKey: number;
}) {
  const reduce = useReducedMotion();
  const uid = useId().replace(/:/g, "");
  const date = useMemo(() => new Date(now), [now]);
  const L = localTime(saihaj.timezone, date);
  const R = localTime(dumbo.timezone, date);
  const cl = skyColors(L.hourFraction), cr = skyColors(R.hourFraction);
  const vl = starVisibility(L.hourFraction), vr = starVisibility(R.hourFraction);
  const sl = sunProgress(L.hourFraction), sr = sunProgress(R.hourFraction);
  const night = Math.max(vl, vr);
  const dayness = (v: number) => 1 - v;

  const sunPos = (p: number, side: "l" | "r") => {
    const x0 = side === "l" ? 90 : 690, w = 420;
    return { x: x0 + p * w, y: 330 - Math.sin(p * Math.PI) * 230 };
  };

  return (
    <div className="relative mx-auto aspect-[4/3] w-full overflow-hidden rounded-2xl border border-cream/10 shadow-2xl sm:aspect-[16/9]">
      <style>{`
        @keyframes ${uid}-tw { 0%,100% { opacity: .25 } 50% { opacity: 1 } }
        @keyframes ${uid}-drift { from { transform: translateX(-60px) } to { transform: translateX(60px) } }
        @keyframes ${uid}-shoot { 0% { transform: translate(0,0); opacity: 0 } 4% { opacity: 1 } 14% { transform: translate(-300px,170px); opacity: 0 } 100% { opacity: 0 } }
        @keyframes ${uid}-dash { to { stroke-dashoffset: -60 } }
        @keyframes ${uid}-glow { 0%,100% { filter: drop-shadow(0 0 3px #ffd36a) } 50% { filter: drop-shadow(0 0 9px #ffd36a) } }
        .${uid}-reduce * { animation: none !important; }
      `}</style>
      <svg viewBox="0 0 1200 675" preserveAspectRatio="xMidYMid slice" className={`absolute inset-0 h-full w-full ${reduce ? `${uid}-reduce` : ""}`} role="img"
        aria-label={`Two places under one sky: ${saihaj.label} on the left, ${dumbo.label} on the right, with one shared moon between them.`}>
        <defs>
          <linearGradient id={`${uid}-l`} x1="0" y1="0" x2="0" y2="1"><stop offset="0" stopColor={cl.top} /><stop offset="1" stopColor={cl.bottom} /></linearGradient>
          <linearGradient id={`${uid}-r`} x1="0" y1="0" x2="0" y2="1"><stop offset="0" stopColor={cr.top} /><stop offset="1" stopColor={cr.bottom} /></linearGradient>
          <linearGradient id={`${uid}-fade`} x1="0" y1="0" x2="1" y2="0"><stop offset="0.36" stopColor="#000" /><stop offset="0.64" stopColor="#fff" /></linearGradient>
          <mask id={`${uid}-mr`}><rect width="1200" height="675" fill={`url(#${uid}-fade)`} /></mask>
          <linearGradient id={`${uid}-fadeL`} x1="0" y1="0" x2="1" y2="0"><stop offset="0.36" stopColor="#fff" /><stop offset="0.64" stopColor="#000" /></linearGradient>
          <mask id={`${uid}-ml`}><rect width="1200" height="675" fill={`url(#${uid}-fadeL)`} /></mask>
          <radialGradient id={`${uid}-moon`}><stop offset="0" stopColor="#fffbe8" stopOpacity=".9" /><stop offset="1" stopColor="#fffbe8" stopOpacity="0" /></radialGradient>
          <radialGradient id={`${uid}-sun`}><stop offset="0" stopColor="#fff3b0" /><stop offset="1" stopColor="#ffb95e" stopOpacity="0" /></radialGradient>
          <filter id={`${uid}-soft`}><feGaussianBlur stdDeviation="6" /></filter>
        </defs>

        {/* two skies, blended across the middle */}
        <rect width="1200" height="675" fill={`url(#${uid}-l)`} />
        <rect width="1200" height="675" fill={`url(#${uid}-r)`} mask={`url(#${uid}-mr)`} />

        {/* stars (each side fades with its own local night) */}
        <g mask={`url(#${uid}-ml)`} opacity={vl}>{BG_STARS.map((s, i) => <circle key={i} cx={s.x} cy={s.y} r={s.r} fill="#fff" style={{ animation: `${uid}-tw ${s.dur}s ${s.delay}s infinite ease-in-out` }} />)}</g>
        <g mask={`url(#${uid}-mr)`} opacity={vr}>{BG_STARS.map((s, i) => <circle key={i} cx={s.x} cy={s.y} r={s.r} fill="#fff" style={{ animation: `${uid}-tw ${s.dur}s ${s.delay}s infinite ease-in-out` }} />)}</g>

        {/* suns, only while up */}
        {sl !== null && (() => { const p = sunPos(sl, "l"); return <g opacity={dayness(vl)}><circle cx={p.x} cy={p.y} r="70" fill={`url(#${uid}-sun)`} /><circle cx={p.x} cy={p.y} r="22" fill="#fff6c8" /></g>; })()}
        {sr !== null && (() => { const p = sunPos(sr, "r"); return <g opacity={dayness(vr)}><circle cx={p.x} cy={p.y} r="70" fill={`url(#${uid}-sun)`} /><circle cx={p.x} cy={p.y} r="22" fill="#fff6c8" /></g>; })()}

        {/* the shared moon */}
        <g opacity={0.35 + 0.65 * night}>
          <circle cx="600" cy="120" r="110" fill={`url(#${uid}-moon)`} />
          <circle cx="600" cy="120" r="38" fill="#fdf6dc" />
          <circle cx="588" cy="112" r="7" fill="#e9dfbd" opacity=".7" /><circle cx="612" cy="130" r="5" fill="#e9dfbd" opacity=".6" /><circle cx="606" cy="104" r="3.5" fill="#e9dfbd" opacity=".5" />
        </g>

        {/* soft clouds */}
        {[{ x: 180, y: 170, s: 1, d: 38 }, { x: 420, y: 110, s: 0.7, d: 52 }, { x: 800, y: 190, s: 0.9, d: 44 }, { x: 1010, y: 120, s: 0.65, d: 60 }].map((c, i) => {
          const v = c.x < 600 ? vl : vr;
          return (
            <g key={i} transform={`translate(${c.x} ${c.y}) scale(${c.s})`} opacity={0.18 + 0.62 * dayness(v)} style={{ animation: `${uid}-drift ${c.d}s ease-in-out ${i}s infinite alternate` }}>
              <ellipse cx="0" cy="0" rx="70" ry="20" fill="#fff" filter={`url(#${uid}-soft)`} /><ellipse cx="-30" cy="-12" rx="38" ry="18" fill="#fff" filter={`url(#${uid}-soft)`} /><ellipse cx="25" cy="-14" rx="44" ry="20" fill="#fff" filter={`url(#${uid}-soft)`} />
            </g>
          );
        })}

        {/* gentle shooting stars */}
        {[{ x: 980, y: 40, d: 17, delay: 4 }, { x: 760, y: 70, d: 23, delay: 11 }].map((s, i) => (
          <g key={i} opacity={night}><g style={{ animation: `${uid}-shoot ${s.d}s ${s.delay}s infinite linear` }}>
            <path d={`M${s.x} ${s.y} l60 -34`} stroke="#fff" strokeWidth="2" strokeLinecap="round" opacity=".9" />
            <circle cx={s.x} cy={s.y} r="2.6" fill="#fff" />
          </g></g>
        ))}
        {shared && (
          <g key={burstKey} opacity="1">
            {[{ x: 1050, y: 30, delay: 0 }, { x: 900, y: 60, delay: 0.6 }, { x: 1120, y: 120, delay: 1.1 }].map((s, i) => (
              <g key={i} style={{ animation: `${uid}-shoot 3.2s ${s.delay}s 1 linear both` }}>
                <path d={`M${s.x} ${s.y} l70 -40`} stroke="#fff6c8" strokeWidth="3" strokeLinecap="round" /><circle cx={s.x} cy={s.y} r="3.5" fill="#fff" />
              </g>
            ))}
          </g>
        )}

        {/* horizon + the two places */}
        <path d="M0 520 Q150 490 300 515 T600 520 T900 510 T1200 520 V675 H0 Z" fill="#1a0f26" opacity=".92" />
        <path d="M0 560 Q200 535 420 560 T800 555 T1200 565 V675 H0 Z" fill="#120a1c" />
        {/* Saihaj's side: a little skyline */}
        <g fill="#0e0816">
          <rect x="120" y="455" width="38" height="75" /><rect x="164" y="430" width="30" height="100" /><rect x="200" y="465" width="44" height="65" /><rect x="250" y="440" width="26" height="90" />
          <rect x="300" y="480" width="60" height="50" /><polygon points="300,480 330,455 360,480" />
        </g>
        {/* Dumbo's side: a cosy house and trees */}
        <g fill="#0e0816">
          <rect x="820" y="470" width="90" height="60" /><polygon points="810,470 865,425 920,470" />
          <circle cx="960" cy="490" r="26" /><rect x="956" y="505" width="8" height="30" /><circle cx="770" cy="498" r="20" /><rect x="767" y="510" width="6" height="26" />
        </g>
        {/* glowing windows after dark */}
        <g fill="#ffd98a">
          {[[128, 468], [128, 490], [172, 445], [172, 470], [208, 480], [258, 455], [258, 480], [315, 495], [338, 495]].map(([x, y], i) => <rect key={i} x={x} y={y} width="9" height="11" opacity={0.15 + 0.85 * vl * (i % 3 === 2 ? 0.7 : 1)} />)}
          <rect x="835" y="485" width="16" height="18" opacity={0.15 + 0.85 * vr} /><rect x="872" y="485" width="16" height="18" opacity={0.15 + 0.85 * vr} /><rect x="854" y="440" width="12" height="12" opacity={0.15 + 0.85 * vr} />
        </g>

        {/* a visual connection: a soft thread of light between the two places, passing under the moon */}
        <path d="M340 495 C 480 250, 720 250, 835 490" fill="none" stroke="#ffd7e6" strokeOpacity=".35" strokeWidth="6" filter={`url(#${uid}-soft)`} />
        <path d="M340 495 C 480 250, 720 250, 835 490" fill="none" stroke="#ffd7e6" strokeOpacity=".85" strokeWidth="1.8" strokeDasharray="4 10" strokeLinecap="round" style={{ animation: `${uid}-dash 6s linear infinite` }} />
      </svg>

      {/* Wishes are real buttons, so they can be focused, announced and clicked */}
      {wishes.map((w) => {
        const p = starPosition(w.id);
        return (
          <button key={w.id} type="button" onClick={() => onWish(w.id)} aria-label={`${w.fulfilled ? "A wish that came true" : "A wish"}: ${w.label}`}
            className="absolute grid h-9 w-9 -translate-x-1/2 -translate-y-1/2 place-items-center rounded-full focus-visible:outline focus-visible:outline-2 focus-visible:outline-rose"
            style={{ left: `${p.x}%`, top: `${p.y}%` }}>
            <span aria-hidden className={`text-xl leading-none ${w.fulfilled ? "text-[#ffd36a]" : "text-white/90"}`}
              style={w.fulfilled && !reduce ? { animation: `${uid}-glow 2.6s ease-in-out infinite` } : { filter: w.fulfilled ? "drop-shadow(0 0 6px #ffd36a)" : "drop-shadow(0 0 3px #fff)" }}>
              {w.fulfilled ? "★" : "✦"}
            </span>
          </button>
        );
      })}

      <div className="pointer-events-none absolute inset-x-0 bottom-0 grid grid-cols-2 gap-2 bg-gradient-to-t from-black/60 to-transparent px-4 pb-3 pt-10 text-cream sm:px-8">
        <div><p className="font-hand text-2xl leading-none">{saihaj.label}</p><p className="text-xs opacity-80">{L.weekday} · {L.time}</p></div>
        <div className="text-right"><p className="font-hand text-2xl leading-none">{dumbo.label}</p><p className="text-xs opacity-80">{R.weekday} · {R.time}</p></div>
      </div>
    </div>
  );
}
