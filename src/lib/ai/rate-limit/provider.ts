import type { RateLimiter } from "./types";
import { createUpstashRateLimiter, resolveUpstashCredentials } from "./upstash";

/**
 * Customization point: the shared-store rate limiter for production.
 *
 * Built in: an Upstash Redis REST limiter (`upstash.ts`, zero dependencies),
 * enabled automatically when `UPSTASH_REDIS_REST_URL` + `UPSTASH_REDIS_REST_TOKEN`
 * (or Vercel's `KV_REST_API_URL` + `KV_REST_API_TOKEN`) are set. This is what
 * makes the limit real on Vercel/serverless/multi-instance deployments.
 *
 * To use a different store, return your own `RateLimiter` here. Requirements:
 *  - `hit()` must check and increment atomically (Lua script / `MULTI`, a
 *    single SQL `UPDATE … RETURNING`, …).
 *  - Keys should be namespaced with `RATE_LIMIT_PREFIX` and `policy.bucket`.
 *  - It must fail closed: if the store is unreachable, throw (the route turns
 *    that into a 503) rather than allowing the request.
 *
 * Returning `null` keeps the default behaviour: in-memory limiter outside
 * production; in production the AI routes stay disabled (503) unless
 * `RATE_LIMIT_PERSISTENT=true` on a single long-running Node process.
 */
export function createSharedRateLimiter(env: NodeJS.ProcessEnv = process.env): RateLimiter | null {
  const credentials = resolveUpstashCredentials(env);
  if (!credentials) {
    return null;
  }
  return createUpstashRateLimiter({
    ...credentials,
    prefix: env.RATE_LIMIT_PREFIX?.trim() || "ai",
  });
}
