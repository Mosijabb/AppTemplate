import { afterEach, describe, expect, it, vi } from "vitest";

import {
  __resetRateLimitersForTesting,
  getProductionRateLimiter,
  getRateLimiterBackend,
  InMemoryRateLimiter,
  resolveRateLimitConfig,
} from "@/lib/ai/rate-limit";
import { createSharedRateLimiter } from "@/lib/ai/rate-limit/provider";
import {
  FIXED_WINDOW_SCRIPT,
  UpstashRateLimiter,
  resolveUpstashCredentials,
} from "@/lib/ai/rate-limit/upstash";
import { AppError } from "@/lib/errors/app-error";

const TOKEN = "test-token-DO-NOT-LEAK";
const subject = { type: "ip", value: "203.0.113.7" } as const;
const policy = { limit: 2, windowMs: 60_000, bucket: "ai" };

function jsonResponse(body: unknown, status = 200): Response {
  return new Response(JSON.stringify(body), {
    status,
    headers: { "content-type": "application/json" },
  });
}

function limiterWith(fetchImpl: typeof fetch, clock = () => 1_000_000) {
  return new UpstashRateLimiter({
    url: "https://example-123.upstash.io/",
    token: TOKEN,
    prefix: "myapp",
    fetch: fetchImpl,
    clock,
  });
}

describe("UpstashRateLimiter", () => {
  it("sends one atomic EVAL (INCR + PEXPIRE) with bearer auth and a namespaced key", async () => {
    const fetchMock = vi.fn<typeof fetch>(async () => jsonResponse({ result: [1, 60_000] }));
    const limiter = limiterWith(fetchMock);

    const result = await limiter.hit(subject, policy);

    expect(fetchMock).toHaveBeenCalledTimes(1);
    const [url, init] = fetchMock.mock.calls[0]!;
    expect(url).toBe("https://example-123.upstash.io");
    expect(init?.method).toBe("POST");
    expect((init?.headers as Record<string, string>).Authorization).toBe(`Bearer ${TOKEN}`);
    expect(init?.signal).toBeInstanceOf(AbortSignal);
    const body = JSON.parse(String(init?.body)) as string[];
    expect(body).toEqual([
      "EVAL",
      FIXED_WINDOW_SCRIPT,
      "1",
      "myapp:rl:ai:ip:203.0.113.7",
      "60000",
    ]);
    // The script does the check-and-increment server-side.
    expect(FIXED_WINDOW_SCRIPT).toContain("INCR");
    expect(FIXED_WINDOW_SCRIPT).toContain("PEXPIRE");

    expect(result).toEqual({
      allowed: true,
      used: 1,
      remaining: 1,
      resetAt: 1_000_000 + 60_000,
      limited: false,
    });
  });

  it("denies once the stored count exceeds the limit", async () => {
    const fetchMock = vi.fn<typeof fetch>(async () => jsonResponse({ result: [3, 12_345] }));
    const result = await limiterWith(fetchMock).hit(subject, policy);
    expect(result.allowed).toBe(false);
    expect(result.limited).toBe(true);
    expect(result.remaining).toBe(0);
    expect(result.resetAt).toBe(1_000_000 + 12_345);
  });

  it("keeps different buckets apart for the same subject", async () => {
    const fetchMock = vi.fn<typeof fetch>(async () => jsonResponse({ result: [1, 1000] }));
    const limiter = limiterWith(fetchMock);
    await limiter.hit(subject, { limit: 1, windowMs: 1000, bucket: "auth-login" });
    await limiter.hit(subject, { limit: 1, windowMs: 1000 });
    const keys = fetchMock.mock.calls.map((call) => (JSON.parse(String(call[1]?.body)) as string[])[3]);
    expect(keys).toEqual(["myapp:rl:auth-login:ip:203.0.113.7", "myapp:rl:default:ip:203.0.113.7"]);
  });

  it("truncates oversized subject values in the key", async () => {
    const fetchMock = vi.fn<typeof fetch>(async () => jsonResponse({ result: [1, 1000] }));
    await limiterWith(fetchMock).hit({ type: "ip", value: "x".repeat(5000) }, policy);
    const key = (JSON.parse(String(fetchMock.mock.calls[0]![1]?.body)) as string[])[3]!;
    expect(key.length).toBeLessThan(300);
  });

  it("reset deletes the subject's key", async () => {
    const fetchMock = vi.fn<typeof fetch>(async () => jsonResponse({ result: 1 }));
    await limiterWith(fetchMock).reset(subject, { bucket: "ai" });
    expect(JSON.parse(String(fetchMock.mock.calls[0]![1]?.body))).toEqual([
      "DEL",
      "myapp:rl:ai:ip:203.0.113.7",
    ]);
  });

  describe("fails closed (503) and never leaks the token", () => {
    const cases: Array<[string, () => Promise<Response>]> = [
      ["network error", async () => { throw new TypeError("fetch failed"); }],
      ["timeout", async () => { throw new DOMException("timed out", "TimeoutError"); }],
      ["HTTP 401", async () => jsonResponse({ error: "WRONGPASS invalid password" }, 401)],
      ["HTTP 500 non-JSON", async () => new Response("<html>oops</html>", { status: 500 })],
      ["error payload on 200", async () => jsonResponse({ error: "ERR script error" })],
      ["unexpected result shape", async () => jsonResponse({ result: "OK" })],
    ];

    for (const [name, impl] of cases) {
      it(name, async () => {
        const limiter = limiterWith(vi.fn<typeof fetch>(impl));
        const error = await limiter.hit(subject, policy).then(
          () => null,
          (caught: unknown) => caught
        );
        expect(error).toBeInstanceOf(AppError);
        expect((error as AppError).code).toBe("SERVICE_DISABLED");
        expect((error as AppError).status).toBe(503);
        expect(JSON.stringify({ m: (error as AppError).message, d: (error as AppError).details })).not.toContain(TOKEN);
      });
    }
  });
});

describe("resolveUpstashCredentials", () => {
  it("returns null unless both URL and token are set", () => {
    expect(resolveUpstashCredentials({} as NodeJS.ProcessEnv)).toBeNull();
    expect(
      resolveUpstashCredentials({ UPSTASH_REDIS_REST_URL: "https://x.upstash.io" } as NodeJS.ProcessEnv)
    ).toBeNull();
  });

  it("reads the Upstash names", () => {
    expect(
      resolveUpstashCredentials({
        UPSTASH_REDIS_REST_URL: " https://x.upstash.io ",
        UPSTASH_REDIS_REST_TOKEN: "t",
      } as NodeJS.ProcessEnv)
    ).toEqual({ url: "https://x.upstash.io", token: "t" });
  });

  it("falls back to Vercel's KV_REST_API_* names", () => {
    expect(
      resolveUpstashCredentials({
        KV_REST_API_URL: "https://kv.upstash.io",
        KV_REST_API_TOKEN: "k",
      } as NodeJS.ProcessEnv)
    ).toEqual({ url: "https://kv.upstash.io", token: "k" });
  });
});

describe("shared-store wiring", () => {
  afterEach(() => {
    __resetRateLimitersForTesting();
  });

  const upstashEnv = {
    UPSTASH_REDIS_REST_URL: "https://x.upstash.io",
    UPSTASH_REDIS_REST_TOKEN: "t",
    RATE_LIMIT_PREFIX: "pfx",
  };

  it("createSharedRateLimiter returns the Upstash limiter when configured", () => {
    expect(createSharedRateLimiter({} as NodeJS.ProcessEnv)).toBeNull();
    expect(createSharedRateLimiter(upstashEnv as unknown as NodeJS.ProcessEnv)).toBeInstanceOf(
      UpstashRateLimiter
    );
  });

  it("production with Upstash configured uses it without RATE_LIMIT_PERSISTENT", () => {
    __resetRateLimitersForTesting();
    const limiter = getProductionRateLimiter({
      ...upstashEnv,
      NODE_ENV: "production",
      AI_API_ENABLED: "true",
    } as unknown as NodeJS.ProcessEnv);
    expect(limiter).toBeInstanceOf(UpstashRateLimiter);
  });

  it("on Vercel without a shared store, refuses even with RATE_LIMIT_PERSISTENT=true", () => {
    __resetRateLimitersForTesting();
    expect(() =>
      getRateLimiterBackend({
        NODE_ENV: "production",
        VERCEL: "1",
        RATE_LIMIT_PERSISTENT: "true",
      } as unknown as NodeJS.ProcessEnv)
    ).toThrow(/shared rate-limit store/);
  });

  it("single-process production with RATE_LIMIT_PERSISTENT=true falls back to in-memory", () => {
    __resetRateLimitersForTesting();
    expect(
      getRateLimiterBackend({ NODE_ENV: "production", RATE_LIMIT_PERSISTENT: "true" } as unknown as NodeJS.ProcessEnv)
    ).toBeInstanceOf(InMemoryRateLimiter);
  });

  it("reports the shared store in the resolved config", () => {
    expect(resolveRateLimitConfig(upstashEnv as unknown as NodeJS.ProcessEnv).sharedStore).toBe(true);
    expect(resolveRateLimitConfig({} as NodeJS.ProcessEnv).sharedStore).toBe(false);
  });
});
