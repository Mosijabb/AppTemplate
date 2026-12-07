# Changelog

## [Unreleased] — ship-readiness pass

See DECISIONS.md (D-04 … D-11) for rationale and measurements.

### Security
- **Shared-store rate limiter**: zero-dependency Upstash Redis REST adapter
  (`rate-limit/upstash.ts`, atomic Lua `EVAL`, fails closed), auto-enabled by
  `UPSTASH_REDIS_REST_URL/TOKEN` (or Vercel `KV_REST_API_*`). On Vercel the
  in-memory fallback is refused even with `RATE_LIMIT_PERSISTENT=true`.
- **AI access policy** (`lib/ai/access.ts`): AI off by default; with auth
  configured a session is required; in production without auth the AI routes
  return 503 unless `AI_PUBLIC_ACK=true`.
- **Reference auth adapter**: shared password → HMAC-signed HttpOnly session
  cookie (`AUTH_PASSWORD`, `AUTH_SECRET`), `/login`, `/api/auth/session`,
  throttled sign-in. Implements the existing `Auth` contract.
- **Strict CSP**: per-request nonce via `src/proxy.ts`,
  `script-src 'nonce-…' 'strict-dynamic'` with no `'unsafe-inline'`; every
  page now renders dynamically (measured in DECISIONS.md D-05). API responses
  get `default-src 'none'`. Zod runs jitless (no eval probe).
- HSTS no longer sends `preload` / `includeSubDomains` by default.
- Default allowlist without `OPENROUTER_ALLOWED_MODELS` is `openrouter/free`
  only (no `openrouter/auto`).

### Fixed
- Non-streaming completions read the streaming `delta` shape, so every
  non-streaming chat and every `/api/ai/classify` call returned empty text
  against the real SDK. Now reads `choices[].message.content` (string or parts).
- Provider 401 (server key rejected) and a missing key now map to 503
  instead of "You are not signed in" / 401.
- A provider error mid-stream ends the SSE stream with an `error` event
  instead of a normal `done`; failures before the first chunk return a real
  HTTP status; the abort signal is forwarded to the SDK fetch.
- Structured-output JSON/schema mismatches return 502 instead of 400.
- `handleRouteError` logs by default (with `details`), so 503s explain why.
- Workflow stepper wraps instead of scrolling (axe `scrollable-region-focusable`).
- `lib/contracts` `Record` renamed to `EntityRecord` (it shadowed the global type).

### Added
- axe-core accessibility E2E (light + dark, 7 pages) and CSP E2E checks.
- `SHIP_CHECKLIST.md`, `DECISIONS.md`.

### Removed
- Stale `.phase-1-notes.md`.

## [Unreleased — earlier pass] — security & extensibility pass

### Security
- Rate limiting never triggered: `getProductionRateLimiter()` built a new
  in-memory limiter per request, so every counter started at zero. The limiter
  is now a process-wide instance, both AI routes share one budget per client
  via `enforceRateLimit()`, and `/api/ai/classify` uses the configured policy
  instead of a hardcoded one.
- An explicit `OPENROUTER_ALLOWED_MODELS` was silently widened with
  `openrouter/auto` and `openrouter/free`; `auto` can route to any paid model.
  The explicit list is now authoritative; the default model falls back to the
  first allowlisted entry.
- AI routes require `Content-Type: application/json` (415), which blocks
  cross-site "simple" POSTs from spending the operator's credit.
- `/api/ai/classify` read an unbounded body and sent unbounded text to the
  provider; it now uses the 16 KiB bounded reader and `MAX_CHAT_MESSAGE_LENGTH`.
- `/api/ai/chat` validates its body with Zod (temperature 0–2, roles, types).
- Client IP prefers `x-real-ip` over the client-controllable first
  `x-forwarded-for` entry.
- A non-allowlisted default model returned 400 with env variable names; it is
  now a 503 with a generic message (details logged only).
- `fail()` now honours `isInternal` for errors constructed with a message.
- Added a baseline Content-Security-Policy and `Cross-Origin-Opener-Policy`;
  disabled the `X-Powered-By` header.

### Added
- `src/config/site.ts`: single source for the app name (default
  `MosiTemplate`, override with `NEXT_PUBLIC_APP_NAME`), used by metadata, the
  new `app/manifest.ts`, the shell brand, the landing page and the OpenRouter
  app title. Replaces hardcoded "AppTemplate"/"MosiTemplate"/"Starter".
- `src/lib/env/validate.ts` + `src/instrumentation.ts`: fail-fast server env
  validation at startup (names only, never values).
- `src/lib/ai/rate-limit/provider.ts`: seam for a shared-store limiter.
- `src/lib/api/request.ts`: `readJsonBody` / `requireJsonContentType`.
- README "Using this template" guide.

### Removed
- Unused/unimplemented env vars from `.env.example`/README: `AI_DEMO_ENABLED`,
  `AI_ALLOW_IN_MEMORY_DEV_FALLBACK`, `OPENROUTER_MOCK`. The unused
  `getEnv`/`isAiConfigured`/`validateModelAllowlist` exports.

## [Unreleased] — performance & UI/UX pass

### Performance
- `Cache-Control: no-store` is now scoped to `/api/*`. It was applied to every
  path, including content-hashed `/_next/static` JS/CSS/fonts and prerendered
  pages, so browsers re-downloaded the whole bundle on every visit.
- The landing page is a Server Component; only `ChatDemo` and the theme toggle
  hydrate. Stateless primitives (`Card`, `Badge`, `Alert`, `Skeleton`,
  `Separator`, `ScrollArea`, `EmptyState`, `Header`, `PageHeader`, `Section`,
  `Stepper`) and `DashboardClient` no longer carry `"use client"`.
- App routes live in a `(dashboard)` route group whose layout renders the shell
  once, so it persists across navigations. Added a `loading.tsx` skeleton.
- The AI Playground resolves its configuration on the server (no client
  `/api/ai/status` waterfall/spinner); `/settings` no longer forces dynamic
  rendering. Streaming no longer queues a smooth-scroll animation per token.

### Fixed
- Inter never applied outside the landing page (the font variable was set on
  `<body>` but resolved on `<html>`), so app pages rendered in a serif font.
- The AI Playground always showed "not configured": it read `configured` from
  the response envelope instead of `data`.
- SSE deltas split across network chunks were silently dropped; mid-stream
  `error` events were ignored. Both clients use `lib/ai/chat-stream.ts` now.
- The playground sent only the last message (no conversation memory); the
  landing demo sent the invalid model id `auto` and overwrote the user's own
  message with the reply.
- Workflow: an untouched "Enable notifications" checkbox blocked step 3 with
  "expected boolean, received undefined"; the random 10% submit failure made
  the E2E suite flaky (now triggered by the username `fail`).
- `Skeleton` used a non-existent `bg-border-subtle` token (invisible); several
  views used a non-existent `bg-muted` token or raw palette colours.
- The `dark:` variant targeted a `.dark` class that is never set.
- `not-found.tsx` used `<a>` for internal navigation (the one lint error).

### Accessibility & UX
- Workflow and Playground now render inside the app shell (they had no
  navigation). Single `<h1>` per page (the shell brand is a home link).
- Skip-to-content link; the mobile drawer moves focus in, traps Tab, closes on
  Escape and restores focus; menu button exposes `aria-expanded`.
- Settings uses the Radix `Tabs` and `ConfirmationDialog` primitives instead of
  hand-rolled buttons and `window.confirm`/`prompt`; password fields have
  `autocomplete` hints.
- Playground: labelled controls, icon buttons with accessible names, Enter to
  send, Stop generating, Clear chat, restore the draft on failure, mobile-first
  layout. Stepper is an ordered list with `aria-current="step"` and a review
  step that shows the entered values.

## [Unreleased] — audit & fixes

### Fixed
- **Streaming dropped every delta.** `streamChat` yielded deltas but the terminal
  `done` frame carried `text: ""`, so clients (and the playground) received an
  empty final message. Deltas are now accumulated and the final text is returned;
  partial text received before a mid-stream provider error is preserved too.
- **The chat route built a malformed provider request** (`maxCompletionTokens` in
  one branch, `maxTokens` in the other, via loose `Record` casting). It now passes
  a typed `OpenRouterChatRequest` consistently and aborts the upstream stream when
  the client disconnects.
- **Form validation errors never rendered.** `FormInput`/`FormTextarea`/
  `FormSelect`/`FormCheckbox`/`FormSwitch` read RHF's `invalid` but never the
  error message, so submit failures were invisible (only `aria-invalid`). They
  now render the RHF/Zod message; `error` still overrides it.
- **`useZodForm` double-wrapped the submit handler**, producing
  `e?.preventDefault is not a function` when the form was submitted. It now builds
  `handleSubmit` once and exposes it directly.
- **The workflow demo used uncontrolled inputs never registered with RHF**, so
  validation could not run and the step never advanced. It now uses the form
  components; the step schemas match the field names.
- **`/settings` crashed with a 500** (`Cannot read properties of null
  (_names)`) because its `useZodForm` forms did not provide RHF context to the
  `Form*` components. Each form is now wrapped in RHF's `FormProvider`.
- **`/dashboard` and `/settings` rendered outside the app shell** (no sidebar or
  navigation). They now render inside `AppLayout`, which also adds the shared
  navigation tree (`appNavGroups`).
- **Theme toggle caused a hydration mismatch** (its label changed between the
  server and first client render). It now renders a stable placeholder until
  hydrated via `useHydrated` (`useSyncExternalStore`, no cascading render).
- **The playground disabled/loading states had no `<main>` landmark**, breaking
  the "works without a key" smoke assertion and main-landmark a11y.

### Added
- `AppLayout` and `appNavGroups` for the authenticated area.
- `useHydrated` hook and `form-field-error` shared error resolver.
- `form-field-error` + `useHydrated` exports; new unit tests for the streaming
  contract, form validation/submit, and theme hydration.
- The multi-step workflow now uses the real form components and reflects
  validation errors inline.

### Changed
- E2E selectors are scoped (drawer, form submit) and the playground disabled
  test reflects the current no-chat-UI UX; a jsdom `ResizeObserver` stub was
  added so Radix Select/menu component tests run in jsdom.

## [1.0.0] — 2026-12-02

### Added
- Next.js 16 App Router with TypeScript strict mode
- Tailwind CSS v4 design system with semantic CSS tokens (light/dark/system themes)
- Inter font via `next/font`, `next-themes` for theme persistence
- Reusable UI component library: Button, Input, Textarea, Select, Checkbox, Switch, Label, Badge, Card, Avatar, Separator, Skeleton, Spinner, Progress, EmptyState, ErrorState
- Interactive components: Dialog, ConfirmationDialog, DropdownMenu, Tabs, Popover, ThemeToggle
- Layout system: AppShell, Sidebar (config-driven), Header, PageHeader, Section
- Form components: FormInput, FormTextarea, FormSelect, FormCheckbox, FormSwitch with React Hook Form + Zod
- Feedback: centralized Sonner toast wrapper, ToastProvider
- Shared OpenRouter integration (`src/lib/openrouter/`): server-side client, config validation, model allowlist, service layer (chat, streaming, capabilities), error normalization
- AI route handler: `POST /api/ai/chat` with streaming (SSE), body size limits, model allowlist validation, rate limiting
- Rate-limit interface with in-memory implementation (dev/tests only); production requires persistent limiter
- AI Playground: model selector, streaming response, token display, system prompt, export
- Dashboard: summary cards, quick actions, recent activity (demo data)
- Settings: profile, password, notifications, danger zone (client-side state only)
- Hooks: useDebounce, useDisclosure, useClickOutside, useMediaQuery, useActiveStep
- Error handling: AppError model, standardized error codes, API response utilities (`ok`, `fail`, `handleRouteError`)
- Environment validation: server-side Zod schema for OpenRouter and AI config
- Testing: Vitest (unit + component), React Testing Library, Playwright (E2E)
- 135 passing tests across 16 test files

### Removed
- Prisma / @prisma/client (database — not in approved stack)
- NextAuth / @auth/prisma-adapter (authentication — not in approved stack)
- bcryptjs (password hashing — part of removed auth)
- Auth middleware, auth routes, settings API routes, playground API routes (depended on removed auth/database)

### Security
- `OPENROUTER_API_KEY` is server-only; never exposed to browser
- Model IDs validated against server-side allowlist
- Generation limits enforced server-side (max tokens, message length, timeout)
- Rate limiting runs before any OpenRouter call
- Internal errors never leak stack traces or provider details to clients

### Docs
- README.md — installation, environment config, OpenRouter setup, Vercel deployment
- ARCHITECTURE.md — stack, folder layout, rules, server/client boundaries, API conventions
- DESIGN.md — visual direction, tokens, typography, spacing, radius, shadows, accessibility
- COMPONENTS.md — component inventory, props, variants, naming conventions
- CHANGELOG.md — this file
