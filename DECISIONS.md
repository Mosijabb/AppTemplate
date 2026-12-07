# DECISIONS.md

Decision log for the template. Each entry gives the decision, why it was made,
and what a fork can change. Newest first.

---

## D-11 · Zod stays "classic" on the client (not `zod/mini`)

**Measured** (production build, `/workflow`, the page with the most client-side
validation): the page loads 16 JS chunks, **303 KB gzip** in total. Bundling the
page's exact schemas plus `@hookform/resolvers/zod` on their own:

| Variant | Raw | Gzip |
| --- | --- | --- |
| `zod` (classic) | 87.1 KB | 23.8 KB |
| `zod/mini` | 19.7 KB | 6.5 KB |

Switching would save about **17 KB gzip, 5.7 % of the page's JS**. React and
Next account for most of the rest.

**Decision:** keep classic Zod. The same `z.object(...).min(...)` API is used
by server routes, env validation and client forms, so one schema style serves
the whole codebase. That consistency is worth more in a template than 17 KB on
form pages, and no performance budget is exceeded. Forks with a strict JS
budget can move their client-only schemas to `zod/mini` (the ESLint rule
below also covers `zod/mini`, so it has to go through
`src/lib/validation/zod.ts`).

**Consequence (D-05):** every import goes through `src/lib/validation/zod.ts`,
which sets `z.config({ jitless: true })`. ESLint enforces this.

## D-10 · Accessibility gate: axe-core in E2E, serious and critical findings fail

`tests/e2e/accessibility.spec.ts` runs axe (WCAG 2.0/2.1/2.2 A + AA tags) on `/`,
`/dashboard`, `/workflow`, `/settings`, `/playground`, `/login` and the 404
page. It runs in light and dark themes, on desktop and mobile Chromium.
Serious and critical violations fail the run. Minor and moderate ones are
printed as `[axe advisory]`.

Fixed: the workflow `Stepper` scrolled horizontally on mobile, but none of its
items could take focus (`scrollable-region-focusable`, WCAG 2.1.1). It now
wraps, so nothing needs scrolling and no extra tab stop is added.

## D-09 · Provider error mapping (three behaviour changes, tests rewritten)

1. **Provider 401 → 503 `SERVICE_DISABLED`** ("The AI service is temporarily
   unavailable."). The old mapping was `UNAUTHENTICATED` ("You are not signed
   in"). A provider 401 means OpenRouter rejected the *server's* key, which
   the operator has to fix. Showing it as the user's sign-in state was wrong,
   and with real auth a 401 makes clients redirect to sign-in. For the same
   reason a missing key in `/api/ai/chat` now returns 503 instead of 401.
   Provider 403 (moderation) no longer says "your account".
2. **Mid-stream provider error → SSE `{"type":"error","code","message"}`**, with
   no `done` event. Before, the stream ended with a normal `done` carrying the
   partial text. A truncated answer then looked complete, and the client
   showed it as if it were. The deltas already sent are still delivered. The
   existing client parser already turned `error` events into a toast and a
   retry. Errors raised *before the first chunk* (bad key, 5xx, timeout) now
   return a real HTTP status instead of a 200 stream. The caller's abort
   signal now reaches the SDK fetch, so a disconnect closes the upstream
   request right away.
3. **Structured-output schema or JSON mismatch → 502 `UPSTREAM_ERROR`**
   instead of 400. The client's request was valid; the provider's answer was
   not. A 400 told callers to fix input that had nothing wrong with it.

**Bug found while doing this:** non-streaming completions read
`choices[0].delta.content`, which is the *streaming* shape. The SDK returns
`choices[0].message.content` (a string or an array of content parts). Against
the real API, every non-streaming chat and every `/api/ai/classify` call
returned an empty string or a JSON error. The unit fakes copied the same wrong
shape, so tests passed. Both the code and the fakes now use the SDK's real
shape.

`handleRouteError` now logs by default (5xx as errors, others as warnings),
including the error's `details`. Before, a 503 never told the operator *why*
(for example, which configuration was missing).

## D-08 · Default model allowlist is `openrouter/free` only

If `OPENROUTER_ALLOWED_MODELS` is unset, the allowlist is
`["openrouter/free"]`. It used to also include `openrouter/auto`, which can
route to any paid model, so an operator who forgot to set an allowlist exposed
the whole paid catalogue. `auto` and paid models now have to be listed
explicitly. An explicit list is never widened (an earlier fix). Startup
validation warns when no allowlist is set.

## D-07 · HSTS without `preload` and `includeSubDomains`

The default is `Strict-Transport-Security: max-age=31536000`. `preload` puts
the registrable domain into browsers' built-in lists, and getting it removed
takes months. `includeSubDomains` forces HTTPS on every sibling host when the
app is served at the apex. Both are the domain owner's call, not a template
default. Opt in per deployment in `next.config.ts` once every subdomain serves
HTTPS (SHIP_CHECKLIST.md, "HSTS").

## D-06 · AI access policy: off by default; in production, auth or an explicit public opt-in

`requireAiAccess()` (`src/lib/ai/access.ts`) runs before rate limiting and
before any provider call:

1. `AI_API_ENABLED` must be `true` (default `false`). Otherwise 503.
2. If an `Auth` implementation is configured, a signed-in user is required
   (401).
3. In production without auth, the response is 503 unless
   `AI_PUBLIC_ACK=true`. A public AI endpoint spends money, so serving one
   should be a deliberate, documented choice with a credit limit on the
   OpenRouter key, not something discovered on the invoice. Startup validation
   warns in both cases.
4. Outside production without auth, access is allowed (local development).

**Reference auth adapter:** `src/lib/auth/password-session.ts`. One shared
password (`AUTH_PASSWORD`) gives an HMAC-signed, HttpOnly, SameSite=Lax session
cookie (`__Host-` prefixed and Secure in production) with a 7-day lifetime.
The signing key is derived from `AUTH_SECRET` and a hash of the password, so
rotating either one revokes every session. Sign-in is a JSON POST (which also
guards against CSRF), the password comparison is constant-time, and attempts
are throttled to 10 per 15 minutes per IP in a separate limiter bucket. It is
small, has no dependencies, and implements the existing `Auth` contract.
Swapping in Auth.js, Clerk or Supabase means changing `getAuth()` in
`src/lib/auth/index.ts` and nothing else. It is **not** per-user identity.

The rate-limit subject stays the client IP, even for signed-in sessions.
Sessions are cheap to mint (one per login), so an IP key is harder to evade.
Forks with real per-user identity should pass
`{ subject: { type: "user", value: user.id } }`.

**External (BLOCKED):** setting a credit limit on the OpenRouter key is a
dashboard action. See SHIP_CHECKLIST.md.

## D-05 · Strict nonce-based CSP for every HTML page (pages render dynamically)

`src/proxy.ts` generates a 128-bit nonce for each request.
`src/lib/security/csp.ts` builds
`script-src 'self' 'nonce-…' 'strict-dynamic'` with **no `'unsafe-inline'`**
(`'unsafe-eval'` and `ws:` are added in development only). Next stamps the
nonce on its own scripts, and the root layout passes it to `next-themes` for
its inline no-flash script. `/api/*` gets `default-src 'none'; frame-ancestors 'none'`.

**Measured trade-off.** Nonces require per-request rendering, so reading
`headers()` in the root layout makes every page dynamic:

| | Before (`'unsafe-inline'`) | After (nonce) |
| --- | --- | --- |
| Static routes (`○`) | `/`, `/_not-found`, `/dashboard`, `/settings`, `/workflow` | none (manifest only) |
| TTFB p50 / p90, `next start`, local, 40 requests | `/` 1.7 / 2.1 ms · `/dashboard` 1.6 / 2.1 · `/workflow` 1.4 / 2.0 (prerender cache hits) | `/` 19.1 / 30.7 ms · `/dashboard` 16.9 / 19.0 · `/workflow` 10.1 / 12.7 |

The "after" numbers were taken on a machine shared with other build jobs, so
they are an upper bound. On Vercel the cost is a function invocation per page
view instead of a CDN hit.

**Why this is right for this template:** it is a base for *AI apps*. Their
pages render per user (sessions, data), so they would become dynamic anyway,
and XSS is the main way to turn a session into stolen AI spend. Under
`'unsafe-inline'` the CSP gave no protection against script injection. The
static marketing page is the only real loss.

**Escape hatch for a fork that needs a static or ISR marketing page:** move
those pages into a route group with their own root layout that does not read
`headers()` (and does not render next-themes' script, or ships it with a
hash). Exclude their paths from the `proxy.ts` matcher and give them a
`'unsafe-inline'` policy in `next.config.ts`. Be aware that `'strict-dynamic'`
plus a nonce cannot be combined with Partial Prerendering.

**Consequences handled:**
- Zod 4 probes `new Function` to decide whether it may JIT-compile parsers,
  and that probe raised a CSP violation on form pages. Zod is now configured
  `jitless` in `src/lib/validation/zod.ts`, and ESLint forbids importing `zod`
  directly.
- E2E (`tests/e2e/security-headers.spec.ts`) asserts a fresh nonce per
  request, no `'unsafe-inline'` scripts, no CSP violations on any main page in
  either theme, and that next-themes' inline script runs even when every JS
  chunk is blocked.

`style-src` keeps `'unsafe-inline'`: Radix and Sonner set inline styles and
inject `<style>` tags. Injected styles cannot run script. This is the accepted
residual risk.

## D-04 · Shared-store rate limiter: Upstash REST, atomic, fail closed

`src/lib/ai/rate-limit/upstash.ts` has no dependencies and makes one `fetch`
per hit. A single `EVAL` of a Lua script runs `INCR`, sets `PEXPIRE` on the
first hit, returns `PTTL`, and repairs any key that has lost its TTL. Redis
runs scripts atomically. A REST pipeline would not be enough, because Upstash
pipelines are not transactional. Keys are
`<RATE_LIMIT_PREFIX>:rl:<bucket>:<type>:<value>`. It is used automatically when
`UPSTASH_REDIS_REST_URL` and `UPSTASH_REDIS_REST_TOKEN` are set (or Vercel's
`KV_REST_API_URL` and `KV_REST_API_TOKEN`).

**Fails closed:** a network error, a timeout (3 s), a non-2xx response, an
error payload or a malformed result returns 503. An AI route that fails open
turns into a billing incident. The token never appears in errors or logs.

**In-memory fallback in production: refuse, not warn.** Without a shared
store, production AI routes return 503 unless `RATE_LIMIT_PERSISTENT=true`
(an assertion that the app runs as a single long-running `next start`
process). On Vercel (`VERCEL` set), the flag is **ignored**: in-memory state
cannot hold a limit on serverless, whatever the flag says. Startup validation
warns about every one of these states. A warning alone would leave the
"looks protected but isn't" failure in place. Refusing at startup would also
take down the non-AI pages, so the refusal is scoped to the AI routes.

## D-03 · Earlier passes (summary)

See CHANGELOG.md: process-wide limiter (it used to be per request), an
authoritative allowlist, bounded JSON bodies, JSON-only POSTs, Zod request
schemas, safe error envelopes, fail-fast env validation, and a single
`siteConfig`.

---

## Accepted, not ship-blocking (with threat model)

- **Clients may send `system` messages to `/api/ai/chat`** (the Playground's
  system-prompt field). The template keeps no secret or authority in a system
  prompt: no tools, no server data, no privileged instructions. Overriding the
  prompt gives a caller nothing they could not already type as a user
  message, and spend is bounded by access control, the rate limit, the token
  cap and the allowlist. **Forks that put instructions or data in a system
  prompt must build it on the server and reject client `system` roles**
  (README "Security notes").
- **`GET /api/ai/status` is public.** It returns whether AI is configured,
  the model allowlist and the limiter policy. The Playground needs the
  allowlist to render its model picker. None of it is secret, and the same
  limits show up in 429 headers anyway. Gate it with `requireAiAccess()` if a
  fork considers its model list sensitive.
- **Client IP comes from `x-real-ip` / `x-forwarded-for`.** Correct behind
  Vercel or a proxy that overwrites these headers (documented). A directly
  exposed `next start` lets callers choose their own bucket. Put a proxy in
  front, or key on user ids.
