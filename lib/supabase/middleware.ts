import { createServerClient } from "@supabase/ssr";
import { NextResponse, type NextRequest } from "next/server";
import { getSupabasePublicConfig, personForEmail, type PersonId } from "./config";

/**
 * Refresh the Supabase session cookie (if needed) and tell the middleware who,
 * if anyone, is signed in. `getUser()` asks Supabase to verify the token —
 * unlike reading the cookie, it can't be fooled by a forged value.
 */
export async function readSupabaseSession(
  request: NextRequest,
): Promise<{ response: NextResponse; person: PersonId | null }> {
  const config = getSupabasePublicConfig();
  let response = NextResponse.next({ request });
  if (!config) return { response, person: null };

  const supabase = createServerClient(config.url, config.anonKey, {
    cookies: {
      getAll: () => request.cookies.getAll(),
      setAll: (toSet) => {
        toSet.forEach(({ name, value }) => request.cookies.set(name, value));
        response = NextResponse.next({ request });
        toSet.forEach(({ name, value, options }) => response.cookies.set(name, value, options));
      },
    },
  });

  const { data } = await supabase.auth.getUser();
  // Authorised-account check: a valid Supabase user who is NOT one of the
  // two known e-mails is treated as signed out.
  return { response, person: personForEmail(data.user?.email) };
}
