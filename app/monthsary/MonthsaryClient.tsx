"use client";

import Link from "next/link";
import { useEffect, useMemo, useRef, useState, useTransition } from "react";
import { AnimatePresence, motion, useReducedMotion } from "framer-motion";
import { Lock, PenLine, X } from "lucide-react";
import Countdown from "@/components/monthsary/Countdown";
import Envelope, { type EnvelopeLook } from "@/components/monthsary/Envelope";
import RichText from "@/components/monthsary/RichText";
import MediaGallery from "@/components/media/MediaGallery";
import ReplyBox from "@/components/replies/ReplyBox";
import { SharedWorldProvider } from "@/components/shared/SharedWorldProvider";
import type { MediaItem } from "@/lib/server/media";
import { dayMonthYearIST, daysUntil, isAnniversary, milestoneLabel, milestoneUnlockAt, monthYearIST, parseDateOnly } from "@/lib/monthsary";
import { markOpened } from "./actions";

export interface LetterItem {
  id: string;
  milestone: number;
  title: string;
  content: string;
  unlockAt: string;
  status: "draft" | "published";
  opened: boolean;
  attachments: MediaItem[];
}

interface Props {
  items: LetterItem[];
  isOwner: boolean;
  startDate: string;
  unlockedByNow: number;
  nextUnlockAt: string | null;
  nowIso: string;
  initialOpen: number | null;
}

const UPCOMING_SHOWN = 3;

export default function MonthsaryClient({ items, isOwner, startDate, unlockedByNow, nextUnlockAt, nowIso, initialOpen }: Props) {
  const reduced = useReducedMotion();
  const start = useMemo(() => parseDateOnly(startDate), [startDate]);
  const serverNow = useMemo(() => new Date(nowIso), [nowIso]);
  // How far this device's clock is from the server's (display only).
  const [skewMs] = useState(() => serverNow.getTime() - Date.now());

  const byMilestone = new Map(items.map((i) => [i.milestone, i]));
  const [openN, setOpenN] = useState<number | null>(initialOpen && byMilestone.has(initialOpen) ? initialOpen : null);
  const [seen, setSeen] = useState<Set<string>>(new Set());
  const [, startTransition] = useTransition();

  const last = Math.max(unlockedByNow, ...items.map((i) => i.milestone), 0) + UPCOMING_SHOWN;
  const slots = Array.from({ length: last }, (_, k) => k + 1);
  const active = openN ? byMilestone.get(openN) ?? null : null;
  const wasOpened = (l: LetterItem) => l.opened || seen.has(l.id);

  function open(l: LetterItem) {
    setOpenN(l.milestone);
    if (!isOwner && !wasOpened(l)) {
      startTransition(() => { void markOpened(l.id); });
    }
  }

  function cardFor(n: number) {
    const letter = byMilestone.get(n);
    const unlockAt = letter ? new Date(letter.unlockAt) : milestoneUnlockAt(start, n);
    const released = unlockAt.getTime() <= serverNow.getTime();
    const anniversary = isAnniversary(n);
    let look: EnvelopeLook;
    let status: string;
    let openable = false;

    if (isOwner) {
      if (!letter) { look = "empty"; status = released ? "Not written yet" : "Not written yet · locked"; }
      else if (letter.status === "draft") { look = anniversary ? "anniversary" : "available"; status = "Draft · only you can see it"; openable = true; }
      else if (!released) { look = "locked"; status = `Scheduled · ${dayMonthYearIST(unlockAt)}`; openable = true; }
      else { look = anniversary ? "anniversary-opened" : "opened"; status = "Published"; openable = true; }
    } else if (letter) {
      const done = wasOpened(letter);
      look = anniversary ? (done ? "anniversary-opened" : "anniversary") : done ? "opened" : "available";
      status = done ? "Opened" : "A little letter from your idiot is waiting for you.";
      openable = true;
    } else if (released) {
      look = "pending"; status = "Still being written ✍️";
    } else {
      look = "locked";
      const d = daysUntil(unlockAt, serverNow);
      status = d <= 1 ? "Not yet, Dumbo. A little surprise is waiting for you." : `Not yet, Dumbo. A little surprise is waiting for you. · ${d} days`;
    }
    return { letter, unlockAt, look, status, openable, anniversary };
  }

  return (
    <>
      {!isOwner && nextUnlockAt && (
        <div className="mb-12"><Countdown to={nextUnlockAt} skewMs={skewMs} label="The next little letter opens in" /></div>
      )}
      {!isOwner && items.length === 0 && !nextUnlockAt && (
        <p className="mb-10 text-center font-serif text-lg italic text-blush">The first little letter is on its way. 🤍</p>
      )}

      <ul className="grid grid-cols-1 gap-5 sm:grid-cols-2 lg:grid-cols-3">
        {slots.map((n) => {
          const c = cardFor(n);
          const showTitle = c.letter && c.letter.title && (isOwner || c.openable);
          return (
            <li key={n}>
              <button
                type="button"
                disabled={!c.openable}
                onClick={() => c.letter && open(c.letter)}
                aria-label={`${milestoneLabel(n)} — ${c.status}`}
                className={`group relative w-full rounded-3xl border p-4 text-center transition duration-500 ${
                  c.anniversary ? "border-gold/60 bg-gold/5" : "border-cream/10 bg-cream/[0.03]"
                } ${c.openable ? "hover:-translate-y-1 hover:border-rose/50" : "cursor-default"} ${c.look === "locked" || c.look === "pending" ? "opacity-80" : ""}`}
              >
                <div className="relative">
                  <Envelope look={c.look} className="mx-auto w-full max-w-[16rem]" />
                  {c.look === "locked" && <Lock className="absolute right-3 top-6 h-4 w-4 text-mauve" aria-hidden />}
                </div>
                <p className="mt-3 text-[11px] uppercase tracking-[0.3em] text-rose/80">{c.anniversary ? "Anniversary" : milestoneLabel(n)}</p>
                <p className="mt-1 font-serif text-2xl text-cream">{monthYearIST(c.unlockAt)}</p>
                {c.anniversary && <p className="text-xs text-gold">{milestoneLabel(n)} together</p>}
                {showTitle && <p className="mt-1 font-serif text-lg italic text-blush">{c.letter!.title}</p>}
                <p className="mx-auto mt-2 max-w-[16rem] text-xs leading-relaxed text-mauve">{c.status}</p>
                <p className="mt-1 text-[11px] text-mauve/70">Unlocks {dayMonthYearIST(c.unlockAt)}</p>
              </button>
              {isOwner && (
                <Link href={`/monthsary/write?m=${n}`} className="mt-2 flex items-center justify-center gap-1 text-xs text-rose/80 hover:text-rose">
                  <PenLine className="h-3 w-3" aria-hidden /> {c.letter ? "Edit" : "Write"}
                </Link>
              )}
            </li>
          );
        })}
      </ul>

      <AnimatePresence>
        {active && (
          <LetterModal
            key={active.id}
            letter={active}
            isOwner={isOwner}
            firstOpen={!isOwner && !wasOpened(active)}
            anniversary={isAnniversary(active.milestone)}
            released={new Date(active.unlockAt).getTime() <= serverNow.getTime()}
            reduced={!!reduced}
            onSeen={() => setSeen((s) => new Set(s).add(active.id))}
            onClose={() => setOpenN(null)}
          />
        )}
      </AnimatePresence>
    </>
  );
}

function LetterModal({ letter, isOwner, firstOpen, anniversary, released, reduced, onSeen, onClose }: {
  letter: LetterItem; isOwner: boolean; firstOpen: boolean; anniversary: boolean; released: boolean; reduced: boolean;
  onSeen: () => void; onClose: () => void;
}) {
  // Only the FIRST opening gets the long ceremony; revisiting is instant.
  const ceremony = firstOpen && !reduced;
  const [phase, setPhase] = useState<"seal" | "flap" | "letter">(ceremony ? "seal" : "letter");
  const closeRef = useRef<HTMLButtonElement>(null);

  useEffect(() => {
    if (!ceremony) { onSeen(); return; }
    const t1 = setTimeout(() => setPhase("flap"), 700);
    const t2 = setTimeout(() => { setPhase("letter"); onSeen(); }, 1900);
    return () => { clearTimeout(t1); clearTimeout(t2); };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);
  useEffect(() => { if (phase === "letter") closeRef.current?.focus(); }, [phase]);
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => { if (e.key === "Escape") onClose(); };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [onClose]);

  const canReply = letter.status === "published" && released;
  const label = letter.title || milestoneLabel(letter.milestone);

  return (
    <motion.div
      role="dialog" aria-modal="true" aria-label={label}
      className="fixed inset-0 z-50 flex items-start justify-center overflow-y-auto bg-ink/92 p-4 backdrop-blur-md sm:items-center sm:p-8"
      initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }} transition={{ duration: reduced ? 0 : 0.3 }}
      onClick={onClose}
    >
      <div className="relative my-auto w-full max-w-2xl" onClick={(e) => e.stopPropagation()}>
        {phase !== "letter" ? (
          <div className="mx-auto w-full max-w-sm" aria-live="polite">
            <motion.div
              animate={phase === "flap" ? { y: 30 } : { y: 0 }}
              transition={{ duration: 0.9, ease: [0.22, 1, 0.36, 1] }}
            >
              <Envelope look={phase === "flap" ? (anniversary ? "anniversary-opened" : "opened") : anniversary ? "anniversary" : "available"} className="w-full drop-shadow-2xl" />
            </motion.div>
            <p className="mt-6 text-center font-serif text-lg italic text-blush">{phase === "seal" ? "Breaking the little seal…" : "Opening…"}</p>
          </div>
        ) : (
          <motion.article
            initial={{ opacity: 0, y: reduced || !firstOpen ? 0 : 60 }} animate={{ opacity: 1, y: 0 }} exit={{ opacity: 0, y: reduced ? 0 : 20 }}
            transition={{ duration: reduced ? 0 : 0.7, ease: [0.22, 1, 0.36, 1] }}
            className={`stationery relative rounded-sm p-7 sm:p-12 ${anniversary ? "ring-2 ring-gold/70" : ""}`}
          >
            <button ref={closeRef} type="button" onClick={onClose} aria-label="Close letter"
              className="absolute right-4 top-4 rounded-full border border-burgundy/30 p-2 text-burgundy transition hover:bg-burgundy/10">
              <X className="h-4 w-4" aria-hidden />
            </button>
            <p className="text-[11px] uppercase tracking-[0.35em] opacity-70">
              {anniversary ? "Our anniversary" : milestoneLabel(letter.milestone)} · {dayMonthYearIST(new Date(letter.unlockAt))}
            </p>
            {letter.title && <h2 className="mt-3 pr-10 font-serif text-3xl sm:text-4xl">{letter.title}</h2>}
            {isOwner && letter.status === "draft" && <p className="mt-3 inline-block rounded-full border border-burgundy/40 px-3 py-1 text-xs">Preview · draft, only you can see this</p>}
            {isOwner && letter.status === "published" && !released && <p className="mt-3 inline-block rounded-full border border-burgundy/40 px-3 py-1 text-xs">Preview · scheduled, still locked for Dumbo</p>}
            <RichText text={letter.content} className="mt-6 font-serif text-[19px] leading-[34px] sm:text-[21px]" />
            <MediaGallery items={letter.attachments} />
            <p className="mt-8 text-right font-hand text-3xl">— Saihaj</p>
          </motion.article>
        )}
        {phase === "letter" && canReply && (
          <div className="mt-4 rounded-3xl border border-rose/15 bg-ink/70 p-5 sm:p-8">
            <SharedWorldProvider enabled person={isOwner ? "saihaj" : "dumbo"}>
              <ReplyBox target={{ kind: "monthsary", letterId: letter.id }} />
            </SharedWorldProvider>
          </div>
        )}
      </div>
    </motion.div>
  );
}
