import { createInMemoryRateLimiter } from "./in-memory";
import { createSharedRateLimiter } from "./provider";
import { resolveUpstashCredentials } from "./upstash";
import { appErrors } from "@/lib/errors/app-error";
import type {
  RateLimitFactory,
  RateLimitPolicy,
  RateLimiter,
} from "./types";

/**
 * Resolves the rate-limit configuration for the AI routes.
 *
 * The three independent switches below form one security gate. All three must
 * agree, and the *most restrictive* wins:
 *
 * 1. `AI_API_ENABLED`        — does the AI endpoint exist at all?
 * 2. `RATE_LIMIT_*`           — the configured policy.
 * 3. `RATE_LIMIT_PERSISTENT`  — can the limiter actually hold state across
 *                               serverless invocations?
 *
 * # Why production must not silently fall back
 *
 * An in-memory limiter on Vercel is **not a limiter**. Each function instance
 * has its own counter, so the real limit is `limit × concurrent instances` and
 * it resets on every cold start. An attacker does not need to find a hole; they
 * simply start enough parallel requests that no single instance is ever above
 * the threshold. Silently running that way is worse than refusing to start,
 * because it looks protected.
 *
 * So: without a shared store (Upstash REST env vars — see `provider.ts`) and
 * without `RATE_LIMIT_PERSISTENT=true`, we throw rather than fall back. There
 * is no "just warn" path at request time (startup validation does warn) — the
 * AI endpoints stay disabled (503) until a real limiter exists. `RATE_LIMIT_PERSISTENT=true` is an operator
 * assertion that in-process state persists (single long-running `next start`
 * process); never set it on serverless/multi-instance deployments.
 */
export interface ResolvedRateLimitConfig {
  policy: RateLimitPolicy;
  prefix: string;
  persistent: boolean;
  /** True when a shared store (Upstash REST credentials) is configured. */
  sharedStore: boolean;
  enabled: boolean;
  /** Human-readable explanation of the current state, for logs and status. */
  reason: string;
}

const DEFAULT_POLICY: RateLimitPolicy = {
  limit: 10,
  windowMs: 60_000,
};

export function resolveRateLimitConfig(env: NodeJS.ProcessEnv = process.env): ResolvedRateLimitConfig {
  const rateLimitMax = Number.parseInt(env.RATE_LIMIT_MAX ?? "10", 10);
  const rateLimitWindow = Number.parseInt(env.RATE_LIMIT_WINDOW_MS ?? "60000", 10);

  const policy: RateLimitPolicy =
    Number.isFinite(rateLimitMax) && rateLimitMax > 0 &&
    Number.isFinite(rateLimitWindow) && rateLimitWindow > 0
      ? { limit: rateLimitMax, windowMs: rateLimitWindow }
      : DEFAULT_POLICY;

  const persistent = (env.RATE_LIMIT_PERSISTENT ?? "false").toLowerCase() === "true";
  const prefix = env.RATE_LIMIT_PREFIX?.trim() || "ai";
  const enabled = env.AI_API_ENABLED?.toLowerCase() === "true";
  const sharedStore = resolveUpstashCredentials(env) !== null;

  return {
    policy: { ...policy, bucket: "ai" },
    prefix,
    persistent,
    sharedStore,
    enabled,
    reason: buildReason({ enabled, persistent, sharedStore }),
  };
}

function buildReason(args: { enabled: boolean; persistent: boolean; sharedStore: boolean }): string {
  if (!args.enabled) {
    return "AI_API_ENABLED is false; AI endpoints are not mounted.";
  }
  if (args.sharedStore) {
    return "AI endpoints enabled with the shared-store (Upstash REST) rate limiter.";
  }
  if (!args.persistent) {
    return "RATE_LIMIT_PERSISTENT is not true; refusing to enable AI endpoints in production without a persistent limiter.";
  }
  return "AI endpoints enabled with a persistent rate limiter.";
}

/**
 * Process-wide limiter instances.
 *
 * A limiter MUST outlive a single request: the original implementation built a
 * fresh in-memory limiter on every call, so every request started from an
 * empty counter and the limit was never reached. Both values are created
 * lazily and reused for the life of the process.
 */
let inMemorySingleton: RateLimiter | undefined;
let sharedLimiter: RateLimiter | null | undefined;

function getSharedLimiter(env: NodeJS.ProcessEnv): RateLimiter | null {
  if (sharedLimiter === undefined) {
    sharedLimiter = createSharedRateLimiter(env);
  }
  return sharedLimiter;
}

function getInMemoryLimiter(): RateLimiter {
  inMemorySingleton ??= createInMemoryRateLimiter();
  return inMemorySingleton;
}

/**
 * The process-wide limiter backend, independent of any feature flag.
 *
 * Resolution order:
 *  1. A shared-store limiter is configured (Upstash REST env vars, or your own
 *     in `provider.ts`) → use it. This is the only option that is correct on
 *     serverless / multi-instance deployments.
 *  2. Not production → the process-wide in-memory limiter.
 *  3. Production on Vercel (`VERCEL` is set) → throw `SERVICE_DISABLED`, even
 *     with `RATE_LIMIT_PERSISTENT=true`: Vercel Functions are serverless, so an
 *     in-memory counter cannot hold the limit there, whatever the flag says.
 *  4. Production + `RATE_LIMIT_PERSISTENT=true` → the in-memory limiter. The
 *     flag is the operator's assertion that limiter state persists across
 *     requests, which is only true for a single long-running Node process
 *     (`next start` on one VM/container).
 *  5. Production otherwise → throw `SERVICE_DISABLED` (no silent fallback).
 *
 * Used directly by non-AI limits (e.g. the sign-in throttle) and, behind the
 * `AI_API_ENABLED` gate, by `getProductionRateLimiter`.
 */
export function getRateLimiterBackend(env: NodeJS.ProcessEnv = process.env): RateLimiter {
  const shared = getSharedLimiter(env);
  if (shared) {
    return shared;
  }

  // Non-production: in-memory limiter is acceptable for local development.
  if (env.NODE_ENV !== "production") {
    return getInMemoryLimiter();
  }

  if (env.VERCEL) {
    throw appErrors.serviceDisabled(
      "No shared rate-limit store configured. On Vercel set UPSTASH_REDIS_REST_URL and UPSTASH_REDIS_REST_TOKEN (or connect the Upstash integration); an in-memory limit is not enforceable on serverless."
    );
  }

  // Production: must have a persistent limiter explicitly opted into.
  if (resolveRateLimitConfig(env).persistent) {
    return getInMemoryLimiter();
  }

  // Hard stop: no shared store and no explicit single-process opt-in.
  throw appErrors.serviceDisabled(
    "No persistent rate limiter configured. Set UPSTASH_REDIS_REST_URL/UPSTASH_REDIS_REST_TOKEN (or wire a store in src/lib/ai/rate-limit/provider.ts), or set RATE_LIMIT_PERSISTENT=true only on a single long-running Node process."
  );
}

/**
 * Get the limiter for the AI routes, or throw when AI is off or no acceptable
 * limiter exists.
 *
 * @internal This is the single choke point. Route handlers should call
 * `enforceRateLimit` (or this function) — never construct a limiter directly.
 */
export function getProductionRateLimiter(env: NodeJS.ProcessEnv = process.env): RateLimiter {
  const config = resolveRateLimitConfig(env);

  if (!config.enabled) {
    throw appErrors.serviceDisabled(
      "AI endpoints are disabled. Set AI_API_ENABLED=true to enable them."
    );
  }

  return getRateLimiterBackend(env);
}

/**
 * Test seam: drop the cached limiters (and optionally inject a shared one).
 *
 * Pass `undefined` to re-resolve `createSharedRateLimiter()` on next use.
 */
export function __resetRateLimitersForTesting(shared?: RateLimiter | null): void {
  inMemorySingleton = undefined;
  sharedLimiter = shared;
}

export function describeRateLimitConfig(env: NodeJS.ProcessEnv = process.env): string {
  const config = resolveRateLimitConfig(env);
  return [
    `sharedStore=${resolveUpstashCredentials(env) ? "upstash" : "none"}`,
    `AI_API_ENABLED=${env.AI_API_ENABLED ?? "false"}`,
    `RATE_LIMIT_MAX=${env.RATE_LIMIT_MAX ?? "10"}`,
    `RATE_LIMIT_WINDOW_MS=${env.RATE_LIMIT_WINDOW_MS ?? "60000"}`,
    `RATE_LIMIT_PERSISTENT=${env.RATE_LIMIT_PERSISTENT ?? "false"}`,
    `RATE_LIMIT_PREFIX=${config.prefix}`,
    `persistent=${config.persistent}`,
    `reason=${config.reason}`,
  ].join("\n");
}

export type { RateLimitFactory };
