"use client";

import { useEffect, useState, type ReactNode } from "react";

/** Plays the reveal the first time this device sees a restored memory; afterwards it simply shows it (with a replay link). */
export default function FirstViewFlag({ id, children }: { id: string; children: (animate: boolean) => ReactNode }) {
  const [animate, setAnimate] = useState<boolean | null>(null);
  useEffect(() => {
    const key = `restoration-seen:${id}`;
    let seen = false;
    try { seen = localStorage.getItem(key) === "1"; localStorage.setItem(key, "1"); } catch { /* storage unavailable: just play it */ }
    setAnimate(!seen);
  }, [id]);
  return <>{children(animate ?? false)}</>;
}
