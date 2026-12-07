import "server-only";

import { cookies } from "next/headers";

import type { Auth } from "@/lib/contracts";

import { createPasswordAuth, resolvePasswordAuthConfig } from "./password-session";

/**
 * The application's `Auth` implementation, or `null` when none is configured.
 *
 * This is the one place to swap identity providers: return an object that
 * implements the `Auth` contract (`src/lib/contracts`) backed by Auth.js,
 * Clerk, Supabase, etc. Route handlers and pages only ever call `getAuth()`.
 *
 * Shipped default: the shared-password reference adapter
 * (`password-session.ts`), active when `AUTH_PASSWORD` and `AUTH_SECRET` are
 * both set. With neither set the app has no authentication.
 */
export function getAuth(env: NodeJS.ProcessEnv = process.env): Auth | null {
  const passwordConfig = resolvePasswordAuthConfig(env);
  if (passwordConfig) {
    return createPasswordAuth(passwordConfig, async (name) => (await cookies()).get(name)?.value);
  }
  return null;
}

export {
  createSessionToken,
  resolvePasswordAuthConfig,
  sessionCookie,
  verifyPassword,
} from "./password-session";
