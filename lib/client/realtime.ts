"use client";

import { useEffect, useRef, useState } from "react";
import { getBrowserSupabase } from "@/lib/supabase/browser";

interface Options {
  /** Unique per subscription, e.g. "replies:letter-miss-me". */
  channel: string;
  table: string;
  /** Optional PostgREST-style filter, e.g. "recipient_id=eq.<uuid>". */
  filter?: string;
  enabled?: boolean;
  /** Called on every change AND every (re)connect, so the caller always
   *  re-reads authoritative state instead of trusting individual events. */
  onSync: () => void;
}

/**
 * Subscribes to row changes on one table. Realtime respects Row Level
 * Security, so a person is only ever told about rows they may read.
 *
 * Events are treated as a nudge, never as data: after any event, and after
 * every reconnect, the caller re-fetches the real state. That handles missed,
 * duplicated or out-of-order events. The channel is removed on unmount.
 */
export function useRealtimeTable({ channel, table, filter, enabled = true, onSync }: Options): { connected: boolean } {
  const [connected, setConnected] = useState(false);
  const syncRef = useRef(onSync);
  useEffect(() => { syncRef.current = onSync; });

  useEffect(() => {
    if (!enabled) return;
    const supabase = getBrowserSupabase();
    if (!supabase) return;
    let timer: ReturnType<typeof setTimeout> | undefined;
    const nudge = () => {
      clearTimeout(timer);
      timer = setTimeout(() => syncRef.current(), 150); // coalesce bursts
    };
    const ch = supabase
      .channel(channel)
      .on("postgres_changes", { event: "*", schema: "public", table, ...(filter ? { filter } : {}) }, nudge)
      .subscribe((status) => {
        setConnected(status === "SUBSCRIBED");
        if (status === "SUBSCRIBED") nudge();
      });
    const online = () => nudge();
    window.addEventListener("online", online);
    return () => {
      clearTimeout(timer);
      window.removeEventListener("online", online);
      void supabase.removeChannel(ch);
    };
  }, [channel, table, filter, enabled]);

  return { connected };
}
