import { beforeEach, describe, expect, it, vi } from "vitest";

const cookieJar = new Map<string, string>();
vi.mock("next/headers", () => ({
  cookies: async () => ({
    get: (name: string) => (cookieJar.has(name) ? { name, value: cookieJar.get(name)! } : undefined),
  }),
}));

import { getAiAccessState, requireAiAccess } from "@/lib/ai/access";
import { createSessionToken, resolvePasswordAuthConfig } from "@/lib/auth/password-session";

const authEnv = {
  AUTH_PASSWORD: "correct horse battery staple",
  AUTH_SECRET: "s".repeat(40),
};

const env = (values: Record<string, string>) => values as unknown as NodeJS.ProcessEnv;

describe("requireAiAccess", () => {
  beforeEach(() => cookieJar.clear());

  it("refuses when AI is disabled (the default)", async () => {
    await expect(requireAiAccess(env({}))).rejects.toMatchObject({ code: "SERVICE_DISABLED", status: 503 });
  });

  it("allows anonymous access outside production when no auth is configured", async () => {
    await expect(requireAiAccess(env({ AI_API_ENABLED: "true", NODE_ENV: "development" }))).resolves.toEqual({
      user: null,
    });
  });

  it("refuses anonymous public AI in production unless AI_PUBLIC_ACK=true", async () => {
    const prod = { AI_API_ENABLED: "true", NODE_ENV: "production" };
    const refused = await requireAiAccess(env(prod)).catch((error: unknown) => error);
    expect(refused).toMatchObject({ code: "SERVICE_DISABLED", status: 503 });
    // The reason is in details (logs), not in the client message.
    expect((refused as Error).message).not.toContain("AI_PUBLIC_ACK");
    expect((refused as { details?: { reason?: string } }).details?.reason).toContain("AI_PUBLIC_ACK");

    await expect(requireAiAccess(env({ ...prod, AI_PUBLIC_ACK: "true" }))).resolves.toEqual({ user: null });
  });

  it("requires a signed-in user when auth is configured, in every environment", async () => {
    for (const NODE_ENV of ["development", "production"]) {
      cookieJar.clear();
      const e = env({ ...authEnv, AI_API_ENABLED: "true", AI_PUBLIC_ACK: "true", NODE_ENV });
      await expect(requireAiAccess(e)).rejects.toMatchObject({ code: "UNAUTHENTICATED", status: 401 });

      const config = resolvePasswordAuthConfig(e)!;
      cookieJar.set(NODE_ENV === "production" ? "__Host-session" : "session", createSessionToken(config));
      const access = await requireAiAccess(e);
      expect(access.user?.id).toMatch(/^password-session:/);
    }
  });
});

describe("getAiAccessState", () => {
  beforeEach(() => cookieJar.clear());

  it("reports whether auth is required and whether the visitor is signed in", async () => {
    expect(await getAiAccessState(env({}))).toEqual({ authRequired: false, signedIn: false });
    const e = env({ ...authEnv, NODE_ENV: "development" });
    expect(await getAiAccessState(e)).toEqual({ authRequired: true, signedIn: false });
    cookieJar.set("session", createSessionToken(resolvePasswordAuthConfig(e)!));
    expect(await getAiAccessState(e)).toEqual({ authRequired: true, signedIn: true });
  });
});
