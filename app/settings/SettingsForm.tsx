"use client";

import { useEffect, useState, useTransition } from "react";
import { PREF_CATEGORIES } from "@/lib/notifications";
import { removePushSubscription, savePreferences, savePushSubscription } from "@/lib/actions/settings";

type Prefs = Record<string, boolean>;

function urlBase64ToUint8Array(b64: string) {
  const pad = "=".repeat((4 - (b64.length % 4)) % 4);
  const raw = atob((b64 + pad).replace(/-/g, "+").replace(/_/g, "/"));
  return Uint8Array.from(raw, (c) => c.charCodeAt(0));
}
const bufToB64 = (b: ArrayBuffer | null) => (b ? btoa(String.fromCharCode(...new Uint8Array(b))) : "");

export default function SettingsForm({ prefs: initial, pushAvailable, vapidKey }: { prefs: Prefs; pushAvailable: boolean; vapidKey: string | null }) {
  const [prefs, setPrefs] = useState(initial);
  const [msg, setMsg] = useState<string | null>(null);
  const [pending, start] = useTransition();
  const [support, setSupport] = useState<"checking" | "yes" | "no" | "ios-needs-install">("checking");
  const [subscribed, setSubscribed] = useState(false);

  useEffect(() => {
    const ios = /iphone|ipad|ipod/i.test(navigator.userAgent);
    const standalone = window.matchMedia("(display-mode: standalone)").matches || (navigator as unknown as { standalone?: boolean }).standalone === true;
    const ok = "serviceWorker" in navigator && "PushManager" in window && "Notification" in window;
    if (!ok) setSupport(ios && !standalone ? "ios-needs-install" : "no");
    else setSupport("yes");
    if (ok) navigator.serviceWorker.getRegistration("/").then((r) => r?.pushManager.getSubscription()).then((s) => setSubscribed(!!s)).catch(() => undefined);
  }, []);

  function toggle(key: string, value: boolean) {
    const before = prefs;
    setPrefs({ ...prefs, [key]: value });
    start(async () => {
      const res = await savePreferences({ [key]: value });
      if (!res.ok) { setPrefs(before); setMsg(res.error); } else setMsg("Saved.");
    });
  }

  function enablePush() {
    start(async () => {
      try {
        if (!vapidKey) throw new Error("Notifications aren't set up yet.");
        const perm = await Notification.requestPermission();
        if (perm !== "granted") { setMsg("Notifications are blocked in this browser. You can allow them in the browser's site settings."); return; }
        const reg = await navigator.serviceWorker.register("/sw.js", { scope: "/" });
        await navigator.serviceWorker.ready;
        const sub = (await reg.pushManager.getSubscription()) ?? (await reg.pushManager.subscribe({ userVisibleOnly: true, applicationServerKey: urlBase64ToUint8Array(vapidKey) }));
        const res = await savePushSubscription({ endpoint: sub.endpoint, p256dh: bufToB64(sub.getKey("p256dh")), auth: bufToB64(sub.getKey("auth")), device: navigator.userAgent });
        if (!res.ok) { await sub.unsubscribe(); setMsg(res.error); return; }
        setSubscribed(true); setPrefs((p) => ({ ...p, push_enabled: true })); setMsg("Notifications are on for this device. 💗");
      } catch (e) { setMsg(e instanceof Error ? e.message : "Notifications couldn't be turned on."); }
    });
  }
  function disablePush() {
    start(async () => {
      const reg = await navigator.serviceWorker.getRegistration("/");
      const sub = await reg?.pushManager.getSubscription();
      if (sub) { await removePushSubscription(sub.endpoint); await sub.unsubscribe(); }
      setSubscribed(false); setPrefs((p) => ({ ...p, push_enabled: false })); setMsg("Notifications are off for this device.");
    });
  }

  return (
    <div className="space-y-8">
      <section className="glass rounded-2xl p-5">
        <h2 className="font-serif text-xl text-cream">What should reach you?</h2>
        <ul className="mt-4 divide-y divide-cream/10">
          {PREF_CATEGORIES.map((c) => (
            <li key={c.key} className="flex items-center justify-between gap-4 py-3">
              <label htmlFor={c.key} className="flex-1"><span className="block text-cream">{c.label}</span><span className="block text-sm text-mauve">{c.hint}</span></label>
              <input id={c.key} type="checkbox" role="switch" className="h-5 w-5 accent-rose" checked={!!prefs[c.key]} onChange={(e) => toggle(c.key, e.target.checked)} />
            </li>
          ))}
        </ul>
      </section>

      <section className="glass rounded-2xl p-5">
        <h2 className="font-serif text-xl text-cream">Notifications on this device</h2>
        {!pushAvailable ? (
          <p className="mt-3 text-sm text-mauve">Phone notifications haven&apos;t been set up on the server yet, so you&apos;ll see everything in the bell inside the site. (Setup steps are in the README.)</p>
        ) : support === "ios-needs-install" ? (
          <p className="mt-3 text-sm text-mauve">On iPhone, notifications only work once the site is added to your Home Screen: tap Share, then “Add to Home Screen”, and open it from there.</p>
        ) : support === "no" ? (
          <p className="mt-3 text-sm text-mauve">This browser doesn&apos;t support notifications. The bell inside the site still works.</p>
        ) : (
          <div className="mt-3">
            <p className="text-sm text-mauve">{subscribed ? "This device will get a little buzz when something arrives." : "Get a little buzz when something arrives, even when the site is closed."}</p>
            <button type="button" disabled={pending || support === "checking"} onClick={subscribed ? disablePush : enablePush}
              className="mt-4 rounded-full border border-rose/50 px-5 py-2 text-sm text-rose transition hover:bg-rose/10 disabled:opacity-50">
              {subscribed ? "Turn off on this device" : "Turn on notifications"}
            </button>
          </div>
        )}
      </section>
      <p role="status" aria-live="polite" className="min-h-5 text-center text-sm text-blush">{msg}</p>
    </div>
  );
}
