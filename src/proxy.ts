import { NextResponse, type NextRequest } from "next/server";

import { buildContentSecurityPolicy, createNonce } from "@/lib/security/csp";

/**
 * Proxy (Next 16's middleware): per-request CSP nonce for HTML documents.
 *
 * 1. Generate a fresh nonce.
 * 2. Put the policy on the *request* headers — Next.js extracts the nonce
 *    from it while rendering and stamps it on its own `<script>` tags — and
 *    expose it as `x-nonce` for the root layout (next-themes' inline script).
 * 3. Send the same policy on the response.
 *
 * Static assets, API routes and router prefetches are skipped (they are not
 * HTML documents; `/api/*` gets a locked-down policy from `next.config.ts`).
 */
export function proxy(request: NextRequest): NextResponse {
  const nonce = createNonce();
  const policy = buildContentSecurityPolicy({
    nonce,
    isDev: process.env.NODE_ENV !== "production",
  });

  const requestHeaders = new Headers(request.headers);
  requestHeaders.set("x-nonce", nonce);
  requestHeaders.set("Content-Security-Policy", policy);

  const response = NextResponse.next({ request: { headers: requestHeaders } });
  response.headers.set("Content-Security-Policy", policy);
  return response;
}

export const config = {
  matcher: [
    {
      source: "/((?!api|_next/static|_next/image|favicon.ico|manifest.webmanifest|robots.txt|sitemap.xml).*)",
      missing: [
        { type: "header", key: "next-router-prefetch" },
        { type: "header", key: "purpose", value: "prefetch" },
      ],
    },
  ],
};
