"use client";

import Link from "next/link";
import { useMemo, useState, useTransition } from "react";
import { AnimatePresence, motion, useReducedMotion } from "framer-motion";
import { X } from "lucide-react";
import { daysUntil, envelopeState, isAnniversary, milestoneLabel, parseDateOnly } from "@/lib/monthsary";
import { markOpened } from "./actions";

export interface EnvelopeItem {
  milestone: number;
  id: string;
  title: string;
  content: string;
  unlockAt: string;
  status: "draft" | "published";
  opened: boolean;
}

interface Props {
  items: EnvelopeItem[];
  isOwner: boolean;
  startDate: string;
  unlockedByNow: number;
  nextUnlockAt: string | null;
  nowIso: string;
}

export default function MonthsaryClient({ items, isOwner, startDate, unlockedByNow, nextUnlockAt, nowIso }: Props) {
  const reduced = useReducedMotion();
  const now = useMemo(() => new Date(nowIso), [nowIso]);
  const start = useMemo(() => parseDateOnly(startDate), [startDate]);
  const [openId, setOpenId] = useState<string | null>(null);
  const [openedLocal, setOpenedLocal] = useState<Set<string>>(new Set());
  const [, startTransition] = useTransition();

  const byMilestone = new Map(items.map((i) => [i.milestone, i]));
  const open = items.find((i) => i.id === openId) ?? null;

  // Owner sees every month so far (writing prompts for the gaps); the partner
  // only gets what the database lets her see, plus one locked "next" envelope.
  const lastShown = isOwner ? Math.max(unlockedByNow + 1, ...items.map((i) => i.milestone), 1) : 0;
  const ownerSlots = Array.from({ length: lastShown }, (_, k) => k + 1);

  function read(item: EnvelopeItem) {
    setOpenId(item.id);
    if (!isOwner && !item.opened && !openedLocal.has(item.id)) {
      setOpenedLocal((s) => new Set(s).add(item.id));
      startTransition(() => { void markOpened(item.id); });
    }
  }

  if (!isOwner && items.length === 0 && !nextUnlockAt) {
    return <p className="text-center text-mauve">No letters yet — the first little one is on its way. 🤍</p>;
  }

  return (
    <>
      <ul className="grid grid-cols-2 gap-4 sm:grid-cols-3 md:grid-cols-4">
        {(isOwner ? ownerSlots : items.map((i) => i.milestone)).map((n) => {
          const item = byMilestone.get(n);
          const wasOpened = !!item && (item.opened || openedLocal.has(item.id));
          const state = envelopeState(n, now, start, wasOpened);
          const anniversary = isAnniversary(n);
          const readable = !!item && (isOwner || item.status === "published");

          return (
            <li key={n}>
              <button
                type="button"
                disabled={!readable}
                onClick={() => item && read(item)}
                className={`glass flex aspect-[4/3] w-full flex-col items-center justify-center rounded-2xl border p-3 text-center transition ${
                  anniversary ? "border-rose/60" : "border-cream/10"
                } ${readable ? "hover:-translate-y-1 hover:border-rose/50" : "opacity-60"}`}
              >
                <span className="text-2xl" aria-hidden>
                  {anniversary ? "💝" : wasOpened ? "💌" : state === "locked" ? "🔒" : "✉️"}
                </span>
                <span className="mt-2 font-serif text-lg text-cream">{milestoneLabel(n)}</span>
                <span className="mt-1 text-[11px] uppercase tracking-widest text-mauve">
                  {isOwner
                    ? !item ? "Not written yet" : item.status === "draft" ? "Draft" : state === "locked" ? "Scheduled" : "Released"
                    : wasOpened ? "Opened" : "Waiting for you"}
                </span>
              </button>
              {isOwner && (
                <Link href={`/monthsary/write?m=${n}`} className="mt-1 block text-center text-xs text-rose/80 hover:text-rose">
                  {item ? "Edit" : "Write"}
                </Link>
              )}
            </li>
          );
        })}

        {!isOwner && nextUnlockAt && (
          <li>
            <div className="glass flex aspect-[4/3] w-full flex-col items-center justify-center rounded-2xl border border-cream/10 p-3 text-center opacity-70">
              <span className="text-2xl" aria-hidden>🔒</span>
              <span className="mt-2 font-serif text-lg text-cream">The next one</span>
              <span className="mt-1 text-[11px] uppercase tracking-widest text-mauve">
                {(() => { const d = daysUntil(new Date(nextUnlockAt), now); return d === 0 ? "Opens today" : d === 1 ? "Opens tomorrow" : `Opens in ${d} days`; })()}
              </span>
            </div>
          </li>
        )}
      </ul>

      <AnimatePresence>
        {open && (
          <motion.div
            role="dialog"
            aria-modal="true"
            aria-label={open.title || milestoneLabel(open.milestone)}
            className="fixed inset-0 z-50 flex items-center justify-center bg-ink/90 p-4 backdrop-blur-md"
            initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }}
            transition={{ duration: reduced ? 0 : 0.35 }}
            onClick={() => setOpenId(null)}
          >
            <div className="glass relative max-h-[85vh] w-full max-w-2xl overflow-y-auto rounded-3xl border border-cream/10 p-6 sm:p-10" onClick={(e) => e.stopPropagation()}>
              <button type="button" aria-label="Close" onClick={() => setOpenId(null)}
                className="absolute right-5 top-5 rounded-full border border-cream/20 p-2 text-cream transition hover:border-rose/50 hover:text-rose">
                <X size={16} />
              </button>
              <span className="text-[11px] uppercase tracking-[0.4em] text-rose/80">{milestoneLabel(open.milestone)}{isAnniversary(open.milestone) ? " · Anniversary" : ""}</span>
              {open.title && <h2 className="mt-3 pr-10 font-serif text-3xl text-cream sm:text-4xl">{open.title}</h2>}
              <div className="mt-6 space-y-4 whitespace-pre-line font-serif text-[17px] leading-8 text-blush sm:text-lg">{open.content}</div>
            </div>
          </motion.div>
        )}
      </AnimatePresence>
    </>
  );
}
