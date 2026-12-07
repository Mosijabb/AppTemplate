# SHIP_CHECKLIST.md

Checklist for shipping an app built from this template, and for releasing
the template itself. Items marked **BLOCKED (external)** need a dashboard,
account or credential, so they cannot be done from the code.

## 1. Environment variables

Set these in Vercel → Project → Settings → Environment Variables (Production
and Preview), or in the host's environment. Never commit `.env*` files. Only
`NEXT_PUBLIC_*` variables reach the browser, and no secret may use that prefix
(startup validation rejects secret-looking ones).

| Variable | Required | How to get / generate |
| --- | --- | --- |
| `NEXT_PUBLIC_APP_NAME` | recommended | Your product name (build-time; redeploy after changing) |
| `NEXT_PUBLIC_APP_URL` | recommended | Canonical origin, e.g. `https://app.example.com` (build-time) |
| `AI_API_ENABLED` | for AI | `true` to enable `/api/ai/*` (default `false`) |
| `OPENROUTER_API_KEY` | for AI | OpenRouter → Keys → Create key. **Set a credit limit on the key** (see §2) |
| `OPENROUTER_ALLOWED_MODELS` | for AI | Comma-separated model IDs you approve, e.g. `openrouter/free`. List paid models and `openrouter/auto` explicitly |
| `OPENROUTER_DEFAULT_MODEL` | optional | Must be in the allowlist (default: first entry) |
| `UPSTASH_REDIS_REST_URL` / `UPSTASH_REDIS_REST_TOKEN` | for AI in production (required on Vercel) | Upstash console → Redis database → REST API section, or Vercel Marketplace → Upstash (which injects `KV_REST_API_URL` / `KV_REST_API_TOKEN`; both name pairs are accepted) |
| `AUTH_PASSWORD` | for AI in production (or `AI_PUBLIC_ACK`) | A strong shared password (≥ 12 chars), e.g. `openssl rand -base64 18` |
| `AUTH_SECRET` | with `AUTH_PASSWORD` | `openssl rand -base64 32` (≥ 32 chars). Rotating it signs everyone out |
| `AI_PUBLIC_ACK` | only for deliberately public AI | `true` serves AI routes to anonymous users in production. Requires the credit limit in §2 |
| `RATE_LIMIT_MAX` / `RATE_LIMIT_WINDOW_MS` | optional | Per-IP AI budget (default 10 per 60 000 ms) |
| `RATE_LIMIT_PREFIX` | optional | Key namespace when several apps share one Upstash database |
| `RATE_LIMIT_PERSISTENT` | only for a single `next start` process | `true` allows the in-memory limiter. Ignored on Vercel |
| `MAX_CHAT_MESSAGE_LENGTH`, `MAX_CHAT_TOKENS`, `OPENROUTER_TIMEOUT_MS` | optional | Generation limits (defaults 4000 / 1024 / 30000) |
| `OPENROUTER_SITE_URL`, `OPENROUTER_APP_NAME` | optional | OpenRouter attribution metadata |
| `LOG_LEVEL` | optional | `debug` \| `info` \| `warn` \| `error` |

Startup validation (`src/instrumentation.ts`) prints the name of every
problem and never its value. Check the first log lines of a new deployment:
in production an **error** returns 500 on every request, and a **warning**
(for example "AI routes will return 503") means a feature is switched off on
purpose.

## 2. External setup: BLOCKED (external)

These need accounts or dashboards. Do them in this order before turning on
AI in production:

1. **OpenRouter key with a spend cap.** Go to openrouter.ai → Keys → Create
   key, give it a name per environment, and set a **credit limit** (for
   example a monthly budget you can afford to lose). Paste the key into the
   host's `OPENROUTER_API_KEY` as a server-only variable. Create a separate key
   for Preview with a smaller limit.
2. **Upstash Redis for the rate limiter.**
   - On Vercel: Marketplace → Upstash → Redis → connect to the project. This
     injects `KV_REST_API_URL` / `KV_REST_API_TOKEN`.
   - Anywhere else: Upstash console → Create database (close to the app's
     region) → copy the REST URL and token into `UPSTASH_REDIS_REST_URL` /
     `UPSTASH_REDIS_REST_TOKEN`.
   - If several apps share one database, give each its own
     `RATE_LIMIT_PREFIX`.
3. **Access control.** Set `AUTH_PASSWORD` + `AUTH_SECRET`, or replace
   `getAuth()` in `src/lib/auth/index.ts` with your identity provider. Use
   `AI_PUBLIC_ACK=true` only if anonymous AI use is intended *and* step 1's
   credit limit is in place.
4. **Domain and HSTS.** Add the custom domain in the host. The app sends
   `Strict-Transport-Security: max-age=31536000` for its own host. When
   *every* subdomain of the registrable domain serves HTTPS, you can add
   `; includeSubDomains` in `next.config.ts`. Add `; preload` and submit to
   hstspreload.org only as a deliberate, long-term decision: removal takes
   months.
5. **Template repository name (template only).** The GitHub repository is
   `Mosijabb/AppTemplate`, but the product name is "MosiTemplate". Renaming
   is a GitHub settings action: Repository → Settings → General → Repository
   name. GitHub redirects the old URL. After renaming, update
   `siteConfig.repositoryUrl` in `src/config/site.ts` and the `git remote`
   URLs. Until then, `repositoryUrl` points at the real current remote, which
   is correct.
6. **Rotate any credential that was ever committed, pasted or shared** (this
   is a dashboard action; the template contains none).

## 3. Migrations

None. The template ships no database. If a fork adds one: generate migration
files offline, test them on a disposable local database, and apply them as a
separate, reviewed deploy step before the code that needs them.

## 4. Pre-deploy verification

Run from a clean checkout. No step calls OpenRouter or Upstash, because both
are mocked in tests.

```bash
npm ci
npm run typecheck
npm run lint
npm run test                      # Vitest: unit, route, limiter, auth, CSP
npm run build                     # must list only the manifest as static
npx playwright install chromium   # once
npm run start -- -p 3103 &        # production server
E2E_BASE_URL=http://localhost:3103 npx playwright test   # E2E + axe + CSP checks
```

After deploying (Preview first):

- `curl -sI https://<host>/` should show `content-security-policy` with
  `'nonce-…'` (different on each request), `strict-transport-security`, and
  no `x-powered-by`.
- `curl -s https://<host>/api/ai/status` should return `configured: true`
  when AI is meant to be on.
- When signed out, `POST /api/ai/chat` should return 401 (auth configured) or
  503 (no auth, no `AI_PUBLIC_ACK`).
- Sign in on `/login`, send one Playground message, and check that the reply
  streams and that the OpenRouter dashboard shows the usage on the right key.
- Send more requests than `RATE_LIMIT_MAX` within one window. Expect a 429
  with `Retry-After`, from two different instances or regions if possible
  (this proves the Upstash limiter is shared).

## 5. Rollback

- **Code:** Vercel → Deployments → choose the previous good deployment →
  "Instant Rollback" (or `vercel rollback`). There is no database, so code
  rollback is always safe.
- **Turn AI off immediately:** set `AI_API_ENABLED=false` and redeploy. All
  `/api/ai/*` routes then return 503 and no provider call is made. For a
  faster cut that needs no redeploy, revoke or disable the key in the
  OpenRouter dashboard; provider 401s map to a generic 503.
- **Revoke every session:** rotate `AUTH_SECRET` (or `AUTH_PASSWORD`) and
  redeploy.
- **Rate limiter outage:** if Upstash is down, AI routes fail closed with 503.
  Non-AI pages keep working. Do not switch to `RATE_LIMIT_PERSISTENT` on
  Vercel, because it is ignored there by design.
- **CSP regression** (a third-party script blocked): add the origin to the
  directive in `src/lib/security/csp.ts` and redeploy. Do not add
  `'unsafe-inline'` to `script-src`.
