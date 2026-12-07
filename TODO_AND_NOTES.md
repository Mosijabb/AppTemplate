# MosiTemplate: to-dos and good-to-know

_Last updated: 2026-12-07. See [SHIP_CHECKLIST.md](SHIP_CHECKLIST.md) (for apps built from the template), [DECISIONS.md](DECISIONS.md), and the "Using this template" section in [README.md](README.md)._

## To-do

- [ ] **Review and merge** branch `remediation/2026-12-07` into `main`, then push.
- [ ] Optional: rename the GitHub repo `Mosijabb/AppTemplate` to match "MosiTemplate", then update `siteConfig.repositoryUrl` in `src/config/site.ts` and your git remotes.

**For every app deployed from this template with AI turned on:**
- [ ] Set an **OpenRouter credit limit**, with one key per environment.
- [ ] Create an **Upstash Redis** database and set `UPSTASH_REDIS_REST_URL` / `UPSTASH_REDIS_REST_TOKEN`. Without them, production AI routes return 503.
- [ ] Set `AUTH_PASSWORD` + `AUTH_SECRET` (built-in shared-password sign-in) or plug in a real identity provider behind the Auth seam. The alternative is setting `AI_PUBLIC_ACK=true`, which deliberately makes AI public.
- [ ] Optional: opt in to HSTS `includeSubDomains` / `preload` per domain.

## Good to know

- **App name:** single source in `src/config/site.ts`. Default "MosiTemplate", overridable with `NEXT_PUBLIC_APP_NAME`.
- **Safe defaults:**
  - AI is **off** unless enabled.
  - With no allowlist, the default model list is `openrouter/free` only (`openrouter/auto` must be allowlisted explicitly).
  - HSTS has no `preload`.
- **Env validation** runs at startup (`src/lib/env/` + `instrumentation.ts`). Production fails fast, and errors name variables, never values.
- **CSP** is nonce-based (no `'unsafe-inline'` scripts).
  - Trade-off: every page renders dynamically. Median time to first byte went from about 1.5 ms to 10–19 ms locally.
  - DECISIONS.md explains how to go back to static pages.
  - Zod runs in `jitless` mode because of the CSP (enforced by ESLint).
- **Fixed a real bug:** non-streaming AI replies were always empty against the real OpenRouter API, and the test mocks had the same wrong shape.
- **Error mapping:** a rejected server key gives 503, a mid-stream failure sends an error event, and a bad structured output gives 502.
- **Rate limiter:** shared Upstash adapter (plain `fetch`, no dependency) behind `provider.ts`. AI routes share one budget per client.
- **API conventions:**
  - `{ success, data | error: { code, message } }`
  - JSON content type required
  - 16 KiB body cap on classify
  - `X-Request-Id` on AI routes
- **Tests:** `npm run typecheck && npm run lint && npx vitest run && npm run build && npx playwright test`. Playwright includes axe and CSP-violation checks.
- `.phase-1-notes.md` is your old notes file. An agent deleted it as "stale"; it was restored unchanged.

## Overlap with other projects

LGA appears to have been started from this template (the same `.clinerules` layout and early `prisma/dev.db` commits). Keep them separate: template versus product. Port generic fixes in both directions; several now exist in both (env validation, Upstash limiter, nonce CSP). See `~/projects/PORTFOLIO_OVERLAP.md`.
