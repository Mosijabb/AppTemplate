import { afterEach, beforeEach, describe, expect, it } from "vitest";

import { DELETE, POST } from "@/app/api/auth/session/route";
import { __resetRateLimitersForTesting } from "@/lib/ai/rate-limit";

const PASSWORD = "correct horse battery staple";

function login(body: unknown, headers: Record<string, string> = {}): Request {
  return new Request("http://localhost/api/auth/session", {
    method: "POST",
    headers: { "content-type": "application/json", "x-real-ip": "198.51.100.1", ...headers },
    body: JSON.stringify(body),
  });
}

describe("/api/auth/session", () => {
  const originalEnv = { ...process.env };

  beforeEach(() => {
    __resetRateLimitersForTesting();
    process.env = {
      ...originalEnv,
      NODE_ENV: "test",
      AUTH_PASSWORD: PASSWORD,
      AUTH_SECRET: "s".repeat(40),
    } as NodeJS.ProcessEnv;
  });

  afterEach(() => {
    process.env = originalEnv;
    __resetRateLimitersForTesting();
  });

  it("returns 404 when the password adapter is not configured", async () => {
    delete process.env.AUTH_PASSWORD;
    const res = await POST(login({ password: PASSWORD }));
    expect(res.status).toBe(404);
  });

  it("sets an HttpOnly session cookie on the right password", async () => {
    const res = await POST(login({ password: PASSWORD }));
    expect(res.status).toBe(204);
    const cookie = res.headers.get("set-cookie") ?? "";
    expect(cookie).toMatch(/^session=v1\./);
    expect(cookie).toMatch(/HttpOnly/i);
    expect(cookie).toMatch(/SameSite=lax/i);
  });

  it("rejects a wrong password with 401 and no cookie", async () => {
    const res = await POST(login({ password: "nope" }));
    expect(res.status).toBe(401);
    expect(res.headers.get("set-cookie")).toBeNull();
    expect((await res.json()).error.message).toBe("Incorrect password.");
  });

  it("requires a JSON content type (CSRF guard)", async () => {
    const res = await POST(
      new Request("http://localhost/api/auth/session", {
        method: "POST",
        headers: { "content-type": "application/x-www-form-urlencoded" },
        body: `password=${PASSWORD}`,
      })
    );
    expect(res.status).toBe(415);
  });

  it("throttles repeated failures per IP (429 + Retry-After), independent of the AI bucket", async () => {
    for (let i = 0; i < 10; i += 1) {
      expect((await POST(login({ password: "wrong" }))).status).toBe(401);
    }
    const blocked = await POST(login({ password: PASSWORD }));
    expect(blocked.status).toBe(429);
    expect(Number(blocked.headers.get("retry-after"))).toBeGreaterThan(0);

    // Another client is unaffected.
    const other = await POST(login({ password: PASSWORD }, { "x-real-ip": "198.51.100.2" }));
    expect(other.status).toBe(204);
  });

  it("DELETE clears the cookie", async () => {
    const res = await DELETE(
      new Request("http://localhost/api/auth/session", {
        method: "DELETE",
        headers: { "content-type": "application/json" },
      })
    );
    expect(res.status).toBe(204);
    expect(res.headers.get("set-cookie")).toMatch(/session=;.*Max-Age=0/i);
  });
});
