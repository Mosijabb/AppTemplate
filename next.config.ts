import type { NextConfig } from "next";

import { API_CONTENT_SECURITY_POLICY } from "./src/lib/security/csp";

/**
 * Next.js configuration.
 *
 * Deliberately small. Baseline security headers for every response live
 * here; the HTML Content-Security-Policy is NOT here: it needs a per-request
 * nonce, so `src/proxy.ts` sets it (policy in `src/lib/security/csp.ts`).
 * JSON API responses get a locked-down `default-src 'none'` policy below.
 */
const nextConfig: NextConfig = {
  // Do not advertise the framework in an `X-Powered-By` header.
  poweredByHeader: false,
  async headers() {
    return [
      {
        source: "/:path*",
        headers: [
          // Prevent the app from being framed/embedded (clickjacking). If the
          // template is ever embedded in an iframe, replace with a per-route
          // `frame-ancestors` policy rather than removing this header.
          { key: "X-Frame-Options", value: "DENY" },
          { key: "X-Content-Type-Options", value: "nosniff" },
          // Isolate the browsing context from cross-origin popups/openers.
          { key: "Cross-Origin-Opener-Policy", value: "same-origin" },
          // Share only the origin on cross-origin requests so internal paths
          // and query strings do not leak to third parties.
          { key: "Referrer-Policy", value: "strict-origin-when-cross-origin" },
          // Disable permission features the template does not use.
          {
            key: "Permissions-Policy",
            value: "camera=(), microphone=(), geolocation=()",
          },
          // HSTS for this host only. `includeSubDomains` and `preload` are
          // deliberately NOT set: they bind every subdomain of the registrable
          // domain (and, for preload, browsers' built-in lists for months),
          // which is the domain owner's decision, not a template default.
          // Opt in per deployment once every subdomain serves HTTPS — see
          // SHIP_CHECKLIST.md ("HSTS").
          {
            key: "Strict-Transport-Security",
            value: "max-age=31536000",
          },
        ],
      },
      {
        // Do not let intermediaries cache API responses that carry request ids
        // or user data. Route handlers can still opt into their own headers.
        //
        // Scoped to `/api` on purpose: applying `no-store` to every path also
        // hits the content-hashed `/_next/static/*` JS, CSS and font files
        // (normally `immutable`) and prerendered pages, so browsers re-download
        // the whole bundle on every visit and pages are excluded from the
        // back/forward cache. Pages that render per-user data are dynamic and
        // already get Next's private, no-store default.
        source: "/api/:path*",
        headers: [
          { key: "Cache-Control", value: "no-store" },
          { key: "Content-Security-Policy", value: API_CONTENT_SECURITY_POLICY },
        ],
      },
    ];
  },
};

export default nextConfig;