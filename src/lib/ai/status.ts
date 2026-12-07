import "server-only";

import { resolveRateLimitConfig } from "@/lib/ai/rate-limit/config";
import { resolveOpenRouterConfig } from "@/lib/openrouter/config";

/**
 * Public, secret-free description of the AI service configuration.
 *
 * Shared by `GET /api/ai/status` and server-rendered pages (the AI Playground
 * resolves it during render, so the browser does not need a second request
 * before it can show the right UI).
 */
export interface AiStatus {
  configured: boolean;
  defaultModel: string;
  allowedModels: string[];
  rateLimit: {
    enabled: boolean;
    persistent: boolean;
    limit: number;
    windowMs: number;
  };
}

export function getAiStatus(env: NodeJS.ProcessEnv = process.env): AiStatus {
  const config = resolveOpenRouterConfig(env);
  const rateLimit = resolveRateLimitConfig(env);

  return {
    configured: config.enabled,
    defaultModel: config.defaultModel,
    allowedModels: config.allowedModels,
    rateLimit: {
      enabled: rateLimit.enabled,
      persistent: rateLimit.persistent,
      limit: rateLimit.policy.limit,
      windowMs: rateLimit.policy.windowMs,
    },
  };
}
