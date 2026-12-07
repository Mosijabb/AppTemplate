import { NextRequest } from "next/server";
import { describe, expect, it } from "vitest";

import { API_CONTENT_SECURITY_POLICY, buildContentSecurityPolicy, createNonce } from "@/lib/security/csp";
import { config as proxyConfig, proxy } from "@/proxy";

function directive(policy: string, name: string): string {
  return policy.split(";").map((d) => d.trim()).find((d) => d.startsWith(`${name} `)) ?? "";
}

describe("buildContentSecurityPolicy", () => {
  it("uses a nonce + strict-dynamic for scripts and never 'unsafe-inline' in production", () => {
    const policy = buildContentSecurityPolicy({ nonce: "abc123==", isDev: false });
    const scripts = directive(policy, "script-src");
    expect(scripts).toContain("'nonce-abc123=='");
    expect(scripts).toContain("'strict-dynamic'");
    expect(scripts).not.toContain("'unsafe-inline'");
    expect(scripts).not.toContain("'unsafe-eval'");
    expect(directive(policy, "connect-src")).toBe("connect-src 'self'");
    expect(policy).toContain("object-src 'none'");
    expect(policy).toContain("frame-ancestors 'none'");
    expect(policy).toContain("base-uri 'self'");
  });

  it("adds only the dev-time allowances in development", () => {
    const policy = buildContentSecurityPolicy({ nonce: "n", isDev: true });
    expect(directive(policy, "script-src")).toContain("'unsafe-eval'");
    expect(directive(policy, "script-src")).not.toContain("'unsafe-inline'");
    expect(directive(policy, "connect-src")).toContain("ws:");
  });

  it("locks API responses down completely", () => {
    expect(API_CONTENT_SECURITY_POLICY).toBe("default-src 'none'; frame-ancestors 'none'");
  });
});

describe("createNonce", () => {
  it("returns 128-bit base64 values that differ per call", () => {
    const a = createNonce();
    const b = createNonce();
    expect(a).not.toBe(b);
    expect(a).toMatch(/^[A-Za-z0-9+/]{22}==$/);
  });
});

describe("proxy", () => {
  it("sets the same per-request nonce policy on the request (for Next) and the response", () => {
    const res = proxy(new NextRequest("http://localhost/dashboard"));
    const policy = res.headers.get("content-security-policy") ?? "";
    const nonce = /'nonce-([^']+)'/.exec(policy)?.[1];
    expect(nonce).toBeTruthy();
    // NextResponse.next({ request: { headers } }) forwards overridden request
    // headers via `x-middleware-request-*`.
    expect(res.headers.get("x-middleware-request-x-nonce")).toBe(nonce);
    expect(res.headers.get("x-middleware-request-content-security-policy")).toBe(policy);

    const second = proxy(new NextRequest("http://localhost/dashboard"));
    expect(second.headers.get("content-security-policy")).not.toBe(policy);
  });

  it("skips API routes, static assets and prefetches", () => {
    const matcher = proxyConfig.matcher[0]!;
    const re = new RegExp(`^${matcher.source}$`);
    expect(re.test("/dashboard")).toBe(true);
    expect(re.test("/")).toBe(true);
    expect(re.test("/api/ai/chat")).toBe(false);
    expect(re.test("/_next/static/chunks/x.js")).toBe(false);
    expect(matcher.missing.map((m) => m.key)).toEqual(["next-router-prefetch", "purpose"]);
  });
});
