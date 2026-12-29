"use client";

import { useEffect, useState } from "react";

/** Live countdown. `skewMs` corrects for the visitor's device clock being off
 *  (the server's time at page load is the reference). It only DISPLAYS time —
 *  whether a letter can be read is decided by the database. */
export default function Countdown({ to, skewMs, label }: { to: string; skewMs: number; label: string }) {
  const [now, setNow] = useState<number | null>(null);
  useEffect(() => {
    setNow(Date.now() + skewMs);
    const id = setInterval(() => setNow(Date.now() + skewMs), 1000);
    return () => clearInterval(id);
  }, [skewMs]);

  if (now === null) return <div className="h-16" aria-hidden />;
  const left = Math.max(0, new Date(to).getTime() - now);
  const parts = [
    ["days", Math.floor(left / 86_400_000)],
    ["hours", Math.floor(left / 3_600_000) % 24],
    ["minutes", Math.floor(left / 60_000) % 60],
    ["seconds", Math.floor(left / 1000) % 60],
  ] as const;

  return (
    <div className="text-center" role="timer" aria-label={`${label}: ${parts.map(([n, v]) => `${v} ${n}`).join(", ")}`}>
      <p className="text-[11px] uppercase tracking-[0.35em] text-rose/80">{label}</p>
      <div className="mt-3 flex justify-center gap-3 sm:gap-5" aria-hidden>
        {parts.map(([name, value]) => (
          <div key={name} className="min-w-14">
            <div className="font-serif text-3xl text-cream sm:text-4xl">{String(value).padStart(2, "0")}</div>
            <div className="text-[10px] uppercase tracking-widest text-mauve">{name}</div>
          </div>
        ))}
      </div>
    </div>
  );
}
