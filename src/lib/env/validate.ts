import { z } from "@/lib/validation/zod";

import { resolveUpstashCredentials } from "@/lib/ai/rate-limit/upstash";
import { resolveAllowedModels } from "@/lib/openrouter/models";

/**
 * Server environment catalogue + validation.
 *
 * This is the one place that knows every server-side variable, its type and
 * the cross-field rules between them. `.env.example` documents the same list
 * for humans. Runtime readers (`lib/openrouter/config.ts`,
 * `lib/ai/rate-limit/config.ts`) stay lenient and clamp values; this module is
 * what makes a bad deployment **fail fast** with a readable message instead of
 * silently running on defaults:
 *
 *  - `src/instrumentation.ts` calls `validateServerEnv()` once at server start
 *    and refuses to start in production when there are errors.
 *  - Messages name variables but never print their values.
 *
 * Deliberately free of `server-only` so it can run from `instrumentation.ts`;
 * it reads only the env object it is given and returns no secret values.
 */

const optionalTrimmed = z
  .string()
  .optional()
  .transform((value) => {
    const trimmed = value?.trim();
    return trimmed ? trimmed : undefined;
  });

const booleanFlag = optionalTrimmed.refine(
  (value) => value === undefined || /^(true|false)$/i.test(value),
  { message: 'must be "true" or "false"' }
);

const positiveInt = optionalTrimmed.refine(
  (value) => value === undefined || (/^\d+$/.test(value) && Number(value) > 0),
  { message: "must be a positive integer" }
);

const url = optionalTrimmed.refine(
  (value) => {
    if (value === undefined) return true;
    try {
      new URL(value);
      return true;
    } catch {
      return false;
    }
  },
  { message: "must be an absolute URL (e.g. https://example.com)" }
);

/** Upstash REST URL: https, or http only for a local proxy. */
const restUrl = url.refine(
  (value) => {
    if (value === undefined) return true;
    try {
      const parsed = new URL(value);
      return (
        parsed.protocol === "https:" ||
        (parsed.protocol === "http:" && ["localhost", "127.0.0.1", "[::1]"].includes(parsed.hostname))
      );
    } catch {
      return true; // reported by `url`
    }
  },
  { message: "must use https:// (http:// is allowed only for localhost)" }
);

const serverEnvSchema = z.object({
  // --- Public (inlined into the client bundle at build time) --------------
  NEXT_PUBLIC_APP_NAME: optionalTrimmed,
  NEXT_PUBLIC_APP_URL: url,
  // --- OpenRouter (server only) --------------------------------------------
  OPENROUTER_API_KEY: optionalTrimmed,
  OPENROUTER_DEFAULT_MODEL: optionalTrimmed,
  OPENROUTER_ALLOWED_MODELS: optionalTrimmed,
  OPENROUTER_SITE_URL: url,
  OPENROUTER_APP_NAME: optionalTrimmed,
  OPENROUTER_TIMEOUT_MS: positiveInt,
  // --- AI feature flag + access + limits ------------------------------------
  AI_API_ENABLED: booleanFlag,
  AI_PUBLIC_ACK: booleanFlag,
  MAX_CHAT_MESSAGE_LENGTH: positiveInt,
  MAX_CHAT_TOKENS: positiveInt,
  // --- Rate limiting ---------------------------------------------------------
  RATE_LIMIT_PREFIX: optionalTrimmed,
  RATE_LIMIT_MAX: positiveInt,
  RATE_LIMIT_WINDOW_MS: positiveInt,
  RATE_LIMIT_PERSISTENT: booleanFlag,
  UPSTASH_REDIS_REST_URL: restUrl,
  UPSTASH_REDIS_REST_TOKEN: optionalTrimmed,
  KV_REST_API_URL: restUrl,
  KV_REST_API_TOKEN: optionalTrimmed,
  // --- Reference auth adapter (src/lib/auth/password-session.ts) -------------
  AUTH_PASSWORD: z.string().optional(),
  AUTH_SECRET: optionalTrimmed,
  // --- Logging -----------------------------------------------------------------
  LOG_LEVEL: optionalTrimmed.refine(
    (value) => value === undefined || /^(debug|info|warn|error)$/i.test(value),
    { message: 'must be one of "debug", "info", "warn", "error"' }
  ),
});

export type ServerEnv = z.infer<typeof serverEnvSchema>;

export interface EnvValidationResult {
  ok: boolean;
  /** Problems that make the configuration invalid. */
  errors: string[];
  /** Suspicious-but-allowed settings. */
  warnings: string[];
}

/** Public variable names that look like they carry a secret. */
const SECRET_LIKE_PUBLIC = /^NEXT_PUBLIC_.*(KEY|SECRET|TOKEN|PASSWORD|PRIVATE)/i;

/**
 * Validate a server environment. Pure: pass any env-shaped object.
 */
export function validateServerEnv(env: NodeJS.ProcessEnv = process.env): EnvValidationResult {
  const errors: string[] = [];
  const warnings: string[] = [];

  const parsed = serverEnvSchema.safeParse(env);
  if (!parsed.success) {
    for (const issue of parsed.error.issues) {
      errors.push(`${issue.path.join(".")} ${issue.message}`);
    }
  }

  // A secret-looking NEXT_PUBLIC_ variable is shipped to every browser.
  for (const name of Object.keys(env)) {
    if (SECRET_LIKE_PUBLIC.test(name) && env[name]) {
      errors.push(
        `${name} looks like a secret but is prefixed NEXT_PUBLIC_, so it is inlined into the browser bundle. Rename it without the prefix.`
      );
    }
  }

  if (parsed.success) {
    const data = parsed.data;
    const aiEnabled = data.AI_API_ENABLED?.toLowerCase() === "true";
    const allowed = resolveAllowedModels(data.OPENROUTER_ALLOWED_MODELS);
    const defaultModel = data.OPENROUTER_DEFAULT_MODEL ?? allowed[0];

    if (aiEnabled && !data.OPENROUTER_API_KEY) {
      errors.push("OPENROUTER_API_KEY is required when AI_API_ENABLED=true.");
    }
    if (aiEnabled && defaultModel && !allowed.includes(defaultModel)) {
      errors.push(
        `OPENROUTER_DEFAULT_MODEL "${defaultModel}" is not listed in OPENROUTER_ALLOWED_MODELS.`
      );
    }
    if (aiEnabled && !data.OPENROUTER_ALLOWED_MODELS) {
      warnings.push(
        "OPENROUTER_ALLOWED_MODELS is not set; falling back to openrouter/free only. Set an explicit allowlist (paid models and openrouter/auto must be listed explicitly)."
      );
    }
    const production = env.NODE_ENV === "production";
    const sharedStore = resolveUpstashCredentials(env) !== null;
    const persistentFlag = data.RATE_LIMIT_PERSISTENT?.toLowerCase() === "true";

    // --- Rate-limit store -----------------------------------------------------
    for (const [urlName, tokenName] of [
      ["UPSTASH_REDIS_REST_URL", "UPSTASH_REDIS_REST_TOKEN"],
      ["KV_REST_API_URL", "KV_REST_API_TOKEN"],
    ] as const) {
      if (Boolean(data[urlName]) !== Boolean(data[tokenName])) {
        errors.push(`${urlName} and ${tokenName} must be set together.`);
      }
    }
    if (aiEnabled && production && !sharedStore) {
      if (env.VERCEL) {
        warnings.push(
          "No shared rate-limit store on Vercel: AI routes will return 503. Set UPSTASH_REDIS_REST_URL and UPSTASH_REDIS_REST_TOKEN (RATE_LIMIT_PERSISTENT is ignored on Vercel)."
        );
      } else if (persistentFlag) {
        warnings.push(
          "RATE_LIMIT_PERSISTENT=true uses the in-process limiter. That is only effective on a single long-running Node process; on serverless/multi-instance deployments set UPSTASH_REDIS_REST_URL/UPSTASH_REDIS_REST_TOKEN."
        );
      } else {
        warnings.push(
          "No rate-limit store configured: AI routes will return 503. Set UPSTASH_REDIS_REST_URL/UPSTASH_REDIS_REST_TOKEN, or RATE_LIMIT_PERSISTENT=true on a single long-running process."
        );
      }
    }

    // --- Auth -------------------------------------------------------------------
    const password = data.AUTH_PASSWORD;
    const secret = data.AUTH_SECRET;
    if (Boolean(password) !== Boolean(secret)) {
      errors.push("AUTH_PASSWORD and AUTH_SECRET must be set together (shared-password sign-in).");
    }
    if (secret && secret.length < 32) {
      errors.push("AUTH_SECRET must be at least 32 characters (e.g. `openssl rand -base64 32`).");
    }
    if (password && password.length < 12) {
      (production ? errors : warnings).push("AUTH_PASSWORD should be at least 12 characters.");
    }
    const authConfigured = Boolean(password && secret);

    // --- Public AI ----------------------------------------------------------------
    const publicAck = data.AI_PUBLIC_ACK?.toLowerCase() === "true";
    if (aiEnabled && production && !authConfigured) {
      warnings.push(
        publicAck
          ? "AI routes are public (AI_PUBLIC_ACK=true, no auth). Anyone can spend OpenRouter credit up to the rate limit: set a credit limit on the OpenRouter key."
          : "AI_API_ENABLED=true without authentication: AI routes will return 503 in production. Configure AUTH_PASSWORD + AUTH_SECRET (or your own adapter in src/lib/auth), or set AI_PUBLIC_ACK=true to serve them publicly."
      );
    }
  }

  return { ok: errors.length === 0, errors, warnings };
}

/** Human-readable multi-line report (names only, never values). */
export function formatEnvReport(result: EnvValidationResult): string {
  const lines: string[] = [];
  if (result.errors.length > 0) {
    lines.push("Invalid environment configuration:");
    lines.push(...result.errors.map((e) => `  - ${e}`));
  }
  if (result.warnings.length > 0) {
    lines.push("Environment warnings:");
    lines.push(...result.warnings.map((w) => `  - ${w}`));
  }
  if (lines.length > 0) {
    lines.push("See .env.example for the full list of variables.");
  }
  return lines.join("\n");
}
