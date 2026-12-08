# MosiTemplate setup

This sets up MosiTemplate (the reusable Next.js 16 SaaS starter) from a fresh clone,
either to work on the template or to start a new app from it. Local setup takes about
5 minutes; a Vercel deploy with AI switched on takes about 20 more.

## 1. Prerequisites

| Tool or account | Version | Required? |
| --- | --- | --- |
| Node.js | 24 (`.nvmrc` pins 24.18.0; CI reads `.nvmrc`) | Required |
| npm | the one bundled with Node 24 | Required |
| git | any | Required |
| Playwright Chromium (`npx playwright install chromium`) | matches `@playwright/test` | Optional: only for the e2e tests |
| OpenRouter account and API key | n/a | Optional: only with AI switched on |
| Vercel account | n/a | Optional: only to deploy |
| Upstash Redis (REST API) | n/a | Required for AI in production on Vercel |

There is no database: persistence is not shipped, only the `Database`/`Repository`
contract in `src/lib/contracts/`.

## 2. Get the code

```bash
git clone git@github.com:Mosijabb/AppTemplate.git
cd AppTemplate        # default branch: main
```

For a new app, use the GitHub repository as a template (or clone it and point `origin`
at your new repository), then follow "Using this template" in [README.md](README.md):
rename the app in `src/config/site.ts`, `package.json` and the README.

## 3. Install

```bash
npm ci
```

## 4. Configuration

```bash
cp .env.example .env.local
```

The defaults run locally as they are: AI is off and no key is needed. In production the
values go in Vercel → Project → Settings → Environment Variables (Production and
Preview). Only `NEXT_PUBLIC_*` values reach the browser; they are inlined at build time,
so rebuild after changing them.

| Variable | Required? | What it is | How to get or set it |
| --- | --- | --- | --- |
| `NEXT_PUBLIC_APP_NAME` | Recommended | Product name for metadata, shell, landing page, manifest | default `MosiTemplate` |
| `NEXT_PUBLIC_APP_URL` | Recommended | Canonical origin (`metadataBase`) | e.g. `https://app.example.com` |
| `AI_API_ENABLED` | Optional | Mounts the AI routes (`/api/ai/*`) | default `false` |
| `OPENROUTER_API_KEY` | Required when AI is on | Server-only OpenRouter key | https://openrouter.ai/keys; set a credit limit, one key per environment |
| `OPENROUTER_ALLOWED_MODELS` | Optional | Comma-separated model allowlist | default `openrouter/free` only; list paid models and `openrouter/auto` explicitly |
| `OPENROUTER_DEFAULT_MODEL` | Optional | Default model; must be in the allowlist | default: first allowlisted model |
| `OPENROUTER_SITE_URL`, `OPENROUTER_APP_NAME` | Optional | OpenRouter attribution metadata | app URL and name |
| `AI_PUBLIC_ACK` | Optional | `true` deliberately serves AI to anonymous users in production | leave `false` unless the key has a credit limit |
| `AUTH_PASSWORD` | Optional (needed for AI in production unless `AI_PUBLIC_ACK=true`) | Shared sign-in password at `/login`, at least 12 characters | `openssl rand -base64 18` |
| `AUTH_SECRET` | With `AUTH_PASSWORD` | Session cookie key, at least 32 characters | `openssl rand -base64 32` |
| `UPSTASH_REDIS_REST_URL` / `UPSTASH_REDIS_REST_TOKEN` | Required for AI in production on Vercel | Shared rate limiter | Upstash console → Redis database → REST API |
| `KV_REST_API_URL` / `KV_REST_API_TOKEN` | Alternative to the two above | Injected by Vercel Marketplace → Upstash | nothing to copy |
| `RATE_LIMIT_MAX`, `RATE_LIMIT_WINDOW_MS` | Optional | AI requests per client per window | defaults 10 per 60000 ms |
| `RATE_LIMIT_PREFIX` | Optional | Key namespace when apps share one Upstash database | default `ai` |
| `RATE_LIMIT_PERSISTENT` | Optional | `true` allows the in-memory limiter on one long-running `next start` process; ignored on Vercel | default `false` |
| `MAX_CHAT_MESSAGE_LENGTH`, `MAX_CHAT_TOKENS`, `OPENROUTER_TIMEOUT_MS` | Optional | Generation limits | defaults 4000, 1024, 30000 |
| `LOG_LEVEL` | Optional | `debug`, `info`, `warn` or `error` | default `info` |
| `E2E_BASE_URL`, `E2E_PORT` | Tests only | Playwright target; empty base URL starts a server on `E2E_PORT` | default port 3000 |

The server validates its environment at startup (`src/instrumentation.ts` →
`src/lib/env/validate.ts`) and logs variable names, never values.

## 5. External services

Only needed to deploy with AI on. In order (details in [SHIP_CHECKLIST.md](SHIP_CHECKLIST.md)
section 2):

1. **OpenRouter:** create a key per environment and set a credit limit on each.
2. **Vercel project:** import the repository in Vercel (Framework: Next.js).
3. **Upstash Redis:** Vercel Marketplace → Upstash → Redis → connect to the project, or
   create a database in the Upstash console and copy the REST URL and token. Give each
   app its own `RATE_LIMIT_PREFIX` if they share a database.
4. **Access control:** set `AUTH_PASSWORD` and `AUTH_SECRET`, or plug your identity
   provider into `getAuth()` in `src/lib/auth/index.ts`.

## 6. Run locally

```bash
npm run dev           # http://localhost:3000
```

There is no seed or user to create. To try the AI Playground locally, set
`AI_API_ENABLED=true` and `OPENROUTER_API_KEY` in `.env.local`; outside production the
in-memory rate limiter is used.

## 7. Verify

```bash
npm run typecheck     # passing: no output, exit code 0
npm run lint          # passing: no problems reported
npm run test          # passing: all Vitest tests (249 in 28 files on 2026-12-08)
npm run build         # passing: a route table in which only the manifest is static
npx playwright install chromium   # once
npm run test:e2e      # starts the dev server on E2E_PORT, runs e2e, axe and CSP checks
```

To run the e2e tests against a production build instead:

```bash
npm run build && npm run start -- -p 3103 &
E2E_BASE_URL=http://localhost:3103 npx playwright test
```

No test calls OpenRouter or Upstash; both are mocked. CI (`.github/workflows/ci.yml`)
runs lint, typecheck, tests, build and the e2e suite.

## 8. Deploy to production

1. Set the external services up (step 5).
2. Set the env vars in Vercel for Production and Preview (step 4 table, and
   [SHIP_CHECKLIST.md](SHIP_CHECKLIST.md) section 1).
3. Deploy: push to `main` (Vercel deploys it) or redeploy from the dashboard. Env var
   changes need a new deployment.
4. Read the first log lines of the deployment: a startup validation **error** means
   every request returns 500; a warning such as "AI routes will return 503" means a
   feature is off on purpose.
5. Post-deploy checks (SHIP_CHECKLIST.md section 4):
   - `curl -sI https://<host>/` shows `content-security-policy` with a fresh
     `'nonce-…'`, `strict-transport-security`, and no `x-powered-by`;
   - `curl -s https://<host>/api/ai/status` returns `configured: true` when AI is meant
     to be on;
   - signed out, `POST /api/ai/chat` returns 401 (auth configured) or 503;
   - sign in at `/login`, send one Playground message, and check the usage on the right
     OpenRouter key;
   - more than `RATE_LIMIT_MAX` requests in one window return 429 with `Retry-After`.

Rollback: Vercel → Deployments → previous deployment → Promote to Production.

## 9. Troubleshooting

- **Every request returns 500 in production:** startup validation found an error, for
  example `AI_API_ENABLED=true` without `OPENROUTER_API_KEY`, a default model not in the
  allowlist, `AUTH_PASSWORD` without `AUTH_SECRET`, only one of the two Upstash
  variables, or a secret-looking `NEXT_PUBLIC_*` variable. The deployment log names the
  variable.
- **AI routes return 503 in production:** no shared rate-limit store (Upstash), or
  neither auth nor `AI_PUBLIC_ACK=true` is set.
- **The app name or URL did not change:** `NEXT_PUBLIC_*` values are build-time;
  rebuild or redeploy.
- **CSP errors after adding a third-party script or origin:** allow it in
  `src/lib/security/csp.ts`. Import Zod only through `@/lib/validation/zod` (ESLint
  enforces it), because the CSP forbids `eval`.
