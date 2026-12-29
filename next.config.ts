import type { NextConfig } from "next";
import { buildCsp } from "./lib/csp";

/**
 * Security headers applied to every response.
 * The site is served over HTTPS in production; HSTS tells browsers to
 * enforce HTTPS from now on.
 */
const securityHeaders = [
  { key: "X-Content-Type-Options", value: "nosniff" },
  { key: "X-Frame-Options", value: "DENY" },
  { key: "Referrer-Policy", value: "strict-origin-when-cross-origin" },
  { key: "X-Permitted-Cross-Domain-Policies", value: "none" },
  {
    key: "Permissions-Policy",
    value: "camera=(), microphone=(), geolocation=(), payment=(), usb=()",
  },
  {
    key: "Strict-Transport-Security",
    value: "max-age=63072000; includeSubDomains",
  },
  {
    key: "Content-Security-Policy",
    value: buildCsp(process.env.NEXT_PUBLIC_SUPABASE_URL, process.env.NODE_ENV === "development"),
  },
];

const nextConfig: NextConfig = {
  reactStrictMode: true,
  poweredByHeader: false,
  // This folder lives inside a larger directory that contains other
  // lockfiles; pin the trace root to this project so builds are stable.
  outputFileTracingRoot: process.cwd(),
  images: {
    // Bundled placeholder art is SVG; replace with real photos (jpg/webp)
    // and this stays harmless thanks to the CSP sandbox below.
    dangerouslyAllowSVG: true,
    contentSecurityPolicy: "default-src 'self'; script-src 'none'; sandbox;",
  },
  async headers() {
    return [
      {
        source: "/:path*",
        headers: securityHeaders,
      },
    ];
  },
};

export default nextConfig;
