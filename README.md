# MosiTemplate — Reusable Next.js SaaS Starter

`mosi-template` is a reusable foundation for multiple independent SaaS and web applications,
built for Vercel with a server-side OpenRouter AI integration layer.

- **Shipping an app built from it?** Follow [SHIP_CHECKLIST.md](SHIP_CHECKLIST.md)
  (env vars, external setup, verification, rollback).
- **Why is it built this way?** See [DECISIONS.md](DECISIONS.md) (CSP, rate
  limiting, AI access policy, error mapping, bundle measurements).

## Status and next steps

**Status (2026-12-08):** Template, ready to use — `main` (GitHub
`Mosijabb/AppTemplate`) passes typecheck, lint and 249 unit and component
tests, and Vercel deploys it from `main`. AI routes are off by default, and
persistence is not shipped (only the `Database`/`Repository` seam).

**Next steps**, in order:
1. Check the Vercel deployment of `main` (owner): set its env vars in Vercel
   (SHIP_CHECKLIST.md section 1) and read the startup validation lines in the
   deploy logs. In production, any validation error (for example
   `AI_API_ENABLED=true` without `OPENROUTER_API_KEY`) makes every request
   return 500.
2. For every app built from the template with AI on (owner): an OpenRouter key
   with a credit limit per environment, Upstash Redis for the rate limiter, and
   `AUTH_PASSWORD` + `AUTH_SECRET` (or a deliberate `AI_PUBLIC_ACK=true`).
   Without these, production AI routes return 503.
3. Port generic fixes between this template and LGA in both directions (env
   validation, Upstash limiter, nonce CSP); see `~/projects/PORTFOLIO_OVERLAP.md`.
4. Optional: rename the GitHub repo `AppTemplate` to `MosiTemplate`, then update
   `siteConfig.repositoryUrl` in `src/config/site.ts` and the git remote (owner).
5. Optional, per domain: opt in to HSTS `includeSubDomains` / `preload`
   (SHIP_CHECKLIST.md section 2, step 4).

Details: [SHIP_CHECKLIST.md](SHIP_CHECKLIST.md) · [TODO_AND_NOTES.md](TODO_AND_NOTES.md) · [AUDIT_REPORT.md](AUDIT_REPORT.md)

## Technology stack

| Area | Technology |
| --- | --- |
| Framework | Next.js 16 App Router |
| Language | TypeScript (strict) |
| Styling | Tailwind CSS v4 (CSS-first `@theme`) |
| UI | Custom components + Radix UI primitives |
| Icons | lucide-react |
| Validation | Zod |
| Forms | React Hook Form + `@hookform/resolvers` |
| Class management | `clsx` + `tailwind-merge` |
| Variants | `class-variance-authority` |
| Theme | `next-themes` (light / dark / system) |
| Toasts | Sonner |
| AI gateway | `@openrouter/sdk` (server-side only) |
| Testing | Vitest + React Testing Library + Playwright |
| Deployment | Vercel |
| Package manager | npm |

## Installation

Full setup from a fresh clone, including services and deploy: [SETUP.md](SETUP.md)

Prerequisites: Node 24 (`.nvmrc` pins 24.18.0) and npm. No database is needed:
persistence is not shipped (see "Authentication and persistence" below). With
the defaults in `.env.example`, AI is off and no key is needed to run locally.

```bash
# Clone or use this repository as a GitHub template
git clone https://github.com/your-org/your-app.git
cd your-app

# Install dependencies
npm install

# Copy environment variables
cp .env.example .env
```

## Local development

```bash
npm run dev          # Start the dev server on http://localhost:3000
npm run build        # Production build
npm run start        # Start the production server
npm run lint         # ESLint
npm run typecheck    # TypeScript strict check
npm run test         # Vitest unit + component tests
npm run test:e2e     # Playwright E2E tests
```

## Environment configuration

Copy `.env.example` to `.env` and fill in the values:

| Variable | Required | Description |
| --- | --- | --- |
| `NEXT_PUBLIC_APP_NAME` | No | Product name used by metadata, shell, landing page and manifest (default: `MosiTemplate`; build-time) |
| `NEXT_PUBLIC_APP_URL` | No | Canonical app URL, used for `metadataBase` (build-time) |
| `OPENROUTER_API_KEY` | Yes* | OpenRouter API key (server-side only — never `NEXT_PUBLIC_`) |
| `OPENROUTER_DEFAULT_MODEL` | No | Default model; must be allowlisted (default: first allowlisted model) |
| `OPENROUTER_ALLOWED_MODELS` | No* | Comma-separated model allowlist (unset → `openrouter/free` only; paid models and `openrouter/auto` must be listed explicitly) |
| `OPENROUTER_SITE_URL` | No | OpenRouter referer metadata |
| `OPENROUTER_APP_NAME` | No | OpenRouter app title metadata (default: `NEXT_PUBLIC_APP_NAME`) |
| `AI_API_ENABLED` | No | `true` mounts the AI routes (`/api/ai/*`); default `false` |
| `AI_PUBLIC_ACK` | No | Production without auth: `true` deliberately serves the AI routes to anonymous users (otherwise 503). Set an OpenRouter key credit limit first |
| `AUTH_PASSWORD` / `AUTH_SECRET` | No** | Enable the reference shared-password sign-in (`/login`); AI routes then require a session. Secret ≥ 32 chars |
| `UPSTASH_REDIS_REST_URL` / `UPSTASH_REDIS_REST_TOKEN` | No** | Shared-store rate limiter (Upstash REST). Vercel's `KV_REST_API_URL` / `KV_REST_API_TOKEN` also work |
| `MAX_CHAT_MESSAGE_LENGTH` | No | Max characters per message (default: 4000) |
| `MAX_CHAT_TOKENS` | No | Max output tokens (default: 1024) |
| `OPENROUTER_TIMEOUT_MS` | No | Request timeout in ms (default: 30000) |
| `RATE_LIMIT_MAX` | No | Max AI requests per client per window, shared across AI routes (default: 10) |
| `RATE_LIMIT_WINDOW_MS` | No | Window length in ms (default: 60000) |
| `RATE_LIMIT_PREFIX` | No | Key namespace for a shared-store limiter (default: `ai`) |
| `RATE_LIMIT_PERSISTENT` | No | Production only: `true` asserts the in-process limiter persists (single `next start` process). Ignored on Vercel — use Upstash |
| `LOG_LEVEL` | No | `debug` \| `info` \| `warn` \| `error` (default: `info`) |

\* Required (or strongly recommended) when `AI_API_ENABLED=true`.
\*\* Needed for AI in **production**: a shared store (Upstash; mandatory on
Vercel) and either auth or `AI_PUBLIC_ACK=true`. Without them the AI routes
return 503 and startup validation says why.

The server environment is validated once at startup (`src/instrumentation.ts` →
`src/lib/env/validate.ts`). In production an invalid configuration (malformed
number/boolean/URL, AI enabled without a key, default model not allowlisted, a
secret-looking `NEXT_PUBLIC_*` variable) stops the server with a list of the
offending variable **names**; in development it is logged.

**Never** expose `OPENROUTER_API_KEY` to the browser. It must never be prefixed with
`NEXT_PUBLIC_`.

## OpenRouter setup

1. Get an API key from [OpenRouter](https://openrouter.ai/keys).
2. Add it to your `.env` (or Vercel environment variables) as `OPENROUTER_API_KEY`.
3. Set `OPENROUTER_DEFAULT_MODEL` to a model you want to use by default.
4. Set `OPENROUTER_ALLOWED_MODELS` to a comma-separated list of allowed models.
5. Set `AI_API_ENABLED=true`. In production you also need:
   - a rate limiter that holds state: set `UPSTASH_REDIS_REST_URL` +
     `UPSTASH_REDIS_REST_TOKEN` (required on Vercel/serverless), or
     `RATE_LIMIT_PERSISTENT=true` on a single long-running `next start`
     process;
   - an access decision: `AUTH_PASSWORD` + `AUTH_SECRET` (or your own auth
     adapter), or `AI_PUBLIC_ACK=true` for deliberately public AI;
   - a **credit limit on the OpenRouter key** (OpenRouter dashboard).

The template does not hardcode any model. All model IDs are configurable through
environment variables and validated server-side against the allowlist.

## Vercel deployment

1. Connect your GitHub repository to [Vercel](https://vercel.com).
2. Configure the environment variables listed above in the Vercel project settings.
3. Add `OPENROUTER_API_KEY` (and any other secrets) as server-side variables.
4. Deploy.

Changes to environment variables require a new deployment to take effect.

Optional: pull environment variables locally with the Vercel CLI:

```bash
vercel env pull .env.local
```

## Testing

```bash
npm run test        # Unit + component tests (Vitest)
npm run test:e2e    # E2E tests (Playwright)
```

The test suite never makes paid AI calls — the OpenRouter client (and the
Upstash REST API) are mocked in all tests. The E2E suite also runs axe-core
accessibility checks (light + dark) and asserts that the nonce-based CSP
reports no violations on any main page.

## Using this template

### 1. Rename the app

The product name has one source of truth: `src/config/site.ts` (`siteConfig`).
Set `NEXT_PUBLIC_APP_NAME` / `NEXT_PUBLIC_APP_URL` (build-time — rebuild after
changing), or edit the defaults there. Metadata, the web manifest, the app shell
brand, the landing page and the OpenRouter app title all read it. Also update
`siteConfig.repositoryUrl`, `name` in `package.json`, and this README's title.

### 2. Configure the environment

`cp .env.example .env.local`, then fill in values. To add a variable: document
it in `.env.example`, add it to the schema in `src/lib/env/validate.ts` (so
startup validation covers it), and read it through a typed resolver next to the
code that uses it. Public values must be `NEXT_PUBLIC_*` and belong in
`src/config/`; secrets must never carry that prefix.

### 3. Add a page to the app shell

Pages in the `src/app/(dashboard)/` route group render inside the shared shell
(sidebar, header, theme toggle):

```tsx
// src/app/(dashboard)/reports/page.tsx
import { PageHeader } from "@/components/layout/page-header";

export const metadata = { title: "Reports" };

export default function ReportsPage() {
  return <PageHeader title="Reports" description="Monthly usage." />;
}
```

Then add `{ label: "Reports", href: "/reports", icon: BarChart3 }` to
`appNavGroups` in `src/features/layout.ts` — the single navigation config.

### 4. Add an API route with validation and rate limiting

```ts
// src/app/api/ai/summarize/route.ts
import { z } from "zod";
import { readJsonBody, requireJsonContentType } from "@/lib/api/request";
import { fail, handleRouteError, ok } from "@/lib/api/response";
import { appErrors } from "@/lib/errors/app-error";
import { enforceRateLimit } from "@/lib/ai/rate-limit/enforce";
import { completeChat, getOpenRouterClient, resolveModel, resolveOpenRouterConfig } from "@/lib/openrouter";
import { fromCaughtError } from "@/lib/openrouter/errors";
import { summarizePrompt } from "@/features/summarize/prompt"; // domain prompt lives in features/

export const runtime = "nodejs";
const bodySchema = z.object({ text: z.string().trim().min(1).max(4000) });

export async function POST(req: Request) {
  const requestId = crypto.randomUUID();
  try {
    requireJsonContentType(req);                                   // 415 + CSRF guard
    const parsed = bodySchema.safeParse(await readJsonBody(req));  // 16 KiB cap, 413
    if (!parsed.success) return fail(appErrors.validation("`text` is required."));
    const config = resolveOpenRouterConfig();
    if (!config.enabled) return fail(appErrors.serviceDisabled("The AI service is not configured."));
    const limited = await enforceRateLimit(req, { requestId });    // 429 / 503
    if (limited) return limited;
    const result = await completeChat(
      getOpenRouterClient(),
      {
        model: resolveModel(undefined, config),                    // allowlist enforced
        messages: [{ role: "user", content: summarizePrompt(parsed.data.text) }],
        maxTokens: config.limits.maxTokens,
      },
      { limits: config.limits, requestId }
    );
    return ok({ summary: result.text });
  } catch (error) {
    return handleRouteError(fromCaughtError(error), { route: "/api/ai/summarize", requestId });
  }
}
```

Non-AI routes follow `src/app/api/example/route.ts` (Zod + `ok`/`fail`). Every
response uses the `{ success, data | error: { code, message } }` envelope, and
unexpected errors collapse to a generic message.

### 5. Add or change a model

Add the OpenRouter model ID to `OPENROUTER_ALLOWED_MODELS` (and optionally make
it `OPENROUTER_DEFAULT_MODEL`). Nothing else changes: the server rejects any
model not on the list, and the Playground model picker reads the same list.
Model-specific prompts and options belong in `src/features/**`, never in
`src/lib/openrouter/`.

### 6. Rate limiting (shared store)

Set `UPSTASH_REDIS_REST_URL` + `UPSTASH_REDIS_REST_TOKEN` and every AI route
(and the sign-in throttle) uses the built-in Upstash REST limiter
(`src/lib/ai/rate-limit/upstash.ts`: zero dependencies, one atomic Lua `EVAL`
per hit, fails closed with 503 if the store is unreachable). To use another
store, implement `RateLimiter` (`src/lib/ai/rate-limit/types.ts`) with an
atomic check-and-increment and return it from `createSharedRateLimiter()` in
`src/lib/ai/rate-limit/provider.ts`. All AI routes pick it up through
`enforceRateLimit()`. Use a distinct `policy.bucket` for unrelated limits. Once auth exists, pass `{ subject: { type: "user", value:
userId } }` to `enforceRateLimit` to limit per user instead of per IP. Client IP
detection trusts `x-real-ip` / `x-forwarded-for`, so run behind a proxy that
overwrites them (Vercel does).

### 7. Authentication and persistence

`src/lib/contracts/index.ts` defines the seams: `Auth` (`getSession`,
`requireUser`) and `Database`/`Repository`.

**Auth:** a small reference adapter ships in `src/lib/auth/password-session.ts`
— one shared password (`AUTH_PASSWORD`) → HMAC-signed HttpOnly session cookie
(`AUTH_SECRET`), sign-in at `/login`, throttled. When it is configured the AI
routes require a session and the Playground shows a sign-in prompt. It is
meant for private demos and internal tools, not per-user identity. To use a
real provider (Auth.js, Clerk, Supabase, …) return your own `Auth` from
`getAuth()` in `src/lib/auth/index.ts`; routes only talk to the contract. Call
`await getAuth()?.requireUser()` in route handlers / server pages that need
it (or gate the `(dashboard)` group in its layout), replace the demo user in
`src/app/(dashboard)/settings/page.tsx`, and key rate limits on the user id.

**Persistence:** not shipped. Implement `Database`/`Repository` in
`src/lib/db/`, keep clients server-only (`import "server-only"`) and reuse one
client per process.

### 8. Run the checks

```bash
npm run typecheck && npm run lint && npm run test   # fast gates, no network
npm run build                                       # production build
npx playwright install chromium                     # once
npm run test:e2e                                    # starts a server on E2E_PORT,
                                                    # or set E2E_BASE_URL
```

Tests never call OpenRouter: the client is mocked at `@/lib/openrouter/client`.

## Architecture

The template follows a strict separation of concerns:

- `src/app/` — routing and composition only (Server Components by default)
- `src/components/ui/` — generic, reusable UI primitives (never application logic)
- `src/components/layout/` — AppShell, Sidebar, Header, PageHeader, Section
- `src/components/forms/` — React Hook Form + Zod integrated field components
- `src/components/feedback/` — toast, empty state, error state
- `src/features/` — application-specific functionality (dashboard, settings, ai-playground)
- `src/hooks/` — reusable client hooks
- `src/lib/` — shared infrastructure (utils, validation, errors, env, api, openrouter, ai)
- `src/lib/openrouter/` — the **only** module allowed to import `@openrouter/sdk`
- `src/config/site.ts` — app identity (name, URL, repository) from `NEXT_PUBLIC_*`
- `src/instrumentation.ts` — fail-fast server env validation at startup
- `src/proxy.ts` — per-request CSP nonce for HTML documents (`src/lib/security/csp.ts`)
- `src/lib/auth/` — `getAuth()` + the reference shared-password session adapter
- `src/types/` — shared TypeScript definitions
- `tests/` — unit, component, and E2E tests (never mixed with production code)

**Key rule:** Application UI never talks to OpenRouter directly. Every AI request
flows through the shared, server-side OpenRouter service in `src/lib/openrouter/`,
which owns authentication, model allowlisting, generation limits, streaming,
error normalization, and usage metadata.

## Security notes

- AI routes, in order: JSON content type (415; CSRF guard) → access policy
  (`requireAiAccess`: AI enabled; signed in when auth is configured; in
  production without auth only with `AI_PUBLIC_ACK=true`) → shared per-client
  rate limit (429) → 16 KiB body cap (413) → Zod validation → model allowlist
  → per-message length cap, output token cap, timeout. No provider call happens
  before all of these pass. Error responses carry curated messages only.
- CSP (`src/proxy.ts`): `script-src 'self' 'nonce-…' 'strict-dynamic'` — no
  `'unsafe-inline'` scripts; a fresh nonce per request, so every page renders
  dynamically (measured trade-off in DECISIONS.md D-05). `style-src` keeps
  `'unsafe-inline'` (Radix/Sonner inline styles). Import Zod only via
  `@/lib/validation/zod` (jitless — no `new Function` probe; ESLint enforces).
  To allow a third-party origin, edit `src/lib/security/csp.ts`.
- Other headers (`next.config.ts`): `X-Frame-Options: DENY`, `nosniff`,
  `Referrer-Policy`, `Permissions-Policy`, COOP, HSTS `max-age=31536000`
  (no `includeSubDomains`/`preload` by default — opt in per domain, see
  SHIP_CHECKLIST.md); no `X-Powered-By`; `/api/*`: `no-store` +
  `default-src 'none'`.
- Public AI is a spending endpoint: set a **credit limit on the OpenRouter
  key** in every environment.
- `/api/ai/chat` accepts client `system` messages (the Playground's system
  prompt). Fine while the system prompt holds nothing secret or privileged;
  if your feature relies on one, build it server-side and reject client
  `system` roles.

## License

MIT