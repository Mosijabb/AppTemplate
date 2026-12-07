import {
  getOpenRouterClient,
} from "@/lib/openrouter/client";
import {
  resolveModel,
  resolveOpenRouterConfig,
  type OpenRouterChatRequest,
} from "@/lib/openrouter/config";
import { completeChat, streamChat, type ServiceContext } from "@/lib/openrouter/service";
import { fromCaughtError } from "@/lib/openrouter/errors";
import { z } from "@/lib/validation/zod";

import { readJsonBody, requireJsonContentType } from "@/lib/api/request";
import { errorPayload, fail, handleRouteError, ok } from "@/lib/api/response";
import { logger } from "@/lib/logger";
import { AppError, appErrors } from "@/lib/errors/app-error";
import { requireAiAccess } from "@/lib/ai/access";
import { enforceRateLimit } from "@/lib/ai/rate-limit/enforce";

/**
 * POST /api/ai/chat
 *
 * The single AI entry point for the template.
 *
 * Request:
 *   { model?: string, messages: {role, content}[], temperature?: number, stream?: boolean }
 *
 * Response (stream=false): `{ success: true, data: { text, model, usage, requestId } }`
 * Response (stream=true): `text/event-stream` with
 *   `data: {"type":"delta","content":"..."}` then EITHER a final
 *   `{"type":"done",...}` (complete answer) OR `{"type":"error","code","message"}`
 *   (the provider failed mid-stream; any deltas already sent are partial).
 *
 * ## Security
 *  - POST only; other methods get 405.
 *  - `Content-Type: application/json` is required (415 otherwise; CSRF guard).
 *  - Access policy (`requireAiAccess`): AI must be enabled; a signed-in user
 *    when auth is configured (401); in production without auth, only with
 *    `AI_PUBLIC_ACK=true` (503 otherwise).
 *  - Body size is capped both by `content-length` and by actual reads.
 *  - The body is parsed with a Zod schema (roles, types, temperature range).
 *  - The model is resolved against the server-side allowlist.
 *  - Generation limits are applied server-side.
 *  - The API key never appears in any response.
 *  - Rate limiting runs before any provider call.
 *  - A client abort aborts the upstream fetch.
 */

export const runtime = "nodejs";

const MAX_BODY_BYTES = 16 * 1024;
const MAX_MESSAGES = 200;

/**
 * Wire schema for the request body. Per-message length is checked separately
 * against the configurable `MAX_CHAT_MESSAGE_LENGTH`; the byte cap above
 * bounds the total size.
 */
const chatBodySchema = z.object({
  model: z.string().max(200).optional(),
  messages: z
    .array(
      z.object({
        role: z.enum(["system", "user", "assistant"]),
        content: z.string(),
      })
    )
    .min(1)
    .max(MAX_MESSAGES),
  temperature: z.number().min(0).max(2).optional(),
  stream: z.boolean().optional(),
});

export async function POST(req: Request): Promise<Response> {
  const requestId = crypto.randomUUID();
  const responseInit = { headers: { "X-Request-Id": requestId } };

  try {
    if (req.method !== "POST") {
      return methodNotAllowed();
    }

    requireJsonContentType(req);

    // AI enabled + caller allowed (auth, or explicit public opt-in in prod).
    await requireAiAccess();

    const limited = await enforceRateLimit(req, { requestId });
    if (limited) {
      return limited;
    }

    const parsedJson = await readJsonBody(req, MAX_BODY_BYTES);
    const parsed = chatBodySchema.safeParse(parsedJson);
    if (!parsed.success) {
      const field = parsed.error.issues[0]?.path[0];
      const message =
        field === "messages" || field === undefined
          ? "`messages` must be an array of { role, content }."
          : `Invalid \`${String(field)}\`.`;
      return fail(
        appErrors.validation(message, {
          fields: { [String(field ?? "body")]: [parsed.error.issues[0]?.message ?? "Invalid"] },
        }),
        responseInit
      );
    }
    const { messages, model: requestedModel, temperature, stream = false } = parsed.data;

    const orConfig = resolveOpenRouterConfig();
    if (!orConfig.apiKey) {
      // Server misconfiguration, not the caller's session: 503, never 401.
      return fail(appErrors.serviceDisabled("The AI service is not configured."), responseInit);
    }

    const model = resolveModel(requestedModel, orConfig);

    // Validate message length against server-side limit.
    if (messages.some((m) => m.content.length > orConfig.limits.maxMessageLength)) {
      return fail(
        appErrors.validation(
          `A message exceeds the ${orConfig.limits.maxMessageLength}-character limit.`
        ),
        responseInit
      );
    }

    const providerRequest = {
      model,
      messages,
      ...(temperature !== undefined ? { temperature } : {}),
      maxTokens: orConfig.limits.maxTokens,
    };

    const serviceContext: { limits: typeof orConfig.limits; requestId: string } = {
      limits: orConfig.limits,
      requestId,
    };

    if (stream) {
      // `return await` so a failure before the first chunk (bad key, 5xx,
      // timeout) is caught below and returned with its real HTTP status.
      return await streamResponse(providerRequest, serviceContext, requestId, req);
    }

    const complete = await completeChat(getOpenRouterClient(), providerRequest, serviceContext);
    logger.info("chat.complete", {
      requestId,
      model: complete.model,
      streamed: false,
      tokens: complete.usage?.totalTokens,
    });
    return ok(complete, responseInit);
  } catch (error) {
    if (error instanceof AppError) {
      logger.warn("chat.failed", {
        requestId,
        code: error.code,
        status: error.status,
        details: error.details,
      });
      return fail(error, responseInit);
    }
    // Provider/SDK failures are normalized to curated messages; the raw text
    // stays in the server log only.
    const normalized = fromCaughtError(error, req.signal.aborted);
    logger.error("chat.unexpected", {
      requestId,
      code: normalized.code,
      error: error instanceof Error ? error.message : String(error),
    });
    return handleRouteError(normalized, { route: "/api/ai/chat", requestId });
  }
}

// ---------------------------------------------------------------------------
// Helpers
// ---------------------------------------------------------------------------

function methodNotAllowed(): Response {
  return new Response(
    JSON.stringify({
      success: false,
      error: { code: "METHOD_NOT_ALLOWED", message: "Use POST." },
    }),
    { status: 405, headers: { allow: "POST" } }
  );
}

async function streamResponse(
  providerRequest: OpenRouterChatRequest,
  context: ServiceContext,
  requestId: string,
  req: Request
): Promise<Response> {
  const encoder = new TextEncoder();

  const upstream = streamChat(getOpenRouterClient(), providerRequest, context, {
    signal: req.signal,
  });

  // Pull the first update before committing to a 200 + event-stream response.
  // Errors raised while opening the upstream stream (provider rejected the
  // key, 5xx, timeout) then propagate to the route's catch and get a proper
  // HTTP status instead of a 200 whose body is an error event.
  const first = await upstream.next();

  const stream = new ReadableStream<Uint8Array>({
    async start(controller) {
      try {
        let next = first;
        while (!next.done) {
          if (req.signal.aborted) {
            break;
          }
          controller.enqueue(encoder.encode(`data: ${JSON.stringify(next.value)}\n\n`));
          next = await upstream.next();
        }
      } catch (error) {
        const normalized = fromCaughtError(error, req.signal.aborted);
        logger.warn("chat.stream_failed", {
          requestId,
          code: normalized.code,
          error: error instanceof Error ? error.message : String(error),
        });
        // Status is already 200; signal the failure in-band so the client can
        // tell a truncated answer from a complete one. Curated message only.
        const payload = errorPayload(normalized);
        try {
          controller.enqueue(
            encoder.encode(
              `data: ${JSON.stringify({ type: "error", code: payload.code, message: payload.message })}\n\n`
            )
          );
        } catch {
          // The client already went away; nothing to signal.
        }
      } finally {
        try {
          controller.close();
        } catch {
          // Already closed/cancelled because the client went away.
        }
      }
    },
    cancel() {
      // The client went away. `req.signal` is already aborted by the platform
      // (it is forwarded to the SDK fetch); also finish the generator so the
      // upstream iterator is released.
      void upstream.return(undefined).catch(() => {});
    },
  });

  return new Response(stream, {
    status: 200,
    headers: {
      "Content-Type": "text/event-stream",
      "Cache-Control": "no-cache, no-transform",
      Connection: "keep-alive",
      "X-Accel-Buffering": "no",
      "X-Request-Id": requestId,
    },
  });
}
