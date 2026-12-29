"use client";

import { motion, useReducedMotion } from "framer-motion";

/** A small envelope whose flap closes and seals with a heart — shown briefly after a reply is sent. */
export default function SealingEnvelope() {
  const reduced = useReducedMotion();
  return (
    <svg viewBox="0 0 120 90" className="mx-auto h-24 w-32" role="img" aria-label="An envelope, sealed with a heart">
      <rect x="6" y="20" width="108" height="64" rx="6" fill="#f3e2c8" stroke="#2b0b18" strokeOpacity=".25" />
      <path d="M6 26 L60 62 L114 26" fill="none" stroke="#2b0b18" strokeOpacity=".25" />
      <motion.path
        d="M6 20 L60 58 L114 20 Z"
        fill="#e9d3b3" stroke="#2b0b18" strokeOpacity=".25"
        style={{ transformOrigin: "60px 20px" }}
        initial={reduced ? false : { scaleY: -1 }}
        animate={{ scaleY: 1 }}
        transition={{ duration: reduced ? 0 : 0.8, ease: [0.22, 1, 0.36, 1] }}
      />
      <motion.g
        initial={reduced ? false : { scale: 0, opacity: 0 }}
        animate={{ scale: 1, opacity: 1 }}
        transition={{ delay: reduced ? 0 : 0.7, type: "spring", stiffness: 260, damping: 14 }}
        style={{ transformOrigin: "60px 56px" }}
      >
        <circle cx="60" cy="56" r="11" fill="#9d2347" />
        <path d="M60 62 C52 56 53 50 57 50 C59 50 60 52 60 52 C60 52 61 50 63 50 C67 50 68 56 60 62 Z" fill="#f8eaf0" />
      </motion.g>
    </svg>
  );
}
