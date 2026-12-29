"use client";

import { useState } from "react";
import { motion, useReducedMotion } from "framer-motion";

export interface Side { name: string; person: "saihaj" | "dumbo"; answers: Record<string, string> }
interface Props {
  title: string; dateText: string | null; locationText: string | null; photoUrl: string | null;
  questions: { id: string; text: string }[]; sides: [Side, Side];
  /** Play the "memory being restored" animation (once per device, unless replayed). */
  animate: boolean;
}

const SPARKS = [
  { x: "8%", y: "12%", d: 0.9 }, { x: "90%", y: "18%", d: 1.2 }, { x: "14%", y: "78%", d: 1.5 }, { x: "86%", y: "84%", d: 1.0 }, { x: "50%", y: "4%", d: 1.35 },
];

/** The reveal: a photograph slowly developing, then two handwritten sides of the same moment settling beside each other. */
export default function RevealStage({ title, dateText, locationText, photoUrl, questions, sides, animate }: Props) {
  const reduce = useReducedMotion();
  const play = animate && !reduce;
  const [run, setRun] = useState(0); // bump to replay

  return (
    <div>
      <motion.figure key={`photo-${run}`} className="relative mx-auto max-w-md" initial={play ? { opacity: 0, rotate: -6, scale: 0.9 } : false} animate={{ opacity: 1, rotate: -1.5, scale: 1 }} transition={{ duration: 1.1, ease: "easeOut" }}>
        <div className="rounded-sm bg-white p-3 pb-12 shadow-2xl">
          {photoUrl ? (
            <motion.img src={photoUrl} alt={`The photograph for “${title}”`} className="max-h-[28rem] w-full object-cover"
              initial={play ? { filter: "blur(14px) sepia(1) brightness(0.55)" } : false} animate={{ filter: "blur(0px) sepia(0) brightness(1)" }} transition={{ duration: 2.6, ease: "easeInOut", delay: play ? 0.4 : 0 }} />
          ) : (
            <div className="grid h-64 place-items-center bg-blush/40 text-burgundy/60">The photograph isn&apos;t available right now.</div>
          )}
          <figcaption className="absolute inset-x-3 bottom-3 text-center font-hand text-2xl text-burgundy">{title}</figcaption>
        </div>
        {play && SPARKS.map((s, i) => (
          <motion.span key={i} aria-hidden className="pointer-events-none absolute text-xl text-gold" style={{ left: s.x, top: s.y }}
            initial={{ opacity: 0, scale: 0 }} animate={{ opacity: [0, 1, 0], scale: [0, 1.2, 0.6], y: [0, -10, -18] }} transition={{ duration: 1.8, delay: 2 + i * 0.25 }}>✦</motion.span>
        ))}
      </motion.figure>
      <p className="mt-6 text-center text-sm text-mauve">{[dateText, locationText].filter(Boolean).join(" · ")}</p>

      <div className="mt-10 space-y-10">
        {questions.map((q, qi) => {
          const has = sides.some((s) => s.answers[q.id]);
          if (!has) return null;
          return (
            <section key={`${q.id}-${run}`} aria-label={q.text}>
              <h3 className="mx-auto max-w-xl text-center font-serif text-xl italic text-blush">{q.text}</h3>
              <div className="mt-4 grid gap-4 md:grid-cols-2">
                {sides.map((s, si) => {
                  const text = s.answers[q.id];
                  const accent = s.person === "dumbo" ? "text-[#9c2f4f]" : "text-burgundy";
                  return (
                    <motion.article key={s.person} aria-label={`${s.name}'s memory`}
                      initial={play ? { opacity: 0, x: si === 0 ? -40 : 40, rotate: si === 0 ? -3 : 3 } : false}
                      whileInView={{ opacity: 1, x: 0, rotate: si === 0 ? -0.8 : 0.8 }} viewport={{ once: true, margin: "-10% 0px" }}
                      transition={{ duration: 0.8, delay: play ? 0.15 * qi + 0.2 * si : 0 }}
                      className="stationery rounded-sm p-5 shadow-lg">
                      <p className={`text-xs uppercase tracking-[0.25em] ${accent}`}>{s.name}</p>
                      {text ? <p className={`mt-2 whitespace-pre-wrap font-hand text-2xl leading-[1.5] ${accent}`}>{text}</p>
                            : <p className="mt-2 font-serif italic text-burgundy/50">{s.name} left this one blank — and that&apos;s okay. 🤍</p>}
                    </motion.article>
                  );
                })}
              </div>
            </section>
          );
        })}
      </div>
      {play || animate ? <div className="mt-8 text-center"><button type="button" onClick={() => setRun((n) => n + 1)} className="text-sm text-mauve underline-offset-4 transition hover:text-rose hover:underline">Watch it come back to life again ✦</button></div> : null}
    </div>
  );
}
