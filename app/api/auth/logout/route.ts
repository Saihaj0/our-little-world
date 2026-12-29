import { NextResponse } from "next/server";
import { SESSION_COOKIE } from "@/lib/auth/session";
import { isBackendConfigured } from "@/lib/supabase/config";
import { createSupabaseServerClient } from "@/lib/supabase/server";

export const runtime = "nodejs";

/** End the session. Safe to call even without one. */
export async function POST(): Promise<NextResponse> {
  if (isBackendConfigured()) {
    try {
      const supabase = await createSupabaseServerClient();
      // scope "local": signs out this device only, and clears its cookies.
      await supabase.auth.signOut({ scope: "local" });
    } catch {
      // Fall through — we still clear the legacy cookie below.
    }
  }

  const response = NextResponse.json({ ok: true });
  response.cookies.set(SESSION_COOKIE, "", {
    httpOnly: true,
    secure: process.env.NODE_ENV === "production",
    sameSite: "lax",
    path: "/",
    maxAge: 0, // expire immediately
  });
  return response;
}
