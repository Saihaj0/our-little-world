"use client";

/**
 * December 2026 — our long-distance diary chapter.
 *
 * A dreamy cover (two windows, one sky), the story written out as a diary
 * page, a highlighted quote, a handwritten-note collection of things we're
 * looking forward to, and a quiet ending. All art is inline SVG, so there
 * are no new dependencies or image files. Motion is subtle and is switched
 * off under prefers-reduced-motion.
 */

import { motion, useReducedMotion } from "framer-motion";
import { Fragment } from "react";
import Reveal from "@/components/ui/Reveal";
import ReplyToggle from "@/components/replies/ReplyToggle";
import type { DecemberChapter as DecemberChapterType } from "@/lib/content";

/** Fixed star positions (no randomness → no hydration mismatch). */
const STARS: Array<[number, number, number, number]> = [
  [40, 30, 1.3, 0], [95, 62, 1, 0.8], [150, 22, 1.5, 1.6], [210, 70, 1, 2.2],
  [270, 36, 1.4, 0.4], [330, 18, 1, 1.2], [390, 58, 1.5, 2.6], [450, 28, 1, 0.2],
  [510, 66, 1.3, 1.9], [565, 20, 1.5, 1], [60, 105, 1, 2.8], [235, 110, 1.2, 0.6],
  [420, 104, 1, 1.4], [540, 112, 1.2, 2.4],
];

/** Two people, two windows, one moon — the cover illustration. */
function SharedSky({ reduced }: { reduced: boolean }) {
  return (
    <svg
      viewBox="0 0 600 340"
      role="img"
      aria-label="Two lit windows in two different cities, under the same moon and the same stars, joined by a thin glowing thread."
      className="h-auto w-full"
    >
      <defs>
        <linearGradient id="dec-sky" x1="0" y1="0" x2="0" y2="1">
          <stop offset="0%" stopColor="#10080d" />
          <stop offset="60%" stopColor="#2b0b18" />
          <stop offset="100%" stopColor="#3d1424" />
        </linearGradient>
        <radialGradient id="dec-moon" cx="0.5" cy="0.5" r="0.5">
          <stop offset="0%" stopColor="#f8eaf0" stopOpacity="0.95" />
          <stop offset="60%" stopColor="#f0a9c0" stopOpacity="0.35" />
          <stop offset="100%" stopColor="#f0a9c0" stopOpacity="0" />
        </radialGradient>
        <linearGradient id="dec-thread" x1="0" y1="0" x2="1" y2="0">
          <stop offset="0%" stopColor="#f0a9c0" stopOpacity="0.9" />
          <stop offset="50%" stopColor="#f8eaf0" stopOpacity="0.9" />
          <stop offset="100%" stopColor="#f0a9c0" stopOpacity="0.9" />
        </linearGradient>
      </defs>

      <rect width="600" height="340" fill="url(#dec-sky)" />

      {/* stars */}
      {STARS.map(([x, y, r, d], i) => (
        <motion.circle
          key={i}
          cx={x}
          cy={y}
          r={r}
          fill="#f8eaf0"
          initial={{ opacity: 0.35 }}
          animate={reduced ? { opacity: 0.6 } : { opacity: [0.2, 0.9, 0.2] }}
          transition={{ duration: 4 + (i % 3), repeat: Infinity, delay: d, ease: "easeInOut" }}
        />
      ))}

      {/* moon + glow */}
      <circle cx="300" cy="86" r="74" fill="url(#dec-moon)" />
      <circle cx="300" cy="86" r="26" fill="#f8eaf0" opacity="0.92" />
      <circle cx="310" cy="80" r="23" fill="#2b0b18" opacity="0.18" />

      {/* skylines */}
      <path
        d="M0 340V262h22v-26h26v26h18v-40h30v40h20v-18h24v18h26v-30h22v30h26V340z"
        fill="#1a0a12"
      />
      <path
        d="M600 340V256h-24v-30h-28v30h-20v-44h-32v44h-22v-20h-26v20h-26v-34h-24v34h-22V340z"
        fill="#1a0a12"
      />

      {/* city windows (warm little lights) */}
      {[
        [30, 244], [56, 270], [84, 232], [108, 262], [140, 250], [172, 270], [194, 240],
        [538, 238], [510, 262], [486, 224], [462, 258], [432, 244], [404, 266],
      ].map(([x, y], i) => (
        <motion.rect
          key={i}
          x={x}
          y={y}
          width="5"
          height="7"
          rx="1"
          fill="#f0a9c0"
          initial={{ opacity: 0.55 }}
          animate={reduced ? { opacity: 0.7 } : { opacity: [0.35, 0.95, 0.35] }}
          transition={{ duration: 5 + (i % 4), repeat: Infinity, delay: i * 0.37, ease: "easeInOut" }}
        />
      ))}

      {/* thread between the two windows */}
      <motion.path
        d="M96 190 C 200 118, 400 118, 504 190"
        fill="none"
        stroke="url(#dec-thread)"
        strokeWidth="1.4"
        strokeLinecap="round"
        strokeDasharray="2 7"
        initial={{ pathLength: reduced ? 1 : 0, opacity: reduced ? 0.8 : 0 }}
        whileInView={{ pathLength: 1, opacity: 0.85 }}
        viewport={{ once: true }}
        transition={{ duration: reduced ? 0 : 2.6, ease: "easeInOut", delay: 0.4 }}
      />

      {/* her window (left) */}
      <g>
        <rect x="64" y="176" width="64" height="76" rx="6" fill="#2b0b18" stroke="#f0a9c0" strokeOpacity="0.5" />
        <rect x="70" y="182" width="52" height="64" rx="3" fill="#f0a9c0" opacity="0.2" />
        <path d="M96 182v64M70 214h52" stroke="#f0a9c0" strokeOpacity="0.45" />
        <circle cx="96" cy="200" r="7" fill="#10080d" opacity="0.75" />
        <path d="M84 246c0-10 6-17 12-17s12 7 12 17z" fill="#10080d" opacity="0.75" />
      </g>

      {/* my window (right) */}
      <g>
        <rect x="472" y="176" width="64" height="76" rx="6" fill="#2b0b18" stroke="#f0a9c0" strokeOpacity="0.5" />
        <rect x="478" y="182" width="52" height="64" rx="3" fill="#f0a9c0" opacity="0.2" />
        <path d="M504 182v64M478 214h52" stroke="#f0a9c0" strokeOpacity="0.45" />
        <circle cx="504" cy="200" r="7" fill="#10080d" opacity="0.75" />
        <path d="M492 246c0-10 6-17 12-17s12 7 12 17z" fill="#10080d" opacity="0.75" />
      </g>

      {/* tiny heart at the middle of the thread */}
      <motion.path
        d="M300 143c-7-5.5-11.5-10-11.5-15.5 0-4.2 3.3-7 7-7 2.5 0 3.8 1.2 4.5 2.2.7-1 2-2.2 4.5-2.2 3.7 0 7 2.8 7 7 0 5.5-4.5 10-11.5 15.5z"
        fill="#f0a9c0"
        animate={reduced ? undefined : { scale: [1, 1.12, 1] }}
        transition={{ duration: 2.8, repeat: Infinity, ease: "easeInOut" }}
        style={{ transformBox: "fill-box", transformOrigin: "center" }}
      />
    </svg>
  );
}

/** A quiet strip of a city at night, with a few windows glowing. */
function CityLights({ reduced }: { reduced: boolean }) {
  const lights: Array<[number, number]> = [
    [18, 36], [18, 62], [44, 24], [44, 50], [70, 44], [96, 20], [96, 58], [122, 38],
    [148, 54], [174, 28], [174, 66], [200, 42], [226, 22], [226, 60], [252, 48],
  ];
  return (
    <svg
      viewBox="0 0 280 100"
      aria-hidden
      className="h-auto w-full"
    >
      <path
        d="M0 100V52h30V30h30v34h24V14h32v50h22V40h30v24h26V22h30v44h24V36h32v64z"
        fill="#1a0a12"
      />
      {lights.map(([x, y], i) => (
        <motion.rect
          key={i}
          x={x}
          y={y}
          width="5"
          height="7"
          rx="1"
          fill="#f0a9c0"
          initial={{ opacity: 0.5 }}
          animate={reduced ? { opacity: 0.7 } : { opacity: [0.3, 0.95, 0.3] }}
          transition={{ duration: 4 + (i % 5), repeat: Infinity, delay: i * 0.45, ease: "easeInOut" }}
        />
      ))}
    </svg>
  );
}

export default function DecemberChapter({ chapter }: { chapter: DecemberChapterType }) {
  const reduced = !!useReducedMotion();

  return (
    <section
      id="long-distance"
      aria-labelledby="december-title"
      className="relative scroll-mt-24 overflow-hidden px-5 py-24 sm:px-8 sm:py-32"
    >
      {/* soft dreamy glow behind the whole chapter */}
      <div
        aria-hidden
        className="pointer-events-none absolute inset-x-0 top-0 -z-10 h-[38rem] bg-[radial-gradient(60%_60%_at_50%_0%,rgba(240,169,192,0.14),transparent_70%)]"
      />

      <div className="mx-auto max-w-3xl">
        {/* ---------- Cover ---------- */}
        <Reveal className="flex flex-col items-center text-center">
          <span className="text-[11px] uppercase tracking-[0.4em] text-rose/80">
            {chapter.kicker}
          </span>
          <h2
            id="december-title"
            className="mt-4 font-serif text-3xl leading-tight text-cream sm:text-4xl md:text-5xl"
          >
            {chapter.title}
          </h2>
          <span
            aria-hidden
            className="mt-6 h-px w-16 bg-gradient-to-r from-transparent via-rose/50 to-transparent"
          />
        </Reveal>

        <Reveal className="mt-12" distance={20}>
          <figure className="glass relative overflow-hidden rounded-[2rem]">
            <SharedSky reduced={reduced} />
            <div
              aria-hidden
              className="pointer-events-none absolute inset-x-0 bottom-0 h-2/3 bg-gradient-to-t from-ink/90 via-ink/40 to-transparent"
            />
            <figcaption className="absolute inset-x-0 bottom-0 px-6 pb-7 text-center sm:pb-10">
              <p className="font-serif text-2xl italic leading-snug text-rose sm:text-4xl">
                {chapter.coverHeading}
              </p>
              <p className="mt-2 text-[11px] uppercase tracking-[0.3em] text-blush sm:text-xs">
                {chapter.coverSubtitle}
              </p>
            </figcaption>
          </figure>
        </Reveal>

        {/* ---------- Diary page ---------- */}
        <Reveal className="mt-16 sm:mt-20">
          <article className="glass relative rounded-[2rem] px-6 py-10 sm:px-12 sm:py-14">
            {/* diary "binding" ribbon */}
            <span
              aria-hidden
              className="absolute -top-px left-8 h-10 w-3 rounded-b-md bg-rose/50 sm:left-12"
            />
            <p className="text-[11px] uppercase tracking-[0.35em] text-rose/70">
              Dear diary, dear Dumbo ♡
            </p>
            <p className="mt-3 font-serif text-2xl italic text-rose sm:text-3xl">
              {chapter.tagline}
            </p>
            <span
              aria-hidden
              className="my-8 block h-px w-24 bg-gradient-to-r from-rose/60 to-transparent"
            />

            <div className="space-y-6">
              {chapter.story.map((paragraph, i) => (
                <Fragment key={i}>
                  <p className="font-serif text-lg leading-relaxed text-blush sm:text-xl sm:leading-relaxed">
                    {paragraph}
                  </p>
                  {i === chapter.quoteAfter && (
                    <Reveal className="py-4">
                      <blockquote className="relative mx-auto max-w-xl rounded-3xl border border-rose/25 bg-rose/[0.06] px-6 py-8 text-center sm:px-10">
                        <span
                          aria-hidden
                          className="absolute left-5 top-2 font-serif text-6xl leading-none text-rose/30"
                        >
                          “
                        </span>
                        <p className="font-serif text-2xl italic leading-snug text-cream sm:text-3xl">
                          {chapter.quote}
                        </p>
                        <span
                          aria-hidden
                          className="mx-auto mt-5 block h-px w-12 bg-gradient-to-r from-transparent via-rose/60 to-transparent"
                        />
                      </blockquote>
                    </Reveal>
                  )}
                </Fragment>
              ))}
            </div>
          </article>
        </Reveal>

        {/* ---------- Things we're looking forward to ---------- */}
        <div className="mt-20 sm:mt-28">
          <Reveal className="mb-10 flex flex-col items-center text-center">
            <span className="text-[11px] uppercase tracking-[0.4em] text-rose/80">
              Pinned above my desk
            </span>
            <h3 className="mt-4 font-serif text-2xl text-cream sm:text-4xl">
              {chapter.notesTitle}
            </h3>
          </Reveal>

          <ul className="grid grid-cols-1 gap-5 px-1 sm:grid-cols-2 sm:gap-6 lg:grid-cols-3">
            {chapter.notes.map((note, i) => {
              const tilt = ["-rotate-2", "rotate-1", "-rotate-1", "rotate-2", "-rotate-1", "rotate-1"][i % 6];
              return (
                <li key={note}>
                  <Reveal delay={(i % 3) * 0.08}>
                    <div
                      className={`relative rounded-2xl border border-rose/20 bg-gradient-to-br from-cream/10 to-rose/5 p-6 pt-8 text-center shadow-[0_18px_40px_-24px_rgba(240,169,192,0.45)] transition-transform duration-500 hover:rotate-0 hover:-translate-y-1 ${tilt}`}
                    >
                      <span
                        aria-hidden
                        className="absolute left-1/2 top-2 h-2 w-12 -translate-x-1/2 rounded-full bg-rose/30"
                      />
                      <p className="font-serif text-xl italic text-cream">{note}</p>
                      <span aria-hidden className="mt-3 block text-sm text-rose/70">♡</span>
                    </div>
                  </Reveal>
                </li>
              );
            })}
          </ul>
        </div>

        {/* ---------- Ending ---------- */}
        <Reveal className="mt-20 text-center sm:mt-28">
          <p className="mx-auto max-w-xl font-serif text-lg italic leading-relaxed text-rose/90 sm:text-xl">
            {chapter.ending}
          </p>
        </Reveal>
      </div>


        <div className="mx-auto mt-12 max-w-2xl px-5">
          <ReplyToggle target={{ kind: "static", staticKind: "story", key: "december-chapter" }} label="Write back about this story" />
        </div>

      {/* city lights at the bottom of the chapter */}
      <div aria-hidden className="pointer-events-none mx-auto mt-16 max-w-xl opacity-70">
        <CityLights reduced={reduced} />
      </div>
    </section>
  );
}
