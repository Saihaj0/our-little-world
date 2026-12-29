/**
 * Backend configuration.
 *
 * The shared-world features (two accounts, monthsary letters, replies, …) run
 * on Supabase. Until the variables below are set, the site behaves EXACTLY as
 * it always has: one password, static content, no database. That keeps the
 * live site safe while the backend is being set up.
 *
 * Only NEXT_PUBLIC_* values may ever reach the browser. The service-role key
 * is read ONLY in server-only code (see lib/supabase/admin.ts).
 */

import { pickPublicKey } from "./keys";

export type PersonId = "saihaj" | "dumbo";

export const PEOPLE: Record<PersonId, { name: string; role: "owner" | "partner" }> = {
  saihaj: { name: "Saihaj", role: "owner" },
  dumbo: { name: "Dumbo", role: "partner" },
};

export function isPersonId(value: unknown): value is PersonId {
  return value === "saihaj" || value === "dumbo";
}

export interface SupabasePublicConfig {
  url: string;
  anonKey: string;
}

/** Public Supabase settings, or null when the backend isn't configured. */
export function getSupabasePublicConfig(): SupabasePublicConfig | null {
  const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
  // Literal names so Next.js can inline them into the browser bundle.
  const anonKey = pickPublicKey(process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY, process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY);
  if (!url || !anonKey) return null;
  return { url, anonKey };
}

/**
 * The two authorised accounts' e-mail addresses (server-side only).
 * There is no public registration: only these two addresses may sign in.
 */
export function getAuthorisedEmails(): Record<PersonId, string> | null {
  const saihaj = process.env.SAIHAJ_EMAIL?.trim().toLowerCase();
  const dumbo = process.env.DUMBO_EMAIL?.trim().toLowerCase();
  if (!saihaj || !dumbo || saihaj === dumbo) return null;
  return { saihaj, dumbo };
}

/** True when Supabase and both account e-mails are configured. */
export function isBackendConfigured(): boolean {
  return getSupabasePublicConfig() !== null && getAuthorisedEmails() !== null;
}

/** Which person an e-mail belongs to, or null if it isn't one of the two. */
export function personForEmail(email: string | undefined | null): PersonId | null {
  const emails = getAuthorisedEmails();
  if (!emails || !email) return null;
  const normalised = email.trim().toLowerCase();
  if (normalised === emails.saihaj) return "saihaj";
  if (normalised === emails.dumbo) return "dumbo";
  return null;
}
