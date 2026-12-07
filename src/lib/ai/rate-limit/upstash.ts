import { AppError } from "@/lib/errors/app-error";
import { ERROR_CODES } from "@/lib/errors/error-codes";

import type {
  RateLimitPolicy,
  RateLimitResult,
  RateLimiter,
  RateLimitSubject,
} from "./types";

/**
 * Shared-store rate limiter over the Upstash Redis REST API.
 *
 * Zero dependencies: one `fetch` per hit. Works anywhere `fetch` exists
 * (Vercel Node/Edge functions, `next start`), and with any server that speaks
 * the Upstash REST protocol (Upstash, Vercel's Upstash/KV integration, or a
 * self-hosted `serverless-redis-http` proxy).
 *
 * ## Algorithm: fixed window, atomic
 *
 * A single Lua script runs `INCR` and (on the first hit of a window) `PEXPIRE`
 * server-side, then returns the count and the remaining TTL. Redis executes a
 * script atomically, so two concurrent requests can never both read the same
 * count — the property the `RateLimiter` contract requires. (A REST pipeline
 * would not be enough: Upstash pipelines are not transactional.) The script
 * also repairs a key that somehow lost its TTL, so a bucket can never become
 * permanent.
 *
 * ## Failure mode: closed
 *
 * If the store is unreachable, slow (timeout), returns a non-2xx status or an
 * error payload, `hit()` throws a 503 `SERVICE_DISABLED` `AppError`. Requests
 * are refused rather than let through unmetered — an AI route that fails open
 * is a billing incident. The token is never included in errors or logs.
 */

/**
 * KEYS[1] = bucket key, ARGV[1] = window in ms.
 * Returns { count, ttlMs }.
 */
export const FIXED_WINDOW_SCRIPT = [
  "local count = redis.call('INCR', KEYS[1])",
  "if count == 1 then redis.call('PEXPIRE', KEYS[1], ARGV[1]) end",
  "local ttl = redis.call('PTTL', KEYS[1])",
  "if ttl < 0 then redis.call('PEXPIRE', KEYS[1], ARGV[1]); ttl = tonumber(ARGV[1]) end",
  "return { count, ttl }",
].join("\n");

export interface UpstashRateLimiterOptions {
  /** REST URL, e.g. `https://<id>.upstash.io`. */
  url: string;
  /** REST token (secret). */
  token: string;
  /** Key namespace (`RATE_LIMIT_PREFIX`). */
  prefix: string;
  /** Abort the store call after this many ms (fail closed). Default 3000. */
  timeoutMs?: number;
  /** Injected for tests. */
  fetch?: typeof fetch;
  /** Injected for tests. */
  clock?: () => number;
}

/** Longest subject value written into a key; longer values are truncated. */
const MAX_KEY_PART = 256;

export class UpstashRateLimiter implements RateLimiter {
  private readonly endpoint: string;
  private readonly fetchImpl: typeof fetch;
  private readonly clock: () => number;
  private readonly timeoutMs: number;

  constructor(private readonly options: UpstashRateLimiterOptions) {
    this.endpoint = options.url.replace(/\/+$/, "");
    this.fetchImpl = options.fetch ?? fetch;
    this.clock = options.clock ?? Date.now;
    this.timeoutMs = options.timeoutMs ?? 3_000;
  }

  async hit(subject: RateLimitSubject, policy: RateLimitPolicy): Promise<RateLimitResult> {
    const key = this.key(subject, policy);
    const result = await this.command([
      "EVAL",
      FIXED_WINDOW_SCRIPT,
      "1",
      key,
      String(policy.windowMs),
    ]);

    if (
      !Array.isArray(result) ||
      result.length < 2 ||
      !Number.isFinite(Number(result[0])) ||
      !Number.isFinite(Number(result[1]))
    ) {
      throw storeUnavailable("unexpected EVAL result shape");
    }

    const used = Number(result[0]);
    const ttlMs = Math.max(0, Number(result[1]));
    const remaining = Math.max(0, policy.limit - used);
    const allowed = used <= policy.limit;
    return {
      allowed,
      used,
      remaining,
      resetAt: this.clock() + ttlMs,
      limited: !allowed,
    };
  }

  async reset(subject: RateLimitSubject, policy?: Pick<RateLimitPolicy, "bucket">): Promise<void> {
    await this.command(["DEL", this.key(subject, policy ?? {})]);
  }

  /** Namespaced key: `<prefix>:rl:<bucket>:<type>:<value>`. */
  key(subject: RateLimitSubject, policy: Pick<RateLimitPolicy, "bucket">): string {
    const bucket = policy.bucket ?? "default";
    const value = String(subject.value).slice(0, MAX_KEY_PART);
    return `${this.options.prefix}:rl:${bucket}:${subject.type}:${value}`;
  }

  private async command(args: string[]): Promise<unknown> {
    let response: Response;
    try {
      response = await this.fetchImpl(this.endpoint, {
        method: "POST",
        headers: {
          Authorization: `Bearer ${this.options.token}`,
          "Content-Type": "application/json",
        },
        body: JSON.stringify(args),
        signal: AbortSignal.timeout(this.timeoutMs),
        cache: "no-store",
      });
    } catch (error) {
      const name = error instanceof Error ? error.name : "unknown";
      throw storeUnavailable(`request failed (${name})`);
    }

    let payload: unknown;
    try {
      payload = await response.json();
    } catch {
      throw storeUnavailable(`HTTP ${response.status}, non-JSON body`);
    }

    const body = payload as { result?: unknown; error?: unknown } | null;
    if (!response.ok || !body || typeof body !== "object" || body.error !== undefined) {
      // The store's error text is safe to log (it never echoes the token), but
      // keep it out of the client-facing message.
      const detail = typeof body?.error === "string" ? body.error.slice(0, 200) : "no detail";
      throw storeUnavailable(`HTTP ${response.status}: ${detail}`);
    }
    return body.result;
  }
}

function storeUnavailable(reason: string): AppError {
  return new AppError({
    code: ERROR_CODES.SERVICE_DISABLED,
    message: "Rate limiting is temporarily unavailable. Please try again shortly.",
    details: { limiter: "upstash", reason },
  });
}

/**
 * Read Upstash REST credentials from the environment.
 *
 * Accepts the Upstash names (`UPSTASH_REDIS_REST_URL` / `_TOKEN`) and, as a
 * fallback, the names Vercel's Upstash (KV) marketplace integration injects
 * (`KV_REST_API_URL` / `KV_REST_API_TOKEN`). Returns `null` unless a complete
 * pair is present; a half-configured pair is reported by env validation.
 */
export function resolveUpstashCredentials(
  env: NodeJS.ProcessEnv = process.env
): { url: string; token: string } | null {
  const pairs: Array<[string | undefined, string | undefined]> = [
    [env.UPSTASH_REDIS_REST_URL, env.UPSTASH_REDIS_REST_TOKEN],
    [env.KV_REST_API_URL, env.KV_REST_API_TOKEN],
  ];
  for (const [rawUrl, rawToken] of pairs) {
    const url = rawUrl?.trim();
    const token = rawToken?.trim();
    if (url && token) {
      return { url, token };
    }
  }
  return null;
}

export function createUpstashRateLimiter(options: UpstashRateLimiterOptions): RateLimiter {
  return new UpstashRateLimiter(options);
}
