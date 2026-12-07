import { describe, expect, it } from "vitest";

import {
  createPasswordAuth,
  createSessionToken,
  resolvePasswordAuthConfig,
  sessionCookie,
  sessionCookieName,
  verifyPassword,
  verifySessionToken,
  type PasswordAuthConfig,
} from "@/lib/auth/password-session";

const config: PasswordAuthConfig = {
  password: "correct horse battery staple",
  secret: "s".repeat(40),
  secureCookie: true,
  maxAgeSeconds: 3600,
};

describe("resolvePasswordAuthConfig", () => {
  it("is disabled unless both AUTH_PASSWORD and AUTH_SECRET are set", () => {
    expect(resolvePasswordAuthConfig({} as NodeJS.ProcessEnv)).toBeNull();
    expect(resolvePasswordAuthConfig({ AUTH_PASSWORD: "x" } as NodeJS.ProcessEnv)).toBeNull();
    expect(resolvePasswordAuthConfig({ AUTH_SECRET: "x" } as NodeJS.ProcessEnv)).toBeNull();
  });

  it("uses Secure + __Host- cookies in production only", () => {
    const prod = resolvePasswordAuthConfig({
      AUTH_PASSWORD: "p",
      AUTH_SECRET: "s",
      NODE_ENV: "production",
    } as NodeJS.ProcessEnv)!;
    const dev = resolvePasswordAuthConfig({
      AUTH_PASSWORD: "p",
      AUTH_SECRET: "s",
      NODE_ENV: "development",
    } as NodeJS.ProcessEnv)!;
    expect(sessionCookieName(prod)).toBe("__Host-session");
    expect(sessionCookie(prod, "t").options.secure).toBe(true);
    expect(sessionCookieName(dev)).toBe("session");
    expect(sessionCookie(dev, "t").options.secure).toBe(false);
  });
});

describe("password + session tokens", () => {
  it("verifies the right password only", () => {
    expect(verifyPassword(config, "correct horse battery staple")).toBe(true);
    expect(verifyPassword(config, "wrong")).toBe(false);
    expect(verifyPassword(config, "")).toBe(false);
  });

  it("round-trips a token into a user with a per-login session id", () => {
    const a = verifySessionToken(config, createSessionToken(config));
    const b = verifySessionToken(config, createSessionToken(config));
    expect(a?.id).toMatch(/^password-session:/);
    expect(a?.id).not.toBe(b?.id);
  });

  it("rejects expired, tampered, malformed and foreign tokens", () => {
    const now = 1_700_000_000_000;
    const token = createSessionToken(config, now);
    expect(verifySessionToken(config, token, now + 3_599_000)).not.toBeNull();
    expect(verifySessionToken(config, token, now + 3_601_000)).toBeNull();

    const [v, exp, sid, sig] = token.split(".");
    expect(verifySessionToken(config, `${v}.${Number(exp) + 999_999}.${sid}.${sig}`, now)).toBeNull();
    expect(verifySessionToken(config, `${v}.${exp}.${sid}.${sig!.slice(0, -2)}AA`, now)).toBeNull();
    expect(verifySessionToken(config, "garbage", now)).toBeNull();
    expect(verifySessionToken(config, undefined, now)).toBeNull();
    expect(verifySessionToken(config, "x".repeat(2000), now)).toBeNull();

    // Signed with another secret, or before a password rotation.
    expect(verifySessionToken({ ...config, secret: "t".repeat(40) }, token, now)).toBeNull();
    expect(verifySessionToken({ ...config, password: "rotated password!" }, token, now)).toBeNull();
  });

  it("sets HttpOnly, SameSite=Lax cookies and expires them on sign-out", () => {
    const set = sessionCookie(config, "token");
    expect(set.options).toMatchObject({ httpOnly: true, sameSite: "lax", path: "/", maxAge: 3600 });
    const cleared = sessionCookie(config, null);
    expect(cleared.value).toBe("");
    expect(cleared.options.maxAge).toBe(0);
  });
});

describe("createPasswordAuth (Auth contract)", () => {
  it("resolves the session from the cookie and guards requireUser", async () => {
    const token = createSessionToken(config);
    const signedIn = createPasswordAuth(config, async (name) =>
      name === "__Host-session" ? token : undefined
    );
    expect((await signedIn.getSession()).user).not.toBeNull();
    await expect(signedIn.requireUser()).resolves.toMatchObject({ id: expect.any(String) });

    const anonymous = createPasswordAuth(config, async () => undefined);
    expect((await anonymous.getSession()).user).toBeNull();
    await expect(anonymous.requireUser()).rejects.toMatchObject({ code: "UNAUTHENTICATED", status: 401 });
  });
});
