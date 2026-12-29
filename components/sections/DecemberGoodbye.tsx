"use client";

/**
 * 8 December 2026 — the goodbye. The diary page that comes right before the
 * long-distance chapter.
 *
 * A muted, warm, cinematic airport-farewell cover (inline SVG — no new
 * dependencies or image files), the story as a diary page, one specially
 * emphasised line, and a boarding-pass style closing quote. Motion is slow
 * and subtle, and is switched off under prefers-reduced-motion.
 */

import { motion, useReducedMotion } from "framer-motion";
import { Fragment } from "react";
import Reveal from "@/components/ui/Reveal";
import ReplyToggle from "@/components/replies/ReplyToggle";
import type { DecemberGoodbye as DecemberGoodbyeType } from "@/lib/content";

/** Runway edge lights, in perspective (fixed positions → no hydration mismatch). */
const RUNWAY_LIGHTS: Array<[number, number, number]> = [
  [40, 262, 1.6], [92, 262, 1.6], [146, 262, 1.6], [202, 262, 1.6], [262, 262, 1.6],
  [338, 262, 1.6], [398, 262, 1.6], [454, 262, 1.6], [508, 262, 1.6], [560, 262, 1.6],
  [118, 252, 1.1], [182, 252, 1.1], [246, 252, 1.1], [354, 252, 1.1], [418, 252, 1.1], [482, 252, 1.1],
];

/** Airport farewell: a terminal window at dusk, a plane leaving, two people holding on. */
function AirportFarewell({ reduced }: { reduced: boolean }) {
  return (
    <svg
      viewBox="0 0 600 340"
      role="img"
      aria-label="Inside an airport terminal at dusk: two people holding each other close in front of a tall window, while a plane climbs away into a warm, fading sky."
      className="h-auto w-full"
    >
      <defs>
        <linearGradient id="gb-sky" x1="0" y1="0" x2="0" y2="1">
          <stop offset="0%" stopColor="#10080d" />
          <stop offset="45%" stopColor="#2b0b18" />
          <stop offset="78%" stopColor="#6a3f3b" />
          <stop offset="100%" stopColor="#8a5a47" />
        </linearGradient>
        <radialGradient id="gb-glow" cx="0.5" cy="0.5" r="0.5">
          <stop offset="0%" stopColor="#e0b07a" stopOpacity="0.55" />
          <stop offset="55%" stopColor="#d9a1b2" stopOpacity="0.18" />
          <stop offset="100%" stopColor="#d9a1b2" stopOpacity="0" />
        </radialGradient>
        <linearGradient id="gb-floor" x1="0" y1="0" x2="0" y2="1">
          <stop offset="0%" stopColor="#3a1c22" />
          <stop offset="100%" stopColor="#10080d" />
        </linearGradient>
        <radialGradient id="gb-pool" cx="0.5" cy="0.5" r="0.5">
          <stop offset="0%" stopColor="#e0b07a" stopOpacity="0.3" />
          <stop offset="100%" stopColor="#e0b07a" stopOpacity="0" />
        </radialGradient>
      </defs>

      {/* dusk sky seen through the terminal glass */}
      <rect width="600" height="340" fill="url(#gb-sky)" />
      <ellipse cx="300" cy="238" rx="260" ry="70" fill="url(#gb-glow)" />

      {/* a few early stars */}
      {[[60, 40], [140, 70], [232, 28], [388, 52], [470, 30], [545, 78]].map(([x, y], i) => (
        <motion.circle
          key={i}
          cx={x}
          cy={y}
          r="1.1"
          fill="#f8eaf0"
          initial={{ opacity: 0.35 }}
          animate={reduced ? { opacity: 0.5 } : { opacity: [0.15, 0.7, 0.15] }}
          transition={{ duration: 5 + (i % 3), repeat: Infinity, delay: i * 0.7, ease: "easeInOut" }}
        />
      ))}

      {/* the plane, climbing slowly away */}
      <motion.g
        initial={{ x: reduced ? 380 : 120, y: reduced ? 150 : 205 }}
        animate={reduced ? undefined : { x: [120, 480], y: [205, 118], opacity: [0, 1, 1, 0] }}
        transition={{ duration: 22, repeat: Infinity, ease: "linear", times: [0, 0.1, 0.85, 1] }}
      >
        <path d="M0 0 L26 -3 L22 0 L26 3 Z" fill="#f8eaf0" opacity="0.85" />
        <path d="M10 0 L3 -10 L7 -10 L17 -1 Z" fill="#f8eaf0" opacity="0.7" />
        <path d="M10 0 L3 10 L7 10 L17 1 Z" fill="#f8eaf0" opacity="0.7" />
        <circle cx="-2" cy="0" r="1.6" fill="#f0a9c0" />
      </motion.g>

      {/* runway edge lights */}
      <path d="M0 262H600" stroke="#f8eaf0" strokeOpacity="0.08" />
      {RUNWAY_LIGHTS.map(([x, y, r], i) => (
        <motion.circle
          key={i}
          cx={x}
          cy={y}
          r={r}
          fill="#e0b07a"
          initial={{ opacity: 0.6 }}
          animate={reduced ? { opacity: 0.7 } : { opacity: [0.35, 1, 0.35] }}
          transition={{ duration: 3.2, repeat: Infinity, delay: (i % 8) * 0.25, ease: "easeInOut" }}
        />
      ))}

      {/* terminal window frame */}
      <g stroke="#f8eaf0" strokeOpacity="0.14" strokeWidth="2" fill="none">
        <path d="M0 0V270M150 0V270M300 0V270M450 0V270M600 0V270" />
        <path d="M0 96H600" />
        <path d="M0 270H600" strokeOpacity="0.22" />
      </g>

      {/* departures board */}
      <g>
        <rect x="22" y="18" width="116" height="40" rx="4" fill="#10080d" opacity="0.8" stroke="#e0b07a" strokeOpacity="0.4" />
        <text x="32" y="34" fontFamily="Georgia, serif" fontSize="9" letterSpacing="2.4" fill="#e0b07a" opacity="0.9">
          DEPARTURES
        </text>
        <text x="32" y="50" fontFamily="Georgia, serif" fontSize="9" letterSpacing="1.6" fill="#f8eaf0" opacity="0.7">
          08 · 12 · 2026
        </text>
      </g>

      {/* terminal floor, with a warm pool of light */}
      <rect y="270" width="600" height="70" fill="url(#gb-floor)" />
      <ellipse cx="300" cy="312" rx="150" ry="14" fill="url(#gb-pool)" />

      {/* suitcase, waiting beside them */}
      <g fill="#1a0a12" stroke="#e0b07a" strokeOpacity="0.25">
        <rect x="352" y="282" width="30" height="34" rx="4" />
        <path d="M361 282v-7h12v7" fill="none" />
      </g>

      {/* the two of them, holding on a little longer */}
      <motion.g
        animate={reduced ? undefined : { y: [0, -1.2, 0] }}
        transition={{ duration: 5, repeat: Infinity, ease: "easeInOut" }}
      >
        {/* heads */}
        <circle cx="288" cy="222" r="10" fill="#0d0609" />
        <circle cx="309" cy="224" r="10" fill="#0d0609" />
        {/* bodies leaning into one another */}
        <path d="M268 322c-1-30 6-60 20-66 8 0 12 3 16 8 4-5 9-8 17-7 13 6 19 36 17 65z" fill="#0d0609" />
        {/* her hand on his back, his arms around her */}
        <path d="M278 276c8 6 18 8 28 6" stroke="#e0b07a" strokeOpacity="0.22" strokeWidth="1.2" fill="none" strokeLinecap="round" />
        {/* soft rim light along their shoulders */}
        <path d="M270 300c0-20 5-36 18-42" stroke="#f0a9c0" strokeOpacity="0.28" strokeWidth="1.2" fill="none" strokeLinecap="round" />
      </motion.g>

      {/* a single warm heart drifting up from them */}
      <motion.path
        d="M299 196c-5-4-8-7.4-8-11.2 0-2.9 2.3-4.8 4.8-4.8 1.7 0 2.6.8 3.2 1.5.6-.7 1.5-1.5 3.2-1.5 2.5 0 4.8 1.9 4.8 4.8 0 3.8-3 7.2-8 11.2z"
        fill="#f0a9c0"
        initial={{ opacity: reduced ? 0.7 : 0, y: 0 }}
        animate={reduced ? undefined : { opacity: [0, 0.85, 0], y: [0, -22] }}
        transition={{ duration: 6, repeat: Infinity, ease: "easeOut", delay: 1 }}
      />
    </svg>
  );
}

export default function DecemberGoodbye({ entry }: { entry: DecemberGoodbyeType }) {
  const reduced = !!useReducedMotion();

  return (
    <section
      id="december"
      aria-labelledby="goodbye-title"
      className="relative scroll-mt-24 overflow-hidden px-5 pb-12 pt-24 sm:px-8 sm:pb-16 sm:pt-32"
    >
      {/* warm, muted glow behind the page */}
      <div
        aria-hidden
        className="pointer-events-none absolute inset-x-0 top-0 -z-10 h-[40rem] bg-[radial-gradient(60%_60%_at_50%_0%,rgba(224,176,122,0.13),transparent_70%)]"
      />

      <div className="mx-auto max-w-3xl">
        {/* ---------- Title ---------- */}
        <Reveal className="flex flex-col items-center text-center">
          <span className="text-[11px] uppercase tracking-[0.4em] text-[#e0b07a]/85">
            {entry.kicker}
          </span>
          <h2
            id="goodbye-title"
            className="mt-4 font-serif text-3xl leading-tight text-cream sm:text-4xl md:text-5xl"
          >
            {entry.title}
          </h2>
          <span
            aria-hidden
            className="mt-6 h-px w-16 bg-gradient-to-r from-transparent via-[#e0b07a]/60 to-transparent"
          />
        </Reveal>

        {/* ---------- Cover ---------- */}
        <Reveal className="mt-12" distance={20}>
          <figure className="glass overflow-hidden rounded-[2rem]">
            <AirportFarewell reduced={reduced} />
            <figcaption className="px-6 py-6 text-center">
              <p className="font-serif text-lg italic text-blush sm:text-xl">
                {entry.coverCaption}
              </p>
            </figcaption>
          </figure>
        </Reveal>

        {/* ---------- Diary page ---------- */}
        <Reveal className="mt-16 sm:mt-20">
          <article className="glass relative rounded-[2rem] px-6 py-10 sm:px-12 sm:py-14">
            {/* ribbon bookmark */}
            <span
              aria-hidden
              className="absolute -top-px left-8 h-10 w-3 rounded-b-md bg-[#e0b07a]/45 sm:left-12"
            />
            <p className="text-[11px] uppercase tracking-[0.35em] text-[#e0b07a]/80">
              {entry.kicker} ♡ dear Dumbo
            </p>
            <p className="mt-3 font-serif text-2xl italic text-rose sm:text-3xl">
              {entry.tagline}
            </p>
            <span
              aria-hidden
              className="my-8 block h-px w-24 bg-gradient-to-r from-[#e0b07a]/60 to-transparent"
            />

            <div className="space-y-6">
              {entry.story.map((paragraph, i) => (
                <Fragment key={i}>
                  {i === entry.emphasisIndex ? (
                    <Reveal className="py-4">
                      <div className="relative rounded-3xl border border-[#e0b07a]/25 bg-gradient-to-br from-[#e0b07a]/[0.08] to-rose/[0.06] px-6 py-8 sm:px-10">
                        <span
                          aria-hidden
                          className="absolute inset-y-6 left-0 w-[3px] rounded-full bg-gradient-to-b from-transparent via-[#e0b07a]/70 to-transparent"
                        />
                        <motion.p
                          initial={reduced ? false : { opacity: 0.85 }}
                          animate={reduced ? undefined : { opacity: [0.88, 1, 0.88] }}
                          transition={{ duration: 6, repeat: Infinity, ease: "easeInOut" }}
                          className="font-serif text-2xl font-bold italic leading-snug text-cream sm:text-3xl sm:leading-snug"
                        >
                          {paragraph}
                        </motion.p>
                      </div>
                    </Reveal>
                  ) : (
                    <p className="font-serif text-lg leading-relaxed text-blush sm:text-xl sm:leading-relaxed">
                      {paragraph}
                    </p>
                  )}
                </Fragment>
              ))}
            </div>
          </article>
        </Reveal>

        {/* ---------- Closing: boarding-pass quote ---------- */}
        <Reveal className="mt-14 sm:mt-20">
          <div className="relative mx-auto max-w-xl overflow-hidden rounded-3xl border border-[#e0b07a]/30 bg-gradient-to-br from-cream/[0.07] to-[#e0b07a]/[0.06] px-8 py-10 text-center">
            {/* ticket notches */}
            <span aria-hidden className="absolute -left-3 top-1/2 h-6 w-6 -translate-y-1/2 rounded-full bg-ink" />
            <span aria-hidden className="absolute -right-3 top-1/2 h-6 w-6 -translate-y-1/2 rounded-full bg-ink" />
            <p className="text-[10px] uppercase tracking-[0.4em] text-[#e0b07a]/80">
              Until then
            </p>
            <span
              aria-hidden
              className="mx-auto my-4 block w-2/3 border-t border-dashed border-[#e0b07a]/35"
            />
            <p className="font-serif text-xl italic leading-relaxed text-cream sm:text-2xl">
              {entry.closing}
            </p>
          </div>
        </Reveal>

        {/* ---------- Turn the page ---------- */}
        <Reveal className="mt-12 flex justify-center">
          <a
            href="#long-distance"
            className="group inline-flex items-center gap-2 text-[11px] uppercase tracking-[0.35em] text-rose/80 transition-colors hover:text-rose"
          >
            turn the page
            <span aria-hidden className="transition-transform duration-500 group-hover:translate-x-1">
              →
            </span>
          </a>
        </Reveal>

        <div className="mx-auto mt-12 max-w-2xl px-5">
          <ReplyToggle target={{ kind: "static", staticKind: "story", key: "december-goodbye" }} label="Write back about this story" />
        </div>
      </div>
    </section>
  );
}
