import { getCurrentUser } from "@/lib/auth/current";
import { getMemberContext } from "@/lib/server/context";
import { SharedWorldProvider } from "./SharedWorldProvider";
import ChromeClient from "./ChromeClient";

/**
 * Mounted once in the root layout. Renders nothing at all unless the two-account
 * backend is configured AND a real account is signed in — so the original site
 * (and the lock screen) are completely untouched.
 */
export default async function SharedChrome() {
  const me = await getCurrentUser();
  if (!me || me.mode !== "supabase") return null;
  const ctx = await getMemberContext();
  if (!ctx) return null;
  const { data } = await ctx.supabase
    .from("notifications")
    .select("id, title, message, notification_type, related_entity_type, related_entity_id, read_at, created_at")
    .eq("recipient_id", ctx.userId)
    .order("created_at", { ascending: false })
    .limit(30);
  const otherName = ctx.person === "saihaj" ? "Dumbo" : "Saihaj";
  return (
    <SharedWorldProvider enabled person={ctx.person}>
      <ChromeClient userId={ctx.userId} otherName={otherName} canSend={!!ctx.otherUserId} initial={data ?? []} />
    </SharedWorldProvider>
  );
}
