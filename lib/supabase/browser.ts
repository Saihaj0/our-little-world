"use client";

import { createBrowserClient } from "@supabase/ssr";
import { pickPublicKey } from "./keys";
import type { SupabaseClient } from "@supabase/supabase-js";

let cached: SupabaseClient | null = null;

/** Browser Supabase client (publishable/anon key + the signed-in user's own session).
 *  Row Level Security applies to everything it does, including realtime. */
export function getBrowserSupabase(): SupabaseClient | null {
  const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
  // Literal names so Next.js can inline them into the browser bundle. Secret keys are refused.
  const key = pickPublicKey(process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY, process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY);
  if (!url || !key) return null;
  cached ??= createBrowserClient(url, key);
  return cached;
}
