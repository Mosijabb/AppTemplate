import { describe, expect, it } from "vitest";

import { formatEnvReport, validateServerEnv } from "@/lib/env/validate";

const env = (values: Record<string, string | undefined>) => values as NodeJS.ProcessEnv;

describe("validateServerEnv", () => {
  it("accepts an empty environment (AI disabled, defaults everywhere)", () => {
    const result = validateServerEnv(env({}));
    expect(result.ok).toBe(true);
    expect(result.errors).toEqual([]);
  });

  it("treats blank values (as copied from .env.example) as unset", () => {
    const result = validateServerEnv(env({ OPENROUTER_API_KEY: "", OPENROUTER_TIMEOUT_MS: " " }));
    expect(result.ok).toBe(true);
  });

  it("rejects malformed numbers, booleans and URLs with the variable name", () => {
    const result = validateServerEnv(
      env({
        RATE_LIMIT_MAX: "ten",
        MAX_CHAT_TOKENS: "0",
        AI_API_ENABLED: "yes",
        OPENROUTER_SITE_URL: "not a url",
      })
    );
    expect(result.ok).toBe(false);
    const joined = result.errors.join("\n");
    expect(joined).toContain("RATE_LIMIT_MAX");
    expect(joined).toContain("MAX_CHAT_TOKENS");
    expect(joined).toContain("AI_API_ENABLED");
    expect(joined).toContain("OPENROUTER_SITE_URL");
  });

  it("requires a key and an allowlisted default when AI is enabled", () => {
    const result = validateServerEnv(
      env({
        AI_API_ENABLED: "true",
        OPENROUTER_DEFAULT_MODEL: "x/y",
        OPENROUTER_ALLOWED_MODELS: "a/b",
      })
    );
    expect(result.ok).toBe(false);
    expect(result.errors.join("\n")).toMatch(/OPENROUTER_API_KEY is required/);
    expect(result.errors.join("\n")).toMatch(/not listed in OPENROUTER_ALLOWED_MODELS/);
  });

  it("accepts a complete AI configuration", () => {
    const result = validateServerEnv(
      env({
        AI_API_ENABLED: "true",
        OPENROUTER_API_KEY: "sk-test-not-real",
        OPENROUTER_ALLOWED_MODELS: "a/b,c/d",
      })
    );
    expect(result.ok).toBe(true);
  });

  it("flags secret-looking NEXT_PUBLIC_ variables without printing their value", () => {
    const result = validateServerEnv(env({ NEXT_PUBLIC_OPENROUTER_API_KEY: "sk-leak-canary" }));
    expect(result.ok).toBe(false);
    const report = formatEnvReport(result);
    expect(report).toContain("NEXT_PUBLIC_OPENROUTER_API_KEY");
    expect(report).not.toContain("sk-leak-canary");
  });

  it("never echoes the API key value", () => {
    const result = validateServerEnv(
      env({ AI_API_ENABLED: "true", OPENROUTER_API_KEY: "sk-secret-canary", RATE_LIMIT_MAX: "x" })
    );
    expect(formatEnvReport(result)).not.toContain("sk-secret-canary");
  });

  it("warns (not errors) about an implicit allowlist and the in-process limiter in production", () => {
    const result = validateServerEnv(
      env({
        NODE_ENV: "production",
        AI_API_ENABLED: "true",
        OPENROUTER_API_KEY: "sk-test-not-real",
        RATE_LIMIT_PERSISTENT: "true",
      })
    );
    expect(result.ok).toBe(true);
    // Implicit allowlist + in-process limiter + (new) public-AI-without-auth.
    expect(result.warnings).toHaveLength(3);
    expect(result.warnings.join("\n")).toContain("RATE_LIMIT_PERSISTENT");
    expect(result.warnings.join("\n")).toContain("AI_PUBLIC_ACK");
  });

  it("requires Upstash URL and token together, and https", () => {
    const half = validateServerEnv(env({ UPSTASH_REDIS_REST_URL: "https://x.upstash.io" }));
    expect(half.ok).toBe(false);
    expect(half.errors.join("\n")).toContain("UPSTASH_REDIS_REST_TOKEN");

    const insecure = validateServerEnv(
      env({ UPSTASH_REDIS_REST_URL: "http://x.upstash.io", UPSTASH_REDIS_REST_TOKEN: "secret-token-value" })
    );
    expect(insecure.ok).toBe(false);
    expect(insecure.errors.join("\n")).not.toContain("secret-token-value");

    const local = validateServerEnv(
      env({ UPSTASH_REDIS_REST_URL: "http://localhost:8079", UPSTASH_REDIS_REST_TOKEN: "t" })
    );
    expect(local.ok).toBe(true);
  });

  it("does not warn about the limiter when a shared store is configured", () => {
    const result = validateServerEnv(
      env({
        NODE_ENV: "production",
        AI_API_ENABLED: "true",
        OPENROUTER_API_KEY: "sk-test-not-real",
        OPENROUTER_ALLOWED_MODELS: "openrouter/free",
        UPSTASH_REDIS_REST_URL: "https://x.upstash.io",
        UPSTASH_REDIS_REST_TOKEN: "t",
        AUTH_PASSWORD: "correct horse battery",
        AUTH_SECRET: "x".repeat(32),
      })
    );
    expect(result).toEqual({ ok: true, errors: [], warnings: [] });
  });

  it("warns that Vercel ignores RATE_LIMIT_PERSISTENT without a shared store", () => {
    const result = validateServerEnv(
      env({
        NODE_ENV: "production",
        VERCEL: "1",
        AI_API_ENABLED: "true",
        OPENROUTER_API_KEY: "sk-test-not-real",
        RATE_LIMIT_PERSISTENT: "true",
      })
    );
    expect(result.warnings.join("\n")).toMatch(/Vercel/);
  });

  it("validates the auth pair, secret length and (in production) password length", () => {
    expect(validateServerEnv(env({ AUTH_PASSWORD: "long enough password" })).ok).toBe(false);
    expect(
      validateServerEnv(env({ AUTH_PASSWORD: "long enough password", AUTH_SECRET: "short" })).errors.join("\n")
    ).toContain("AUTH_SECRET");
    const weak = env({ AUTH_PASSWORD: "short", AUTH_SECRET: "y".repeat(40) });
    expect(validateServerEnv(weak).ok).toBe(true);
    expect(validateServerEnv({ ...weak, NODE_ENV: "production" } as NodeJS.ProcessEnv).ok).toBe(false);
    // Values are never echoed.
    expect(formatEnvReport(validateServerEnv({ ...weak, NODE_ENV: "production" } as NodeJS.ProcessEnv))).not.toContain(
      "y".repeat(40)
    );
  });

  it("warns when AI is served publicly on purpose (AI_PUBLIC_ACK) so a spend cap is set", () => {
    const result = validateServerEnv(
      env({
        NODE_ENV: "production",
        AI_API_ENABLED: "true",
        AI_PUBLIC_ACK: "true",
        OPENROUTER_API_KEY: "sk-test-not-real",
        OPENROUTER_ALLOWED_MODELS: "openrouter/free",
        UPSTASH_REDIS_REST_URL: "https://x.upstash.io",
        UPSTASH_REDIS_REST_TOKEN: "t",
      })
    );
    expect(result.ok).toBe(true);
    expect(result.warnings.join("\n")).toMatch(/credit limit/);
  });
});
