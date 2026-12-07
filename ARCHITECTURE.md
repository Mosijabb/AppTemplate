# ARCHITECTURE.md

## Fixed stack

| Area | Technology |
| --- | --- |
| Framework | Next.js 16 App Router |
| Language | TypeScript (`strict: true`) |
| UI | React 19 |
| Styling | Tailwind CSS v4 (CSS-first `@theme`) |
| Components | Custom components + Radix UI primitives |
| Icons | `lucide-react` |
| Validation | Zod |
| Forms | React Hook Form + `@hookform/resolvers` |
| Class management | `clsx` + `tailwind-merge` |
| Variants | `class-variance-authority` |
| Theme | `next-themes` (light / dark / system) |
| Toasts | Sonner |
| AI | `@openrouter/sdk` (server-side only) |
| Testing | Vitest + React Testing Library, Playwright |
| Deployment | Vercel |
| Package manager | npm |

## Folder layout

```
src/
  app/              routing and composition (Server Components by default)
    page.tsx        public landing page (Server Component + ChatDemo island)
    (dashboard)/    app routes (dashboard, workflow, playground, settings);
                    its layout.tsx renders AppLayout once for the whole group
    api/            route handlers (ai/chat, ai/classify, ai/status, auth/session, example)
    login/          sign-in page for the reference password adapter
    manifest.ts     web manifest generated from siteConfig
    layout.tsx      root layout (Inter font, next-themes, toast provider)
    globals.css     design tokens + base styles
    error.tsx       error boundary
    not-found.tsx   404 page
  components/
    ui/             generic primitives (button, input, dialog, …)
    layout/         AppShell, Sidebar, Header, PageHeader, Section
    forms/          RHF + Zod field components
    feedback/       toast, empty state, error state
  features/         dashboard, settings, workflow, ai-playground, ai-demo
  hooks/            useDebounce, useDisclosure, useClickOutside, useMediaQuery, useActiveStep
  lib/
    utils/          cn() class-merging helper
    validation/     Zod parsing helpers
    errors/         AppError model, error codes
    env/            server env catalogue + fail-fast validation (validate.ts)
    api/            response envelope (ok/fail) + bounded JSON body reader
    openrouter/     shared AI service layer (client, config, models, errors, service)
    ai/
      access.ts     requireAiAccess: AI enabled + auth / public opt-in policy
      rate-limit/   RateLimiter interface, in-memory impl, upstash.ts (shared store,
                    zero-dep REST), provider.ts (store selection seam),
                    enforce.ts (enforceRateLimit + client IP)
      status.ts     server-only, secret-free AI status (route + playground page)
      chat-stream.ts browser-safe SSE parser for /api/ai/chat
    auth/           getAuth() + reference shared-password session adapter
    security/csp.ts Content-Security-Policy builder + nonce
    validation/zod.ts the only Zod entry point (jitless, CSP-safe)
  lib/contracts/    Auth + Database interfaces (seams)
  config/site.ts    app identity (name/URL/repo) from NEXT_PUBLIC_* — single source
  instrumentation.ts startup hook: validates the server env (fails fast in prod)
  proxy.ts          per-request CSP nonce for HTML documents
  types/            shared TypeScript definitions
tests/
  unit/             utility, validation, hook, OpenRouter, rate-limit tests
  components/       component tests (button, dialog, sidebar)
  e2e/              Playwright E2E tests
```

## Rules

1. `app/` handles routing and composition only — no business logic.
2. `components/ui/` is generic; it must never contain application-specific logic.
3. `lib/openrouter/` is the **only** module allowed to import `@openrouter/sdk`.
4. `OPENROUTER_API_KEY` must never appear in a file reachable from the client bundle.
5. Server components by default; client components only for interactivity.
6. Every AI request is model-validated against the server-side allowlist and rate limited.
7. No database, identity provider, payments, CMS, state management, or
   analytics — these are optional extensions. (A minimal shared-password
   `Auth` adapter ships as a reference implementation of the seam.)
8. Import Zod only from `@/lib/validation/zod` (ESLint-enforced; see DECISIONS.md D-05).

## Server/client boundaries

- **Server Components** handle data fetching, routing composition, and any
  server-only logic (OpenRouter calls, environment access, etc.).
- **Client Components** (`"use client"`) are used only where interactivity,
  browser APIs, or client state are required (forms, dialogs, theme toggle, etc.).
- The OpenRouter client (`src/lib/openrouter/client.ts`) is server-only by
  construction — it is never imported by any `"use client"` module.
- Presentational primitives without state or handlers (`Card`, `Badge`,
  `Alert`, `Skeleton`, `EmptyState`, `PageHeader`, `Section`, `Header`, …) carry
  no `"use client"` directive, so Server Components render them to HTML without
  shipping their code. Keep `"use client"` on small interactive leaves.
- Every HTML page renders dynamically: the root layout reads the per-request
  CSP nonce (`headers()`), which strict nonce CSP requires (DECISIONS.md D-05).
  Static assets stay immutable; `Cache-Control: no-store` is applied to
  `/api/*` only (see `next.config.ts`).

## API conventions

All API routes use a consistent response format:

**Success:**
```json
{ "success": true, "data": { ... } }
```

**Failure:**
```json
{ "success": false, "error": { "code": "VALIDATION_ERROR", "message": "..." } }
```

Error codes map to HTTP status codes (400, 401, 403, 404, 413, 429, 500, 502, 503, 504).
Internal errors never expose stack traces, API keys, or provider details to clients.

## OpenRouter architecture

```
Application UI
  → Application AI services (prompts, business logic)
  → Shared OpenRouter client (auth, models, streaming, errors, retries)
  → OpenRouter API (multiple providers through one gateway)
```

The shared service in `src/lib/openrouter/` owns:
- Authentication (server-side API key, never exposed to browser)
- Model allowlist validation (browser-submitted model IDs are rejected server-side)
- Generation limits (max tokens, message length, timeout)
- Streaming (via `app/api/ai/chat/route.ts` with SSE)
- Error normalization (provider errors → safe `AppError` instances)
- Usage metadata (token counts from provider responses)

## Error handling

All errors are normalized to `AppError` with:
- A machine-readable `code` (e.g. `VALIDATION_ERROR`, `RATE_LIMIT_EXCEEDED`)
- A user-safe `message` (never raw provider text)
- An HTTP `status` code
- An `isInternal` flag that forces a generic message for external exposure

## Configuration

| Concern | Single source of truth |
| --- | --- |
| App name / URL / repo | `src/config/site.ts` (`NEXT_PUBLIC_APP_NAME`, `NEXT_PUBLIC_APP_URL`) |
| Server env catalogue + validation | `src/lib/env/validate.ts`, run by `src/instrumentation.ts` |
| AI provider, models, limits | `src/lib/openrouter/config.ts` (`resolveOpenRouterConfig`) from `OPENROUTER_*`, `MAX_CHAT_*` |
| AI feature flag + access policy | `AI_API_ENABLED`, `AI_PUBLIC_ACK` → `src/lib/ai/access.ts` |
| Auth | `getAuth()` in `src/lib/auth/index.ts` (`AUTH_PASSWORD`, `AUTH_SECRET`) |
| Rate limit policy + limiter | `src/lib/ai/rate-limit/config.ts` + `provider.ts` (`UPSTASH_REDIS_REST_*`) |
| Content-Security-Policy | `src/lib/security/csp.ts`, applied by `src/proxy.ts` |
| Navigation | `appNavGroups` in `src/features/layout.ts` |

## Security model

- AI routes run, in order: content-type check (415; blocks cross-site
  "simple" POSTs), access policy (`requireAiAccess`: 503 when AI is disabled;
  401 without a session when auth is configured; 503 in production without
  auth unless `AI_PUBLIC_ACK=true`), shared per-client rate limit (429; 503
  when no acceptable limiter), bounded body read (413), Zod validation (400),
  configuration check, model allowlist (400), per-message length cap, output
  token cap and timeout.
- The rate limiter is a process-wide instance; all AI routes share one budget
  per subject (bucket `ai`), the sign-in throttle has its own bucket. With
  Upstash REST credentials the limiter is shared across instances (atomic Lua
  `EVAL`, fails closed). Without them, production refuses AI (503) unless
  `RATE_LIMIT_PERSISTENT=true` on a single process — never on Vercel.
- An explicit `OPENROUTER_ALLOWED_MODELS` is authoritative (never widened);
  without one only `openrouter/free` is allowed.
- Provider errors: a rejected server key (provider 401) is a 503, never "not
  signed in"; a mid-stream failure is an SSE `error` event (no `done`); a
  malformed structured response is a 502.
- `fail()` serializes `{ code, message }` only; internal errors always collapse
  to a generic message. Server misconfiguration is reported as 503 without
  variable names; `handleRouteError` logs the reason server-side.
- CSP: nonce + `'strict-dynamic'` scripts, no `'unsafe-inline'` scripts;
  `/api/*` gets `default-src 'none'`.
- `server-only` guards `lib/openrouter/client.ts`, `lib/env`, `lib/ai/status.ts`,
  `lib/ai/access.ts`, `lib/auth/index.ts`.

## Extension points

- **Rate limiting**: `src/lib/ai/rate-limit/` defines the `RateLimiter` interface.
  Upstash REST is built in (env-configured); other stores are returned from
  `createSharedRateLimiter()` in `provider.ts`. The in-memory implementation is
  for development/tests (and single-process `next start`).
- **Auth**: return your `Auth` implementation from `getAuth()`
  (`src/lib/auth/index.ts`); the shared-password adapter is the reference.
- **Persistence**: implement `Database` from `src/lib/contracts/`. Not shipped.
- **AI features**: Domain-specific prompts and business logic belong in
  `src/features/**`, never in `src/lib/openrouter/`.
- **Navigation**: The `Sidebar` is configuration-driven via `NavGroup[]`.
- **Settings**: The settings page uses modular sections; applications can add
  or remove sections without touching shared code.

## Version

This template is version `1.0.0`. See `CHANGELOG.md` for the release history.