/**
 * Content-Security-Policy builder.
 *
 * With no backend configured the policy is exactly the original strict one
 * (everything from 'self'). Once a Supabase project is configured, ONLY that one
 * project's origin is added — for API calls and uploads (connect-src), realtime
 * (wss), and signed photos, audio and video (img-src, media-src).
 */
export function supabaseOrigin(raw: string | undefined): { http: string; ws: string } | null {
  if (!raw) return null;
  try {
    const u = new URL(raw);
    const local = u.hostname === "localhost" || u.hostname === "127.0.0.1";
    if (u.protocol !== "https:" && !(u.protocol === "http:" && local)) return null;
    return { http: u.origin, ws: `${u.protocol === "https:" ? "wss" : "ws"}://${u.host}` };
  } catch {
    return null;
  }
}

export function buildCsp(supabaseUrl: string | undefined, dev: boolean): string {
  const sb = supabaseOrigin(supabaseUrl);
  const extra = (...v: (string | undefined)[]) => v.filter(Boolean).join(" ");
  return [
    "default-src 'self'",
    `script-src 'self' 'unsafe-inline'${dev ? " 'unsafe-eval'" : ""}`,
    "style-src 'self' 'unsafe-inline' https://fonts.googleapis.com",
    "font-src 'self' https://fonts.gstatic.com",
    `img-src ${extra("'self' data: blob:", sb?.http)}`,
    `media-src ${extra("'self' blob:", sb?.http)}`,
    `connect-src ${extra("'self'", sb?.http, sb?.ws)}`,
    "frame-ancestors 'none'",
    "base-uri 'self'",
    "form-action 'self'",
  ].join("; ");
}
