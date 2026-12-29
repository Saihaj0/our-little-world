"use client";

import Link from "next/link";
import { useCallback, useEffect, useRef, useState, useTransition } from "react";
import { usePathname, useRouter } from "next/navigation";
import { AnimatePresence, motion, useReducedMotion } from "framer-motion";
import { Bell, X } from "lucide-react";
import { TAPS, TAP_TYPES, type TapType } from "@/lib/taps";
import { notificationHref, notificationIcon, timeAgo } from "@/lib/notifications";
import { sendTap } from "@/lib/actions/taps";
import { markNotificationsRead } from "@/lib/actions/notifications";
import { getBrowserSupabase } from "@/lib/supabase/browser";
import { useRealtimeTable } from "@/lib/client/realtime";

export interface NotificationRow {
  id: string; title: string; message: string; notification_type: string;
  related_entity_type: string | null; related_entity_id: string | null;
  read_at: string | null; created_at: string;
}

interface Popup { id: string; icon: string; title: string; message: string; type: TapType | null }

export default function ChromeClient({ userId, otherName, canSend, initial }: { userId: string; otherName: string; canSend: boolean; initial: NotificationRow[] }) {
  const reduce = useReducedMotion();
  const router = useRouter();
  const pathname = usePathname();
  const [items, setItems] = useState(initial);
  const [bellOpen, setBellOpen] = useState(false);
  const [heartOpen, setHeartOpen] = useState(false);
  const [popups, setPopups] = useState<Popup[]>([]);
  const [status, setStatus] = useState<{ kind: "ok" | "err"; text: string } | null>(null);
  const [floaters, setFloaters] = useState<{ id: number; icon: string }[]>([]);
  const [pending, startTransition] = useTransition();
  const seen = useRef(new Set(initial.map((n) => n.id)));
  const firstSync = useRef(true);

  const unread = items.filter((n) => !n.read_at).length;

  const sync = useCallback(async () => {
    const supabase = getBrowserSupabase();
    if (!supabase) return;
    const { data } = await supabase
      .from("notifications")
      .select("id, title, message, notification_type, related_entity_type, related_entity_id, read_at, created_at")
      .eq("recipient_id", userId).order("created_at", { ascending: false }).limit(30);
    if (!data) return;
    setItems(data);
    // A tap that arrives while the page is open appears as a gentle popup.
    const fresh = data.filter((n) => !seen.current.has(n.id));
    data.forEach((n) => seen.current.add(n.id));
    if (firstSync.current) { firstSync.current = false; return; }
    const taps = fresh.filter((n) => n.notification_type === "tap" && !n.read_at);
    if (taps.length) {
      const n = taps[0];
      const type = TAP_TYPES.find((t) => TAPS[t].title === n.title) ?? null;
      setPopups((p) => [...p.slice(-1), { id: n.id, icon: type ? TAPS[type].icon : "💗", title: n.title, message: n.message, type }]);
    }
  }, [userId]);

  useRealtimeTable({ channel: `notifications:${userId}`, table: "notifications", filter: `recipient_id=eq.${userId}`, onSync: sync });

  // Auto-dismiss popups.
  useEffect(() => {
    if (!popups.length) return;
    const t = setTimeout(() => setPopups((p) => p.slice(1)), 9000);
    return () => clearTimeout(t);
  }, [popups]);

  function send(type: TapType) {
    setStatus(null);
    startTransition(async () => {
      const res = await sendTap({ type, token: crypto.randomUUID() });
      if (res.ok) {
        // Only now — after the database confirmed it — do we celebrate.
        setStatus({ kind: "ok", text: `Sent to ${otherName}. ${TAPS[type].icon}` });
        const id = Date.now();
        setFloaters((f) => [...f, { id, icon: TAPS[type].icon }]);
        setTimeout(() => setFloaters((f) => f.filter((x) => x.id !== id)), 2200);
        setTimeout(() => setHeartOpen(false), 1400);
      } else setStatus({ kind: "err", text: res.error });
    });
  }

  async function markAll() {
    const ids = items.filter((n) => !n.read_at).map((n) => n.id);
    if (!ids.length) return;
    setItems((cur) => cur.map((n) => (n.read_at ? n : { ...n, read_at: new Date().toISOString() })));
    const res = await markNotificationsRead(ids);
    if (!res.ok) sync();
  }
  async function openItem(n: NotificationRow) {
    setBellOpen(false);
    if (!n.read_at) {
      setItems((cur) => cur.map((x) => (x.id === n.id ? { ...x, read_at: new Date().toISOString() } : x)));
      await markNotificationsRead([n.id]);
    }
    router.push(notificationHref(n.notification_type, n.related_entity_id));
  }

  if (pathname === "/welcome") return null;

  return (
    <>
      <div className="fixed bottom-4 left-4 z-[60] flex items-end gap-2 pb-[env(safe-area-inset-bottom)]">
        {canSend && (
          <button type="button" onClick={() => { setHeartOpen((o) => !o); setBellOpen(false); setStatus(null); }}
            aria-label={`Send ${otherName} a little tap`} aria-expanded={heartOpen}
            className="glass grid h-12 w-12 place-items-center rounded-full text-xl shadow-lg transition hover:scale-105 focus-visible:outline focus-visible:outline-2 focus-visible:outline-rose">
            <motion.span animate={reduce ? undefined : { scale: [1, 1.15, 1] }} transition={{ repeat: Infinity, duration: 2.6, ease: "easeInOut" }}>❤️</motion.span>
          </button>
        )}
        <button type="button" onClick={() => { setBellOpen((o) => !o); setHeartOpen(false); }}
          aria-label={unread ? `Notifications, ${unread} unread` : "Notifications"} aria-expanded={bellOpen}
          className="glass relative grid h-12 w-12 place-items-center rounded-full text-blush shadow-lg transition hover:scale-105 focus-visible:outline focus-visible:outline-2 focus-visible:outline-rose">
          <Bell size={20} />
          {unread > 0 && <span className="absolute -right-0.5 -top-0.5 grid h-5 min-w-5 place-items-center rounded-full bg-rose px-1 text-[11px] font-semibold text-ink">{unread > 9 ? "9+" : unread}</span>}
        </button>
      </div>

      <AnimatePresence>
        {floaters.map((f) => (
          <motion.div key={f.id} aria-hidden initial={{ opacity: 0, y: 0, scale: 0.6 }} animate={reduce ? { opacity: 1 } : { opacity: [0, 1, 0], y: -220, scale: 1.8 }}
            transition={{ duration: 2 }} className="pointer-events-none fixed bottom-20 left-6 z-[70] text-4xl">{f.icon}</motion.div>
        ))}
      </AnimatePresence>

      <AnimatePresence>
        {heartOpen && (
          <motion.div role="dialog" aria-label="Send a little tap" initial={{ opacity: 0, y: 12 }} animate={{ opacity: 1, y: 0 }} exit={{ opacity: 0, y: 12 }}
            className="glass fixed bottom-20 left-4 z-[60] w-[min(20rem,calc(100vw-2rem))] rounded-2xl p-4 shadow-2xl">
            <p className="mb-3 font-serif text-lg text-cream">A little tap for {otherName}</p>
            <ul className="grid gap-2">
              {TAP_TYPES.map((t) => (
                <li key={t}>
                  <button type="button" disabled={pending} onClick={() => send(t)}
                    className="flex w-full items-center gap-3 rounded-xl border border-cream/10 px-3 py-2 text-left text-sm text-cream transition hover:border-rose/50 hover:bg-rose/10 disabled:opacity-50">
                    <span className="text-xl">{TAPS[t].icon}</span>{TAPS[t].label}
                  </button>
                </li>
              ))}
            </ul>
            <p role="status" aria-live="polite" className={`mt-3 min-h-5 text-sm ${status?.kind === "err" ? "text-rose" : "text-blush"}`}>{pending ? "Sending…" : status?.text}</p>
            <Link href="/taps" onClick={() => setHeartOpen(false)} className="text-xs text-mauve underline-offset-4 hover:underline">Little moments you thought of me →</Link>
          </motion.div>
        )}
        {bellOpen && (
          <motion.div role="dialog" aria-label="Notifications" initial={{ opacity: 0, y: 12 }} animate={{ opacity: 1, y: 0 }} exit={{ opacity: 0, y: 12 }}
            className="glass fixed bottom-20 left-4 z-[60] flex max-h-[70dvh] w-[min(24rem,calc(100vw-2rem))] flex-col rounded-2xl shadow-2xl">
            <div className="flex items-center justify-between border-b border-cream/10 px-4 py-3">
              <p className="font-serif text-lg text-cream">Notifications</p>
              <div className="flex items-center gap-3 text-xs text-mauve">
                <button type="button" onClick={markAll} disabled={!unread} className="hover:text-rose disabled:opacity-40">Mark all read</button>
                <Link href="/settings" onClick={() => setBellOpen(false)} className="hover:text-rose">Settings</Link>
                <button type="button" aria-label="Close" onClick={() => setBellOpen(false)}><X size={16} /></button>
              </div>
            </div>
            {items.length === 0 ? (
              <p className="px-4 py-8 text-center font-serif italic text-blush">Nothing yet — little things will land here.</p>
            ) : (
              <ul className="overflow-y-auto">
                {items.map((n) => (
                  <li key={n.id}>
                    <button type="button" onClick={() => openItem(n)} className={`flex w-full gap-3 px-4 py-3 text-left transition hover:bg-cream/5 ${n.read_at ? "opacity-70" : ""}`}>
                      <span className="text-xl" aria-hidden>{notificationIcon(n.notification_type)}</span>
                      <span className="min-w-0 flex-1">
                        <span className="flex items-baseline justify-between gap-2"><span className="truncate text-sm font-medium text-cream">{n.title}</span><span className="shrink-0 text-[11px] text-mauve">{timeAgo(n.created_at)}</span></span>
                        <span className="block text-sm text-blush/90">{n.message}</span>
                      </span>
                      {!n.read_at && <span aria-label="unread" className="mt-2 h-2 w-2 shrink-0 rounded-full bg-rose" />}
                    </button>
                  </li>
                ))}
              </ul>
            )}
          </motion.div>
        )}
      </AnimatePresence>

      <div className="pointer-events-none fixed inset-x-0 top-4 z-[80] flex flex-col items-center gap-2 px-4" aria-live="polite">
        <AnimatePresence>
          {popups.map((p) => (
            <motion.div key={p.id} initial={{ opacity: 0, y: -20, scale: 0.95 }} animate={{ opacity: 1, y: 0, scale: 1 }} exit={{ opacity: 0, y: -20 }}
              className="glass pointer-events-auto flex w-full max-w-sm items-start gap-3 rounded-2xl p-4 shadow-2xl">
              <motion.span className="text-3xl" animate={reduce ? undefined : { scale: [1, 1.25, 1] }} transition={{ repeat: 2, duration: 0.9 }}>{p.icon}</motion.span>
              <div className="min-w-0 flex-1">
                <p className="font-serif text-lg text-cream">{p.title}</p>
                <p className="text-sm text-blush">{p.message}</p>
                <div className="mt-2 flex gap-3 text-xs">
                  {canSend && p.type && <button type="button" className="text-rose hover:underline" onClick={() => { send(p.type!); setPopups((c) => c.filter((x) => x.id !== p.id)); }}>Send one back</button>}
                  <button type="button" className="text-mauve hover:text-cream" onClick={() => setPopups((c) => c.filter((x) => x.id !== p.id))}>Dismiss</button>
                </div>
              </div>
            </motion.div>
          ))}
        </AnimatePresence>
      </div>
    </>
  );
}
