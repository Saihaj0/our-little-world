import "server-only";
import { createClient } from "@supabase/supabase-js";
import { pickSecretKey } from "./keys";
import { getSupabasePublicConfig } from "./config";

/**
 * Service-role client: BYPASSES Row Level Security. Server-only, and used for
 * nothing except the scheduled release job. Never import it from a page,
 * component or user-facing action.
 */
export function createSupabaseAdminClient() {
  const config = getSupabasePublicConfig();
  const key = pickSecretKey(process.env.SUPABASE_SECRET_KEY, process.env.SUPABASE_SERVICE_ROLE_KEY);
  if (!config || !key) throw new Error("Supabase service role is not configured.");
  return createClient(config.url, key, { auth: { persistSession: false, autoRefreshToken: false } });
}
