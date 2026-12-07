/**
 * Content-Security-Policy for HTML documents.
 *
 * Strict, nonce-based script policy: `script-src 'nonce-…' 'strict-dynamic'`
 * with no `'unsafe-inline'`. An injected `<script>` (or inline event handler)
 * does not run unless it carries the per-request nonce, which an attacker
 * cannot predict. `'strict-dynamic'` lets the nonce'd Next.js bootstrap load
 * its own chunks; `'self'` is a fallback for CSP2-only browsers.
 *
 * The nonce is generated per request in `src/proxy.ts`; Next.js reads it from
 * the request's CSP header and applies it to its own scripts, and the root
 * layout passes it to `next-themes` for its no-flash inline script. Because a
 * nonce must be unique per response, every HTML page renders dynamically
 * (see DECISIONS.md for the measured trade-off).
 *
 * Styles keep `'unsafe-inline'`: Radix/Sonner set inline `style` attributes
 * and inject `<style>` at runtime. Style injection cannot execute script, so
 * this is the accepted residual risk (documented in README "Security notes").
 *
 * To allow a third-party origin (analytics, CDN, Sentry…), extend the
 * relevant directive here — scripts loaded by a nonce'd script are already
 * trusted through `'strict-dynamic'`; `connect-src` needs explicit origins.
 */
export interface CspOptions {
  nonce: string;
  /** Development needs `'unsafe-eval'` (React debugging) and HMR websockets. */
  isDev: boolean;
}

export function buildContentSecurityPolicy({ nonce, isDev }: CspOptions): string {
  return [
    "default-src 'self'",
    `script-src 'self' 'nonce-${nonce}' 'strict-dynamic'${isDev ? " 'unsafe-eval'" : ""}`,
    "style-src 'self' 'unsafe-inline'",
    "img-src 'self' data: blob: https:",
    "font-src 'self' data:",
    `connect-src 'self'${isDev ? " ws: wss:" : ""}`,
    "object-src 'none'",
    "base-uri 'self'",
    "form-action 'self'",
    "frame-ancestors 'none'",
  ].join("; ");
}

/** Policy for non-HTML responses (JSON APIs): nothing may load or frame them. */
export const API_CONTENT_SECURITY_POLICY = "default-src 'none'; frame-ancestors 'none'";

/** 128-bit random nonce, base64. Uses Web Crypto so it runs in any runtime. */
export function createNonce(): string {
  const bytes = crypto.getRandomValues(new Uint8Array(16));
  let binary = "";
  for (const byte of bytes) {
    binary += String.fromCharCode(byte);
  }
  return btoa(binary);
}
