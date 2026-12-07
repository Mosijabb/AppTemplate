import { fail } from "@/lib/api/response";
import { appErrors } from "@/lib/errors/app-error";

import { getProductionRateLimiter, resolveRateLimitConfig } from "./config";
import type { RateLimitSubject } from "./types";

/**
 * Best-effort client IP for rate limiting.
 *
 * Trust model: these headers are only trustworthy when a proxy you control
 * overwrites them (Vercel does; so does a correctly configured nginx/Caddy that
 * sets `X-Real-IP $remote_addr`). If the app is exposed directly, a caller can
 * forge them and pick their own bucket — put a trusted proxy in front, or key
 * the limit on an authenticated user id instead (see `RateLimitSubject`).
 *
 * `x-real-ip` is preferred because proxies set it to the peer address, whereas
 * the *first* `x-forwarded-for` entry is whatever the client originally sent
 * when a proxy appends rather than overwrites.
 */
export function getClientIp(req: Request): string {
  return (
    req.headers.get("x-real-ip")?.trim() ||
    req.headers.get("x-forwarded-for")?.split(",")[0]?.trim() ||
    "unknown"
  );
}

/** Default subject: the client IP. Swap for `{ type: "user", value: id }` once auth exists. */
export function resolveRateLimitSubject(req: Request): RateLimitSubject {
  return { type: "ip", value: getClientIp(req) };
}

/**
 * Apply the AI rate limit to a request.
 *
 * Returns `null` when the request may proceed, or a ready-to-return 429
 * response (standard error envelope + `Retry-After` / `X-RateLimit-*`).
 * Throws `SERVICE_DISABLED` when AI is off or no acceptable limiter exists —
 * let the route's error handler turn that into a 503.
 *
 * All AI routes share one budget per subject, so a caller cannot multiply
 * their allowance by spreading requests across endpoints.
 */
export async function enforceRateLimit(
  req: Request,
  options: { requestId?: string; subject?: RateLimitSubject } = {}
): Promise<Response | null> {
  const limiter = getProductionRateLimiter();
  const { policy } = resolveRateLimitConfig();
  const subject = options.subject ?? resolveRateLimitSubject(req);
  const result = await limiter.hit(subject, policy);

  if (result.allowed) {
    return null;
  }

  const retryAfter = Math.max(1, Math.ceil((result.resetAt - Date.now()) / 1000));
  const headers: Record<string, string> = {
    "Retry-After": String(retryAfter),
    "X-RateLimit-Limit": String(policy.limit),
    "X-RateLimit-Remaining": String(result.remaining),
    "X-RateLimit-Reset": String(result.resetAt),
  };
  if (options.requestId) {
    headers["X-Request-Id"] = options.requestId;
  }
  return fail(
    appErrors.rateLimit("Too many AI requests. Please wait a moment and try again."),
    { headers }
  );
}
