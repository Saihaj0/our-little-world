"use client";

/**
 * Fixed navigation — glass bar on desktop, sheet menu on mobile.
 * Smooth-scrolls to sections and offers a logout control.
 */

import { useEffect, useState } from "react";
import { logoutAndLeave } from "@/lib/client/logout";
import { motion, AnimatePresence, useReducedMotion } from "framer-motion";
import { Menu, X, LogOut } from "lucide-react";

interface NavSection {
  id: string;
  label: string;
  /** A separate page instead of an on-page anchor. */
  href?: string;
}

const SECTIONS: NavSection[] = [
  { id: "story", label: "Our story" },
  { id: "december", label: "December 2026" },
  { id: "gallery", label: "Gallery" },
  { id: "letters", label: "Letters" },
  { id: "reasons", label: "Reasons" },
  { id: "songs", label: "Songs" },
  { id: "bucket-list", label: "Someday list" },
  { id: "final-letter", label: "One Last Thing ♡" },
];

/** Every shared-world page, grouped under "More of us". */
export const MORE_OF_US: NavSection[] = [
  { id: "monthsary", label: "Monthsary letters", href: "/monthsary" },
  { id: "replies", label: "Letters from Dumbo", href: "/replies" },
  { id: "diary", label: "A day in my life", href: "/diary" },
  { id: "sky", label: "Same sky", href: "/sky" },
  { id: "taps", label: "Little taps", href: "/taps" },
  { id: "restoration", label: "Memory restoration", href: "/restoration" },
  { id: "characters", label: "Our little characters", href: "/characters" },
  { id: "settings", label: "Settings", href: "/settings" },
];

export default function Navigation({ sharedWorld = false }: { sharedWorld?: boolean }) {
  const [open, setOpen] = useState(false);
  const [scrolled, setScrolled] = useState(false);
  const reducedMotion = useReducedMotion();
  const links: NavSection[] = sharedWorld ? [...SECTIONS, { id: "more-of-us", label: "More of us" }] : SECTIONS;
  const moreLinks = sharedWorld ? MORE_OF_US : [];

  useEffect(() => {
    function onScroll() {
      setScrolled(window.scrollY > 40);
    }
    onScroll();
    window.addEventListener("scroll", onScroll, { passive: true });
    return () => window.removeEventListener("scroll", onScroll);
  }, []);

  // Close the mobile sheet on Escape.
  useEffect(() => {
    if (!open) return;
    function onKey(e: KeyboardEvent) {
      if (e.key === "Escape") setOpen(false);
    }
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [open]);

  const handleLogout = logoutAndLeave;

  return (
    <header
      className={`fixed inset-x-0 top-0 z-40 transition-colors duration-500 ${
        scrolled ? "border-b border-rose/10 bg-ink/70 backdrop-blur-xl" : "bg-transparent"
      }`}
    >
      <nav
        aria-label="Sections"
        className="mx-auto flex max-w-6xl items-center justify-between px-5 py-4 sm:px-8"
      >
        <a
          href="#top"
          className="font-serif text-lg tracking-wide text-rose transition-opacity hover:opacity-80"
        >
          Our Little World <span aria-hidden>♡</span>
        </a>

        {/* Desktop links */}
        <ul className="hidden items-center gap-7 lg:flex">
          {links.map((s) => (
            <li key={s.id}>
              <a
                href={s.href ?? `#${s.id}`}
                className="text-[13px] tracking-wide text-mauve transition-colors hover:text-cream"
              >
                {s.label}
              </a>
            </li>
          ))}
          <li>
            <button
              onClick={handleLogout}
              className="flex items-center gap-1.5 text-[13px] tracking-wide text-mauve transition-colors hover:text-rose"
            >
              <LogOut className="h-3.5 w-3.5" aria-hidden />
              Leave
            </button>
          </li>
        </ul>

        {/* Mobile toggle */}
        <button
          onClick={() => setOpen((v) => !v)}
          aria-expanded={open}
          aria-controls="mobile-menu"
          aria-label={open ? "Close menu" : "Open menu"}
          className="rounded-full border border-cream/15 p-2 text-cream transition hover:border-rose/40 hover:text-rose lg:hidden"
        >
          {open ? <X className="h-5 w-5" aria-hidden /> : <Menu className="h-5 w-5" aria-hidden />}
        </button>
      </nav>

      {/* Mobile sheet */}
      <AnimatePresence>
        {open && (
          <motion.div
            id="mobile-menu"
            initial={{ opacity: 0, height: 0 }}
            animate={{ opacity: 1, height: "auto" }}
            exit={{ opacity: 0, height: 0 }}
            transition={{ duration: reducedMotion ? 0 : 0.35, ease: "easeOut" }}
            className="overflow-hidden border-b border-rose/10 bg-ink/95 backdrop-blur-xl lg:hidden"
          >
            <ul className="flex flex-col gap-1 px-6 py-4">
              {links.map((s) => (
                <li key={s.id}>
                  <a
                    href={s.href ?? `#${s.id}`}
                    onClick={() => setOpen(false)}
                    className="block rounded-xl px-3 py-3 text-cream transition-colors hover:bg-rose/10"
                  >
                    {s.label}
                  </a>
                </li>
              ))}
              {moreLinks.length > 0 && (
                <li className="mt-2 border-t border-cream/10 pt-3">
                  <p className="px-3 pb-1 text-[11px] uppercase tracking-[0.3em] text-mauve">More of us</p>
                  <ul>{moreLinks.map((m) => <li key={m.id}><a href={m.href} onClick={() => setOpen(false)} className="block rounded-xl px-3 py-2.5 text-cream transition-colors hover:bg-rose/10">{m.label}</a></li>)}</ul>
                </li>
              )}
              <li className="mt-2 border-t border-cream/10 pt-3">
                <button
                  onClick={handleLogout}
                  className="flex w-full items-center gap-2 rounded-xl px-3 py-3 text-mauve transition-colors hover:bg-rose/10 hover:text-rose"
                >
                  <LogOut className="h-4 w-4" aria-hidden />
                  Leave this world
                </button>
              </li>
            </ul>
          </motion.div>
        )}
      </AnimatePresence>
    </header>
  );
}
