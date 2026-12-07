import "server-only";

import { getAuth } from "@/lib/auth";
import type { SessionUser } from "@/lib/contracts";
import { AppError, appErrors } from "@/lib/errors/app-error";
import { ERROR_CODES } from "@/lib/errors/error-codes";

/**
 * Who may call the AI routes. Runs before rate limiting and before any
 * provider call, so a refused request costs nothing.
 *
 * Policy (most restrictive first):
 *  1. `AI_API_ENABLED` is not `true`  → 503 (AI is off by default).
 *  2. An `Auth` implementation exists (`src/lib/auth`) → a signed-in user is
 *     required (401 otherwise).
 *  3. No auth + production → 503 unless the operator explicitly accepted
 *     public, anonymous AI with `AI_PUBLIC_ACK=true`. A public AI endpoint is
 *     a spending endpoint; making that an explicit, documented choice (with an
 *     OpenRouter key credit limit — see SHIP_CHECKLIST.md) beats discovering
 *     it on the invoice.
 *  4. No auth outside production → allowed (local development).
 */
export interface AiAccess {
  /** The signed-in user, or `null` for anonymous (public/dev) access. */
  user: SessionUser | null;
}

export async function requireAiAccess(env: NodeJS.ProcessEnv = process.env): Promise<AiAccess> {
  if (env.AI_API_ENABLED?.trim().toLowerCase() !== "true") {
    throw appErrors.serviceDisabled("The AI service is not available.");
  }

  const auth = getAuth(env);
  if (auth) {
    return { user: await auth.requireUser() };
  }

  if (env.NODE_ENV === "production" && env.AI_PUBLIC_ACK?.trim().toLowerCase() !== "true") {
    throw new AppError({
      code: ERROR_CODES.SERVICE_DISABLED,
      message: "The AI service is not available.",
      details: {
        reason:
          "AI routes are enabled without authentication. Configure auth (AUTH_PASSWORD + AUTH_SECRET, or your own adapter in src/lib/auth) or set AI_PUBLIC_ACK=true to serve them publicly.",
      },
    });
  }

  return { user: null };
}

/** Non-throwing variant for pages that adapt their UI (e.g. the Playground). */
export async function getAiAccessState(
  env: NodeJS.ProcessEnv = process.env
): Promise<{ authRequired: boolean; signedIn: boolean }> {
  const auth = getAuth(env);
  if (!auth) {
    return { authRequired: false, signedIn: false };
  }
  const { user } = await auth.getSession();
  return { authRequired: true, signedIn: user !== null };
}
