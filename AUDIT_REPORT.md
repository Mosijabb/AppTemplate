# MosiTemplate: audit report (light re-verification, 2026-12-07)

Branch `audit/2026-12-07`, created from `remediation/2026-12-07` at `603610b`. That
branch is pushed (to the repo `Mosijabb/AppTemplate`) and level with `origin`. Nothing
was pushed or deployed in this pass.

## What it is

A Next.js 16 app template with optional AI features through OpenRouter. It includes:

- env validation;
- a nonce-based CSP;
- an Upstash rate limiter;
- a shared-password auth seam;
- unit, integration and e2e tests.

**Stack:** Next.js 16, React, TypeScript, Tailwind, Zod (jitless), Vitest, Playwright
with axe.

**Run:** `npm ci && npm run dev`. See [README.md](README.md) ("Using this template") and
[SHIP_CHECKLIST.md](SHIP_CHECKLIST.md).

## Scope

This was a light re-verification only. The project was audited and fixed in three
passes earlier today; see [TODO_AND_NOTES.md](TODO_AND_NOTES.md),
[SHIP_CHECKLIST.md](SHIP_CHECKLIST.md) and `~/projects/PROJECTS_REPORT_AND_TODOS.md`.
I made no paid API calls and did not run e2e or build.

## Findings

| Severity | Area | Finding | Status |
|---|---|---|---|
| Info | Git | The working tree was clean on `remediation/2026-12-07`, which matches `origin`. | OK |
| Info | Checks | Typecheck, lint and all unit and integration tests are green. | OK |
| Info | Secrets | Only `.env.example` is tracked. I did not print any values. | OK |

## Changes this pass

None besides this report.

## Verification

| Command | Result |
|---|---|
| `npm run typecheck` | pass |
| `npm run lint` | pass |
| `npm test` (vitest: unit + integration) | **249 passed / 28 files** |
| `npm run build`, `npx playwright test` | not run in this light pass. They were green in the earlier pass. |

## Next-step plan

The detailed open items are in [TODO_AND_NOTES.md](TODO_AND_NOTES.md) and
[SHIP_CHECKLIST.md](SHIP_CHECKLIST.md). In short:

1. Merge.
2. For each app built from the template with AI on, set a credit limit, Upstash, and auth
   (or the public acknowledgement).

## To-do checklist (condensed; urgent first)

- [ ] Review and merge `remediation/2026-12-07` (and this branch) into `main`, then push.
- [ ] For every app derived from the template with AI on, do three things:
  - [ ] set an OpenRouter credit limit, with one key per environment;
  - [ ] set the Upstash env vars (AI routes return 503 in production without them);
  - [ ] set `AUTH_PASSWORD` + `AUTH_SECRET`, or deliberately set `AI_PUBLIC_ACK=true`.
- [ ] Optional: rename the GitHub repo `AppTemplate` to `MosiTemplate`, and update
  `siteConfig.repositoryUrl`.
- [ ] Optional: per-domain HSTS `includeSubDomains`/`preload`.
- [ ] Keep generic fixes in sync with LGA (`~/projects/PORTFOLIO_OVERLAP.md`).
