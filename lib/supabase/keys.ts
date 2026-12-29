/**
 * Supabase API key handling (pure, no secrets, no environment access).
 *
 * Supabase now issues "publishable" (sb_publishable_…) and "secret" (sb_secret_…)
 * keys; the older "anon" and "service_role" JWT keys still work. The app accepts
 * both, preferring the new ones. A key that is clearly a SECRET can never be
 * used as the public (browser) key.
 */

/** Pick the browser-safe key: publishable first, then legacy anon. Refuses anything that looks like a secret. */
export function pickPublicKey(publishable: string | undefined, anon: string | undefined): string | null {
  const key = (publishable?.trim() || anon?.trim() || "") || null;
  if (!key) return null;
  if (looksSecret(key)) return null;
  return key;
}

/** Pick the server-only key: secret first, then legacy service_role. */
export function pickSecretKey(secret: string | undefined, serviceRole: string | undefined): string | null {
  return (secret?.trim() || serviceRole?.trim() || "") || null;
}

/** True for new-style secret keys and for legacy JWTs whose role claim is service_role. */
export function looksSecret(key: string): boolean {
  if (key.startsWith("sb_secret_")) return true;
  const parts = key.split(".");
  if (parts.length === 3) {
    try {
      const claims = JSON.parse(Buffer.from(parts[1].replace(/-/g, "+").replace(/_/g, "/"), "base64").toString("utf8"));
      return claims?.role === "service_role";
    } catch {
      return false;
    }
  }
  return false;
}
