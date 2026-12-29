"use client";

import { motion, useReducedMotion } from "framer-motion";

export type EnvelopeLook = "locked" | "available" | "opened" | "anniversary" | "anniversary-opened" | "pending" | "empty";

const PALETTE: Record<EnvelopeLook, { body: string; flap: string; seal: string; stroke: string }> = {
  locked: { body: "#3b2230", flap: "#2e1824", seal: "#6b1f3a", stroke: "#a98092" },
  available: { body: "#f5e6cc", flap: "#ecd5b0", seal: "#b02a52", stroke: "#8a5a45" },
  opened: { body: "#e8d5ba", flap: "#dcc6a5", seal: "#b02a52", stroke: "#8a5a45" },
  anniversary: { body: "#f0d58f", flap: "#e6c27a", seal: "#9d2347", stroke: "#8a6a24" },
  "anniversary-opened": { body: "#e8cf8c", flap: "#dcbb70", seal: "#9d2347", stroke: "#8a6a24" },
  pending: { body: "#2a1a22", flap: "#22141b", seal: "#4a2a38", stroke: "#a98092" },
  empty: { body: "transparent", flap: "transparent", seal: "transparent", stroke: "#a98092" },
};

/** A drawn envelope with a wax heart seal. Glows gently when there's a letter waiting. */
export default function Envelope({ look, className = "" }: { look: EnvelopeLook; className?: string }) {
  const reduced = useReducedMotion();
  const c = PALETTE[look];
  const isOpen = look === "opened" || look === "anniversary-opened";
  const glow = look === "available" || look === "anniversary";
  const gold = look.startsWith("anniversary");
  return (
    <svg viewBox="0 0 240 170" className={className} role="img" aria-hidden>
      {look === "empty" ? (
        <rect x="14" y="30" width="212" height="122" rx="10" fill="none" stroke={c.stroke} strokeDasharray="6 6" strokeOpacity=".5" />
      ) : (
        <>
          {isOpen && <rect x="40" y="18" width="160" height="110" rx="4" fill="#fbf4e6" stroke={c.stroke} strokeOpacity=".3" />}
          <rect x="14" y="30" width="212" height="122" rx="10" fill={c.body} stroke={c.stroke} strokeOpacity=".5" />
          <path d="M14 142 L100 88 M226 142 L140 88" stroke={c.stroke} strokeOpacity=".35" fill="none" />
          {isOpen ? (
            <path d="M14 32 L120 -4 L226 32 Z" fill={c.flap} stroke={c.stroke} strokeOpacity=".5" />
          ) : (
            <>
              <path d="M14 34 L120 104 L226 34 Z" fill={c.flap} stroke={c.stroke} strokeOpacity=".5" />
              <motion.g
                style={{ transformOrigin: "120px 100px" }}
                animate={glow && !reduced ? { scale: [1, 1.08, 1] } : undefined}
                transition={{ duration: 2.6, repeat: Infinity, ease: "easeInOut" }}
              >
                {glow && <circle cx="120" cy="100" r="22" fill={gold ? "#f6df9f" : "#f0a9c0"} opacity=".35" />}
                <circle cx="120" cy="100" r="15" fill={c.seal} />
                <path d="M120 109 C110 102 111 94 116 94 C118.500 94 120 96.500 120 96.500 C120 96.500 121.500 94 124 94 C129 94 130 102 120 109 Z" fill={look === "locked" || look === "pending" ? "#a98092" : "#f8eaf0"} opacity=".9" />
              </motion.g>
            </>
          )}
          {gold && (
            <g fill="#fff3c4">
              <path d="M32 50 l3 7 7 3 -7 3 -3 7 -3 -7 -7 -3 7 -3z" opacity=".8" />
              <path d="M205 126 l2 5 5 2 -5 2 -2 5 -2 -5 -5 -2 5 -2z" opacity=".8" />
            </g>
          )}
        </>
      )}
    </svg>
  );
}
