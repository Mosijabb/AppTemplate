/**
 * Barrel for the AI rate-limiting layer.
 *
 * Consumers should use `getProductionRateLimiter` (the only safe entry point)
 * rather than constructing a `RateLimiter` directly.
 */
export { InMemoryRateLimiter, createInMemoryRateLimiter } from "./in-memory";
export {
  __resetRateLimitersForTesting,
  describeRateLimitConfig,
  getProductionRateLimiter,
  getRateLimiterBackend,
  resolveRateLimitConfig,
  type ResolvedRateLimitConfig,
} from "./config";
export { enforceRateLimit, getClientIp, resolveRateLimitSubject } from "./enforce";
export { createSharedRateLimiter } from "./provider";
export {
  UpstashRateLimiter,
  createUpstashRateLimiter,
  resolveUpstashCredentials,
  type UpstashRateLimiterOptions,
} from "./upstash";
export type {
  RateLimitFactory,
  RateLimitPolicy,
  RateLimitResult,
  RateLimiter,
  RateLimitSubject,
} from "./types";
