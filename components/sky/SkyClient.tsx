"use client";

import { useCallback, useEffect, useMemo, useRef, useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { AnimatePresence, motion } from "framer-motion";
import MediaGallery from "@/components/media/MediaGallery";
import MediaPicker from "@/components/media/MediaPicker";
import SkyScene from "@/components/sky/SkyScene";
import { cancelSkyInvitation, clearLocation, deleteWish, inviteToSky, joinSkySession, makeWish, respondToSky, saveLocation, setWishFulfilled } from "@/lib/actions/sky";
import { useRealtimeTable } from "@/lib/client/realtime";
import { uploadPending, type PendingMedia } from "@/lib/client/upload";
import { CITY_SUGGESTIONS, describeDistance, localTime, secondsUntil, sessionIsLive } from "@/lib/sky";
import type { InvitationView, PersonPlace, SessionView, WishView } from "@/lib/server/sky";
import type { PersonId } from "@/lib/supabase/config";

const dateOf = (iso: string) => new Date(iso).toLocaleDateString("en-IN", { day: "numeric", month: "long", year: "numeric", timeZone: "Asia/Kolkata" });

interface Props {
  me: PersonId;
  places: Partial<Record<PersonId, PersonPlace>>;
  wishes: WishView[];
  invitations: InvitationView[];
  session: SessionView | null;
  serverNow: number;
  partnerJoined: boolean;
}

export default function SkyClient({ me, places, wishes, invitations, session, serverNow, partnerJoined }: Props) {
  const router = useRouter();
  const [now, setNow] = useState(serverNow);
  const [pending, start] = useTransition();
  const [msg, setMsg] = useState<string | null>(null);
  const [openWish, setOpenWish] = useState<string | null>(null);
  const [dismissed, setDismissed] = useState<string | null>(null);
  const [burst, setBurst] = useState(0);
  const [playedFor, setPlayedFor] = useState<string | null>(null);
  const joinedRef = useRef<Set<string>>(new Set());

  const other: PersonId = me === "saihaj" ? "dumbo" : "saihaj";
  const myPlace = places[me], theirPlace = places[other];
  const otherName = theirPlace?.name ?? (other === "dumbo" ? "Dumbo" : "Saihaj");

  useEffect(() => { const t = setInterval(() => setNow(Date.now()), 15_000); setNow(Date.now()); return () => clearInterval(t); }, []);
  const sync = useCallback(() => router.refresh(), [router]);
  useRealtimeTable({ channel: "sky-invitations", table: "sky_invitations", onSync: sync });
  useRealtimeTable({ channel: "sky-sessions", table: "sky_sessions", onSync: sync });
  useRealtimeTable({ channel: "sky-joins", table: "sky_session_joins", onSync: sync });
  useRealtimeTable({ channel: "sky-wishes", table: "wishes", onSync: sync });

  const activeInv = invitations.find((i) => i.status === "pending" && new Date(i.expiresAt).getTime() > now) ?? null;
  const lastDeclined = invitations[0]?.mine && invitations[0].status === "declined" && now - new Date(invitations[0].createdAt).getTime() < 30 * 60_000;
  const live = !!session && sessionIsLive(session, now) && dismissed !== session.id;

  // Arrive in the shared sky once per session; the database marks it complete when both of you have.
  useEffect(() => {
    if (!live || !session || joinedRef.current.has(session.id)) return;
    joinedRef.current.add(session.id);
    void joinSkySession(session.id).then((r) => { if (r.ok && r.bothHere) { setBurst((b) => b + 1); setPlayedFor(session.id); } });
  }, [live, session]);
  // ...and when the other person arrives later (we learn about it through realtime), play it here too.
  useEffect(() => {
    if (session?.completedAt && playedFor !== session.id && live) { setPlayedFor(session.id); setBurst((b) => b + 1); }
  }, [session?.completedAt, session?.id, playedFor, live]);

  const run = (fn: () => Promise<{ ok: boolean; error?: string }>) => start(async () => { const r = await fn(); setMsg(r.ok ? null : r.error ?? "That didn't work."); router.refresh(); });

  const sceneSides = useMemo(() => ({
    saihaj: { timezone: places.saihaj?.timezone ?? "Asia/Kolkata", label: places.saihaj?.city ?? "Saihaj" },
    dumbo: { timezone: places.dumbo?.timezone ?? "Asia/Kolkata", label: places.dumbo?.city ?? "Dumbo" },
  }), [places]);
  const coords = (p?: PersonPlace) => (p && p.lat != null && p.lng != null ? { lat: p.lat, lng: p.lng } : null);
  const distance = describeDistance(coords(myPlace), coords(theirPlace));
  const selected = wishes.find((w) => w.id === openWish) ?? null;

  return (
    <div className="space-y-12">
      <SkyScene saihaj={sceneSides.saihaj} dumbo={sceneSides.dumbo} now={now} shared={live && !!session?.completedAt} burstKey={burst}
        wishes={wishes.map((w) => ({ id: w.id, label: w.content.slice(0, 60), fulfilled: !!w.fulfilledAt }))} onWish={setOpenWish} />

      {/* Places, local time, approximate distance */}
      <section aria-label="Where we are" className="grid gap-4 text-center sm:grid-cols-3">
        <PlaceCard place={places.saihaj} fallback="Saihaj" now={now} className="order-1" />
        <div className="order-3 flex items-center justify-center rounded-2xl p-4 text-blush sm:order-2">
          {distance ? <p className="font-serif text-lg italic">{distance}</p> : <p className="text-sm text-mauve">Add both cities (with optional coordinates) to see how far apart we are — approximately.</p>}
        </div>
        <PlaceCard place={places.dumbo} fallback="Dumbo" now={now} className="order-2 sm:order-3" />
      </section>

      {/* Look at the sky with me */}
      <section aria-label="Look at the sky together" className="mx-auto max-w-xl text-center">
        <AnimatePresence mode="wait">
          {live && session ? (
            <motion.div key="live" initial={{ opacity: 0, y: 8 }} animate={{ opacity: 1, y: 0 }} exit={{ opacity: 0 }} className="glass rounded-2xl p-6">
              {session.completedAt ? (
                <p className="font-serif text-2xl italic text-cream">Even from different places, we&apos;re sharing this little moment together.</p>
              ) : (
                <p className="font-serif text-xl italic text-blush">Waiting for {otherName} to arrive under the same sky… 🌙</p>
              )}
              <button type="button" onClick={() => setDismissed(session.id)} className="mt-4 text-sm text-mauve underline underline-offset-4 hover:text-cream">Close the shared sky</button>
            </motion.div>
          ) : activeInv && !activeInv.mine ? (
            <motion.div key="incoming" initial={{ opacity: 0, y: 8 }} animate={{ opacity: 1, y: 0 }} exit={{ opacity: 0 }} className="glass rounded-2xl p-6">
              <p className="font-serif text-2xl text-cream">{otherName} wants to look at the sky with you. 🌙</p>
              <p className="mt-1 text-sm text-mauve">No rush — it will drift away on its own if the moment passes.</p>
              <div className="mt-4 flex justify-center gap-3">
                <button type="button" disabled={pending} onClick={() => run(() => respondToSky(activeInv.id, true))} className="rounded-full bg-rose px-6 py-2 text-ink transition hover:brightness-110 disabled:opacity-50">Look together</button>
                <button type="button" disabled={pending} onClick={() => run(() => respondToSky(activeInv.id, false))} className="rounded-full border border-cream/25 px-6 py-2 text-cream transition hover:bg-cream/10 disabled:opacity-50">Not right now</button>
              </div>
            </motion.div>
          ) : activeInv?.mine ? (
            <motion.div key="waiting" initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }} className="glass rounded-2xl p-6">
              <p className="font-serif text-xl italic text-blush">We let {otherName} know. Waiting under the same sky… ✨</p>
              <p className="mt-1 text-sm text-mauve">No pressure — this invitation fades after about {Math.max(1, Math.round(secondsUntil(activeInv.expiresAt, now) / 60))} more minutes.</p>
              <button type="button" disabled={pending} onClick={() => run(() => cancelSkyInvitation(activeInv.id))} className="mt-3 text-sm text-mauve underline underline-offset-4 hover:text-cream">Never mind</button>
            </motion.div>
          ) : (
            <motion.div key="idle" initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }}>
              <button type="button" disabled={pending || !partnerJoined} onClick={() => run(() => inviteToSky().then((r) => r))}
                className="rounded-full bg-gradient-to-r from-rose to-blush px-8 py-3.5 font-serif text-xl text-ink shadow-lg transition hover:scale-[1.03] disabled:opacity-50">
                Look at the sky with me 🌙
              </button>
              {lastDeclined && <p className="mt-3 text-sm text-mauve">Maybe another night. 💛</p>}
            </motion.div>
          )}
        </AnimatePresence>
        <p role="status" aria-live="polite" className="mt-3 min-h-5 text-sm text-rose">{msg}</p>
      </section>

      <WishSection wishes={wishes} onOpen={setOpenWish} partnerJoined={partnerJoined} />
      <LocationSection mine={myPlace} />

      <AnimatePresence>
        {selected && <WishDialog wish={selected} myName={myPlace?.name ?? ""} onClose={() => setOpenWish(null)} />}
      </AnimatePresence>
    </div>
  );
}

function PlaceCard({ place, fallback, now, className }: { place?: PersonPlace; fallback: string; now: number; className: string }) {
  const t = place ? localTime(place.timezone, new Date(now)) : null;
  return (
    <div className={`glass rounded-2xl p-4 ${className}`}>
      <p className="font-hand text-2xl text-cream">{place?.name ?? fallback}</p>
      <p className="text-blush">{place?.city ?? <span className="text-mauve">City not shared</span>}</p>
      {t && <p className="mt-1 text-sm text-mauve">{t.weekday}, {t.date} · {t.time}</p>}
    </div>
  );
}

function WishSection({ wishes, onOpen, partnerJoined }: { wishes: WishView[]; onOpen: (id: string) => void; partnerJoined: boolean }) {
  const router = useRouter();
  const [text, setText] = useState("");
  const [media, setMedia] = useState<PendingMedia[]>([]);
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState<string | null>(null);
  const token = useRef(crypto.randomUUID());
  const wishId = useRef<string | null>(null);
  const updateMedia = (id: string, patch: Partial<PendingMedia>) => setMedia((m) => m.map((x) => (x.id === id ? { ...x, ...patch } : x)));

  async function submit() {
    if (busy || !text.trim()) return;
    setBusy(true); setMessage(null);
    try {
      if (!wishId.current) {
        const r = await makeWish({ content: text, clientToken: token.current });
        if (!r.ok) { setMessage(r.error); return; }
        wishId.current = r.wishId;
      }
      if (media.length && !(await uploadPending(media, { column: "wish_id", id: wishId.current }, updateMedia))) {
        setMessage("Your wish is in the sky, but its photo couldn't be uploaded. Would you like to try again?"); return;
      }
      setText(""); setMedia([]); wishId.current = null; token.current = crypto.randomUUID();
      setMessage("A new star joined the sky. ⭐");
      router.refresh();
    } finally { setBusy(false); }
  }

  return (
    <section aria-label="Wish upon a star" className="mx-auto max-w-2xl">
      <h2 className="text-center font-serif text-3xl text-cream">Wish upon a star</h2>
      <p className="mt-2 text-center text-blush">Something we want to do together, a place we dream about, a little wish for each other.</p>
      <div className="glass mt-6 rounded-2xl p-5">
        <label htmlFor="wish-text" className="sr-only">Your wish</label>
        <textarea id="wish-text" value={text} onChange={(e) => setText(e.target.value.slice(0, 500))} rows={3} disabled={busy || !partnerJoined}
          placeholder="I wish…" className="w-full resize-y bg-transparent font-hand text-2xl text-cream placeholder:text-mauve focus:outline-none" />
        <div className="mt-2"><MediaPicker items={media} onChange={setMedia} allow={["image"]} tone="night" disabled={busy} /></div>
        <div className="mt-3 flex items-center justify-between gap-3">
          <p role="status" aria-live="polite" className="min-h-5 flex-1 text-sm text-blush">{busy ? "Sending your wish into the sky…" : message}</p>
          <button type="button" onClick={submit} disabled={busy || !text.trim()} className="rounded-full border border-rose/60 px-5 py-2 text-sm text-rose transition hover:bg-rose/10 disabled:opacity-40">Make a wish ✦</button>
        </div>
      </div>

      {wishes.length === 0 ? (
        <p className="mt-8 text-center font-serif text-xl italic text-blush">Our sky is waiting for its first little wish.</p>
      ) : (
        <ul className="mt-8 grid gap-3 sm:grid-cols-2">
          {[...wishes].reverse().map((w) => (
            <li key={w.id}>
              <button type="button" onClick={() => onOpen(w.id)} className="glass flex h-full w-full items-start gap-3 rounded-xl p-4 text-left transition hover:bg-cream/5">
                <span aria-hidden className={`text-xl ${w.fulfilledAt ? "text-[#ffd36a]" : "text-cream/80"}`}>{w.fulfilledAt ? "★" : "✦"}</span>
                <span className="min-w-0"><span className="block text-cream line-clamp-3">{w.content}</span><span className="mt-1 block text-xs text-mauve">{w.authorName} · {dateOf(w.createdAt)}{w.fulfilledAt ? " · came true ✨" : ""}</span></span>
              </button>
            </li>
          ))}
        </ul>
      )}
    </section>
  );
}

function WishDialog({ wish, myName, onClose }: { wish: WishView; myName: string; onClose: () => void }) {
  const router = useRouter();
  const [pending, start] = useTransition();
  const [note, setNote] = useState<string | null>(null);
  useEffect(() => { const k = (e: KeyboardEvent) => e.key === "Escape" && onClose(); window.addEventListener("keydown", k); return () => window.removeEventListener("keydown", k); }, [onClose]);
  const run = (fn: () => Promise<{ ok: boolean; error?: string }>, closeAfter = false) =>
    start(async () => { const r = await fn(); if (!r.ok) setNote(r.error ?? "That didn't work."); else { router.refresh(); if (closeAfter) onClose(); } });
  const canUndo = !!wish.fulfilledAt && wish.fulfilledByName === myName;

  return (
    <motion.div initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }} className="fixed inset-0 z-[90] grid place-items-center bg-black/70 p-4" onClick={onClose}>
      <motion.div role="dialog" aria-modal="true" aria-label="A wish" initial={{ scale: 0.92, y: 12 }} animate={{ scale: 1, y: 0 }} exit={{ scale: 0.95 }}
        onClick={(e) => e.stopPropagation()} className={`stationery w-full max-w-md rounded-sm p-6 ${wish.fulfilledAt ? "ring-2 ring-[#ffd36a]" : ""}`}>
        <p className="text-xs uppercase tracking-[0.3em] text-burgundy/60">{wish.fulfilledAt ? "A wish that came true ★" : "A wish ✦"}</p>
        <p className="mt-3 whitespace-pre-line font-hand text-3xl leading-[38px] text-burgundy">{wish.content}</p>
        {wish.photo && <MediaGallery items={[wish.photo]} />}
        <p className="mt-4 font-hand text-xl text-burgundy">— {wish.authorName}, {dateOf(wish.createdAt)}</p>
        {wish.fulfilledAt && <p className="mt-1 text-sm text-burgundy/70">Came true on {dateOf(wish.fulfilledAt)}{wish.fulfilledByName ? `, marked by ${wish.fulfilledByName}` : ""}.</p>}
        <div className="mt-5 flex flex-wrap items-center gap-3 text-sm">
          {!wish.fulfilledAt && <button type="button" disabled={pending} onClick={() => run(() => setWishFulfilled(wish.id, true))} className="rounded-full bg-burgundy px-4 py-2 text-cream disabled:opacity-50">It came true ✨</button>}
          {canUndo && <button type="button" disabled={pending} onClick={() => run(() => setWishFulfilled(wish.id, false))} className="underline">Undo — not yet</button>}
          {wish.mine && <button type="button" disabled={pending} onClick={() => confirm("Remove this wish and its star? This can't be undone.") && run(() => deleteWish(wish.id), true)} className="underline">Remove</button>}
          <button type="button" onClick={onClose} className="ml-auto text-burgundy/70 underline">Close</button>
        </div>
        <p role="status" aria-live="polite" className="mt-2 min-h-4 text-xs text-burgundy/70">{note}</p>
      </motion.div>
    </motion.div>
  );
}

function LocationSection({ mine }: { mine?: PersonPlace }) {
  const router = useRouter();
  const [city, setCity] = useState(mine?.city ?? "");
  const [tz, setTz] = useState(mine?.timezone ?? "Asia/Kolkata");
  const [lat, setLat] = useState(mine?.lat != null ? String(mine.lat) : "");
  const [lng, setLng] = useState(mine?.lng != null ? String(mine.lng) : "");
  const [msg, setMsg] = useState<string | null>(null);
  const [pending, start] = useTransition();
  const zones = useMemo(() => { try { return (Intl as unknown as { supportedValuesOf: (k: string) => string[] }).supportedValuesOf("timeZone"); } catch { return ["Asia/Kolkata"]; } }, []);

  function onCity(v: string) {
    setCity(v);
    const hit = CITY_SUGGESTIONS.find((c) => c.name.toLowerCase() === v.trim().toLowerCase());
    if (hit) { setTz(hit.tz); setLat(String(hit.lat)); setLng(String(hit.lng)); }
  }
  function save() {
    start(async () => {
      const la = lat.trim() === "" ? null : Number(lat), ln = lng.trim() === "" ? null : Number(lng);
      const r = await saveLocation({ city, timezone: tz, lat: la, lng: ln });
      setMsg(r.ok ? "Saved. 🌍" : r.error); if (r.ok) router.refresh();
    });
  }
  function stop() {
    start(async () => { const r = await clearLocation(); if (r.ok) { setCity(""); setLat(""); setLng(""); setMsg("You're no longer sharing a city."); router.refresh(); } else setMsg(r.error); });
  }

  const input = "w-full rounded-lg border border-cream/15 bg-transparent px-3 py-2 text-cream placeholder:text-mauve focus:border-rose focus:outline-none";
  return (
    <details className="glass mx-auto max-w-xl rounded-2xl p-5" open={!mine?.city}>
      <summary className="cursor-pointer font-serif text-xl text-cream">Where I am right now</summary>
      <p className="mt-3 text-sm text-mauve">Totally optional, and only what you type — nothing is tracked, there&apos;s no GPS, and no exact address is ever shown. You can stop sharing any time.</p>
      <div className="mt-4 grid gap-3">
        <label className="text-sm text-blush">City
          <input className={input} list="city-list" value={city} onChange={(e) => onCity(e.target.value)} maxLength={80} placeholder="e.g. Mumbai" />
          <datalist id="city-list">{CITY_SUGGESTIONS.map((c) => <option key={c.name} value={c.name} />)}</datalist>
        </label>
        <label className="text-sm text-blush">Time zone
          <select className={input} value={tz} onChange={(e) => setTz(e.target.value)}>{zones.map((z) => <option key={z} value={z} className="text-ink">{z}</option>)}</select>
        </label>
        <button type="button" className="justify-self-start text-sm text-rose underline underline-offset-4" onClick={() => setTz(Intl.DateTimeFormat().resolvedOptions().timeZone)}>Use this device&apos;s time zone</button>
        <div className="grid grid-cols-2 gap-3">
          <label className="text-sm text-blush">Latitude (optional)<input className={input} inputMode="decimal" value={lat} onChange={(e) => setLat(e.target.value)} placeholder="19.08" /></label>
          <label className="text-sm text-blush">Longitude (optional)<input className={input} inputMode="decimal" value={lng} onChange={(e) => setLng(e.target.value)} placeholder="72.88" /></label>
        </div>
        <p className="text-xs text-mauve">Coordinates are saved rounded to about a kilometre and are used only to estimate the distance between our cities.</p>
        <div className="flex flex-wrap items-center gap-4">
          <button type="button" disabled={pending} onClick={save} className="rounded-full border border-rose/60 px-5 py-2 text-sm text-rose hover:bg-rose/10 disabled:opacity-50">Save</button>
          {mine?.city && <button type="button" disabled={pending} onClick={stop} className="text-sm text-mauve underline underline-offset-4 hover:text-cream">Stop sharing my city</button>}
          <p role="status" aria-live="polite" className="text-sm text-blush">{msg}</p>
        </div>
      </div>
    </details>
  );
}
