import type { Metadata } from "next";
import Link from "next/link";
import { notFound, redirect } from "next/navigation";
import { getCurrentUser } from "@/lib/auth/current";
import { getMemberContext } from "@/lib/server/context";
import { publicVapidKey, pushConfigured } from "@/lib/server/push";
import SettingsForm from "./SettingsForm";

export const metadata: Metadata = { title: "Settings" };
export const dynamic = "force-dynamic";

export default async function SettingsPage() {
  const me = await getCurrentUser();
  if (!me) redirect("/welcome");
  const ctx = await getMemberContext();
  if (!ctx) notFound();
  const { data } = await ctx.supabase.from("notification_preferences").select("*").eq("user_id", ctx.userId).maybeSingle();
  const prefs = {
    taps_enabled: data?.taps_enabled ?? true, letters_enabled: data?.letters_enabled ?? true, replies_enabled: data?.replies_enabled ?? true,
    sky_enabled: data?.sky_enabled ?? true, diary_enabled: data?.diary_enabled ?? true, restorations_enabled: data?.restorations_enabled ?? true, collectibles_enabled: data?.collectibles_enabled ?? true,
    push_enabled: data?.push_enabled ?? false,
  };
  return (
    <main className="mx-auto min-h-screen max-w-xl px-5 py-16 sm:py-24">
      <Link href="/" className="text-sm text-mauve transition hover:text-rose">← Back to our world</Link>
      <header className="mb-8 mt-8 text-center">
        <h1 className="font-serif text-4xl text-cream">Little settings</h1>
        <p className="mt-3 text-blush">Choose which little things reach you.</p>
      </header>
      <SettingsForm prefs={prefs} pushAvailable={pushConfigured()} vapidKey={publicVapidKey()} />
      <section className="glass mt-10 rounded-2xl p-5 text-sm text-mauve">
        <h2 className="font-serif text-lg text-cream">Keep it on your home screen</h2>
        <p className="mt-1">On a phone, open the browser menu and choose “Add to Home Screen” (on iPhone, use Share → Add to Home Screen). Notifications need it installed on iPhone. Nothing private is saved for offline use — you still need to be signed in and online.</p>
      </section>
    </main>
  );
}
