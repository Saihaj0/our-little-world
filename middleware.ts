import { NextRequest, NextResponse } from "next/server";
import { verifySessionToken, SESSION_COOKIE } from "@/lib/auth/session";
import { isBackendConfigured } from "@/lib/supabase/config";
import { readSupabaseSession } from "@/lib/supabase/middleware";

/**
 * Server-side protection for every route.
 *
 * Any request without a valid, signed, unexpired session cookie is turned
 * away before the page (or its data) is ever rendered:
 *   - HTML navigations  → redirect to /welcome (the lock screen)
 *   - API / data routes → 401 JSON
 *
 * This runs in the Edge runtime, which is why lib/auth/session.ts uses the
 * Web Crypto API instead of node:crypto.
 */

const LOCK_PATH = "/welcome";

/** The login endpoint must be reachable without a session (it IS the gate). */
const PUBLIC_PATHS = new Set([
  // The service worker script is fetched by the browser without page cookies. It contains no secrets.
  "/sw.js",
  // Install metadata and icons: fetched by the browser without page cookies; they contain nothing private.
  "/manifest.webmanifest",
  "/icons/icon-192.png",
  "/icons/icon-512.png",
  "/icons/icon-maskable-512.png",
  "/api/auth/login",
  // Called by the hosting platform's scheduler; it checks its own secret.
  "/api/cron/release-letters",
]);

export async function middleware(request: NextRequest) {
  if (PUBLIC_PATHS.has(request.nextUrl.pathname)) {
    return NextResponse.next();
  }

  let valid: boolean;
  let passthrough: NextResponse | null = null;
  if (isBackendConfigured()) {
    // Two-account mode: the Supabase session decides (and is refreshed here).
    const { response, person } = await readSupabaseSession(request);
    valid = person !== null;
    passthrough = response;
  } else {
    // Original mode: the signed shared-password cookie.
    const token = request.cookies.get(SESSION_COOKIE)?.value;
    valid = await verifySessionToken(token);
  }

  if (valid) {
    // Already unlocked — but never let an authenticated browser sit on the
    // lock screen; send them home instead.
    if (request.nextUrl.pathname === LOCK_PATH) {
      return NextResponse.redirect(new URL("/", request.url));
    }
    return passthrough ?? NextResponse.next();
  }

  if (request.nextUrl.pathname === LOCK_PATH) {
    return NextResponse.next();
  }

  // Unauthenticated: API routes get 401, everything else goes to the lock.
  if (request.nextUrl.pathname.startsWith("/api/")) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }
  const redirectUrl = new URL(LOCK_PATH, request.url);
  return NextResponse.redirect(redirectUrl);
}

export const config = {
  // Guard everything except Next.js internals and static files.
  matcher: ["/((?!_next/static|_next/image|favicon.ico|.*\\.(?:svg|png|jpg|jpeg|gif|webp|ico|mp3|mp4|woff2?)$).*)"],
};
