import { completeChatStructured } from "@/lib/openrouter/service";
import {
  getOpenRouterClient,
  resolveModel,
  resolveOpenRouterConfig,
} from "@/lib/openrouter";
import { fromCaughtError } from "@/lib/openrouter/errors";
import { z } from "@/lib/validation/zod";

import { readJsonBody, requireJsonContentType } from "@/lib/api/request";
import { fail, ok, handleRouteError } from "@/lib/api/response";
import { logger } from "@/lib/logger";
import { classifyPrompt, classifyResponseSchema, classifySchema } from "@/features/structured/classify";
import { requireAiAccess } from "@/lib/ai/access";
import { enforceRateLimit } from "@/lib/ai/rate-limit/enforce";
import { appErrors } from "@/lib/errors/app-error";

/**
 * POST /api/ai/classify
 *
 * Demonstrates a *structured* (JSON-schema-constrained) AI call wired the way
 * the template intends: domain prompt/schema live in `src/features/**`, the
 * shared service in `src/lib/openrouter` owns model allowlisting, limits and
 * error normalization.
 *
 * Request body: `{ text: string }` (JSON, ≤16 KiB, text ≤ MAX_CHAT_MESSAGE_LENGTH)
 * Response: `{ success: true, data: { topic, sentiment, summary } }`
 */
export const runtime = "nodejs";

const MAX_BODY_BYTES = 16 * 1024;

const classifyBodySchema = z.object({
  text: z.string().trim().min(1, "Required"),
});

export async function POST(req: Request): Promise<Response> {
  const requestId = crypto.randomUUID();
  const responseInit = { headers: { "X-Request-Id": requestId } };

  try {
    requireJsonContentType(req);
    await requireAiAccess();
    const parsed = classifyBodySchema.safeParse(await readJsonBody(req, MAX_BODY_BYTES));
    if (!parsed.success) {
      return fail(
        appErrors.validation("`text` must be a non-empty string.", { fields: { text: ["Required"] } }),
        responseInit
      );
    }
    const { text } = parsed.data;

    const config = resolveOpenRouterConfig();
    if (!config.enabled) {
      return fail(appErrors.serviceDisabled("The AI service is not configured."), responseInit);
    }

    if (text.length > config.limits.maxMessageLength) {
      return fail(
        appErrors.validation(
          `\`text\` exceeds the ${config.limits.maxMessageLength}-character limit.`
        ),
        responseInit
      );
    }

    const limited = await enforceRateLimit(req, { requestId });
    if (limited) {
      return limited;
    }

    const model = resolveModel(undefined, config);

    const completion = await completeChatStructured(
      getOpenRouterClient(),
      {
        model,
        messages: [{ role: "user", content: classifyPrompt(text) }],
        maxTokens: config.limits.maxTokens,
        responseSchema: classifyResponseSchema,
      },
      classifySchema,
      { limits: config.limits, requestId }
    );

    logger.info("classify.complete", { requestId, model, textLength: text.length });

    return ok(
      {
        topic: completion.text.topic,
        sentiment: completion.text.sentiment,
        summary: completion.text.summary,
      },
      responseInit
    );
  } catch (error) {
    logger.error("classify.failed", {
      requestId,
      error: error instanceof Error ? error.message : String(error),
    });
    return handleRouteError(fromCaughtError(error), { route: "/api/ai/classify", requestId });
  }
}
