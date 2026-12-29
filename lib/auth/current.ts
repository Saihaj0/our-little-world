import "server-only";
import { cookies } from "next/headers";
import { verifySessionToken, SESSION_COOKIE } from "@/lib/auth/session";
import { isBackendConfigured, personForEmail, type PersonId } from "@/lib/supabase/config";
import { createSupabaseServerClient } from "@/lib/supabase/server";

export type CurrentUser =
  | { mode: "legacy" }
  | { mode: "supabase"; person: PersonId; userId: string };

/**
 * Who is looking at the site right now? Null means nobody (→ lock screen).
 *
 * - Backend configured  → the signed-in Supabase account (one of the two).
 * - Backend not set up  → the original shared-password cookie, unchanged.
 */
export async function getCurrentUser(): Promise<CurrentUser | null> {
  if (isBackendConfigured()) {
    const supabase = await createSupabaseServerClient();
    const { data } = await supabase.auth.getUser();
    const person = personForEmail(data.user?.email);
    if (!data.user || !person) return null;
    return { mode: "supabase", person, userId: data.user.id };
  }
  const token = (await cookies()).get(SESSION_COOKIE)?.value;
  return (await verifySessionToken(token)) ? { mode: "legacy" } : null;
}
