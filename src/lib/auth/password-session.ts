import { createHash, createHmac, randomBytes, timingSafeEqual } from "node:crypto";

import { appErrors } from "@/lib/errors/app-error";
import type { Auth, Session, SessionUser } from "@/lib/contracts";

/**
 * Reference `Auth` adapter: one shared password → a signed session cookie.
 *
 * Purpose: let a fork put the AI features (and anything else) behind a gate
 * on day one — a private demo, an internal tool, a staging site — without
 * choosing an identity provider yet. It is deliberately small and has no
 * dependencies. Replace it with a real provider (Auth.js, Clerk, Supabase, …)
 * by returning a different `Auth` from `src/lib/auth/index.ts`; nothing else
 * changes, because routes only talk to the `Auth` contract.
 *
 * Enabled when both `AUTH_PASSWORD` and `AUTH_SECRET` are set.
 *
 * ## Token
 * `v1.<expiresAtSeconds>.<sessionId>.<signature>`, signature =
 * HMAC-SHA256(key, "v1.<exp>.<sid>") in base64url, where
 * key = HMAC-SHA256(AUTH_SECRET, "session-key:v1:" + SHA-256(AUTH_PASSWORD)).
 * Deriving the key from the password means rotating the password (or the
 * secret) invalidates every existing session. The cookie is HttpOnly,
 * SameSite=Lax, Secure + `__Host-` prefixed in production.
 *
 * ## What it is not
 * Not per-user identity: everyone who knows the password is the same
 * principal (each login gets its own random session id). No server-side
 * revocation list — rotate `AUTH_PASSWORD`/`AUTH_SECRET` to revoke all.
 */

export const SESSION_MAX_AGE_SECONDS = 7 * 24 * 60 * 60;
const TOKEN_VERSION = "v1";

export interface PasswordAuthConfig {
  password: string;
  secret: string;
  /** Use the `Secure` flag and the `__Host-` cookie-name prefix. */
  secureCookie: boolean;
  maxAgeSeconds: number;
}

export function resolvePasswordAuthConfig(
  env: NodeJS.ProcessEnv = process.env
): PasswordAuthConfig | null {
  const password = env.AUTH_PASSWORD;
  const secret = env.AUTH_SECRET?.trim();
  if (!password || !secret) {
    return null;
  }
  return {
    password,
    secret,
    secureCookie: env.NODE_ENV === "production",
    maxAgeSeconds: SESSION_MAX_AGE_SECONDS,
  };
}

export function sessionCookieName(config: Pick<PasswordAuthConfig, "secureCookie">): string {
  return config.secureCookie ? "__Host-session" : "session";
}

function sha256(value: string): Buffer {
  return createHash("sha256").update(value, "utf8").digest();
}

function signingKey(config: PasswordAuthConfig): Buffer {
  return createHmac("sha256", config.secret)
    .update(`session-key:${TOKEN_VERSION}:`)
    .update(sha256(config.password))
    .digest();
}

function sign(config: PasswordAuthConfig, payload: string): string {
  return createHmac("sha256", signingKey(config)).update(payload).digest("base64url");
}

/** Constant-time password check (both sides hashed to equal length first). */
export function verifyPassword(config: PasswordAuthConfig, candidate: string): boolean {
  return timingSafeEqual(sha256(candidate), sha256(config.password));
}

export function createSessionToken(
  config: PasswordAuthConfig,
  nowMs: number = Date.now()
): string {
  const expiresAt = Math.floor(nowMs / 1000) + config.maxAgeSeconds;
  const sessionId = randomBytes(16).toString("base64url");
  const payload = `${TOKEN_VERSION}.${expiresAt}.${sessionId}`;
  return `${payload}.${sign(config, payload)}`;
}

export function verifySessionToken(
  config: PasswordAuthConfig,
  token: string | undefined | null,
  nowMs: number = Date.now()
): SessionUser | null {
  if (!token || token.length > 512) {
    return null;
  }
  const parts = token.split(".");
  if (parts.length !== 4 || parts[0] !== TOKEN_VERSION) {
    return null;
  }
  const [version, expRaw, sessionId, signature] = parts as [string, string, string, string];
  if (!/^\d{1,12}$/.test(expRaw) || !/^[A-Za-z0-9_-]{1,64}$/.test(sessionId)) {
    return null;
  }

  const expected = Buffer.from(sign(config, `${version}.${expRaw}.${sessionId}`));
  const actual = Buffer.from(signature);
  if (actual.length !== expected.length || !timingSafeEqual(actual, expected)) {
    return null;
  }
  if (Number(expRaw) * 1000 <= nowMs) {
    return null;
  }
  return { id: `password-session:${sessionId}`, name: null, roles: ["member"] };
}

/** `Set-Cookie` attributes for a session (or its deletion when `token` is null). */
export function sessionCookie(
  config: PasswordAuthConfig,
  token: string | null
): {
  name: string;
  value: string;
  options: {
    httpOnly: true;
    secure: boolean;
    sameSite: "lax";
    path: "/";
    maxAge: number;
  };
} {
  return {
    name: sessionCookieName(config),
    value: token ?? "",
    options: {
      httpOnly: true,
      secure: config.secureCookie,
      sameSite: "lax",
      path: "/",
      maxAge: token ? config.maxAgeSeconds : 0,
    },
  };
}

/**
 * Build the `Auth` implementation. `readCookie` is injected so the adapter is
 * testable without a Next request scope.
 */
export function createPasswordAuth(
  config: PasswordAuthConfig,
  readCookie: (name: string) => Promise<string | undefined>
): Auth {
  async function getSession(): Promise<Session> {
    const token = await readCookie(sessionCookieName(config));
    return { user: verifySessionToken(config, token) };
  }
  return {
    getSession,
    async requireUser() {
      const { user } = await getSession();
      if (!user) {
        throw appErrors.unauthenticated("Please sign in to use this feature.");
      }
      return user;
    },
  };
}
