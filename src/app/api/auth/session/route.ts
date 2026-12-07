import { NextResponse } from "next/server";
import { z } from "@/lib/validation/zod";

import { getRateLimiterBackend } from "@/lib/ai/rate-limit/config";
import { getClientIp } from "@/lib/ai/rate-limit/enforce";
import { readJsonBody, requireJsonContentType } from "@/lib/api/request";
import { fail, handleRouteError } from "@/lib/api/response";
import {
  createSessionToken,
  resolvePasswordAuthConfig,
  sessionCookie,
  verifyPassword,
} from "@/lib/auth";
import { appErrors } from "@/lib/errors/app-error";
import { logger } from "@/lib/logger";

/**
 * Session endpoint for the shared-password reference auth adapter.
 *
 *   POST   /api/auth/session  { password }  → sets the session cookie (204)
 *   DELETE /api/auth/session               → clears it (204)
 *
 * Guards: JSON content type (CSRF: cross-site forms cannot send it without a
 * preflight), 1 KiB body cap, and a per-IP sign-in throttle in its own bucket
 * (10 attempts / 15 min) on the same limiter backend as the AI routes, so it
 * is shared across instances when Upstash is configured.
 *
 * Returns 404 when the password adapter is not configured, so the endpoint
 * does not exist for forks that use another provider (or none).
 */
export const runtime = "nodejs";

const LOGIN_POLICY = { limit: 10, windowMs: 15 * 60_000, bucket: "auth-login" } as const;

const loginSchema = z.object({ password: z.string().min(1).max(512) });

export async function POST(req: Request): Promise<Response> {
  try {
    const config = resolvePasswordAuthConfig();
    if (!config) {
      return fail(appErrors.notFound("Sign-in is not configured."));
    }

    requireJsonContentType(req);

    const subject = { type: "ip", value: getClientIp(req) } as const;
    const limiter = getRateLimiterBackend();
    const attempt = await limiter.hit(subject, LOGIN_POLICY);
    if (!attempt.allowed) {
      const retryAfter = Math.max(1, Math.ceil((attempt.resetAt - Date.now()) / 1000));
      return fail(appErrors.rateLimit("Too many sign-in attempts. Please wait and try again."), {
        headers: { "Retry-After": String(retryAfter) },
      });
    }

    const parsed = loginSchema.safeParse(await readJsonBody(req, 1024));
    if (!parsed.success || !verifyPassword(config, parsed.data.password)) {
      logger.warn("auth.login_failed", { ip: subject.value });
      return fail(appErrors.unauthenticated("Incorrect password."));
    }

    // Successful sign-in clears the throttle for this client.
    await limiter.reset(subject, LOGIN_POLICY).catch(() => {});

    const cookie = sessionCookie(config, createSessionToken(config));
    const res = new NextResponse(null, { status: 204 });
    res.cookies.set(cookie.name, cookie.value, cookie.options);
    return res;
  } catch (error) {
    return handleRouteError(error, { route: "/api/auth/session" });
  }
}

export async function DELETE(req: Request): Promise<Response> {
  const config = resolvePasswordAuthConfig();
  if (!config) {
    return fail(appErrors.notFound("Sign-in is not configured."));
  }
  try {
    // Same CSRF guard as sign-in: a cross-site page cannot sign users out.
    requireJsonContentType(req);
  } catch (error) {
    return handleRouteError(error, { route: "/api/auth/session" });
  }
  const cookie = sessionCookie(config, null);
  const res = new NextResponse(null, { status: 204 });
  res.cookies.set(cookie.name, cookie.value, cookie.options);
  return res;
}
