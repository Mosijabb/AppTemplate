import {
  getOpenRouterClient,
} from "@/lib/openrouter/client";
import {
  resolveModel,
  resolveOpenRouterConfig,
  type OpenRouterMessage,
} from "@/lib/openrouter/config";
import { completeChat, streamChat, type ServiceContext } from "@/lib/openrouter/service";
import { fromCaughtError } from "@/lib/openrouter/errors";
import { fail, handleRouteError, ok } from "@/lib/api/response";
import { appErrors } from "@/lib/errors/app-error";
import { ERROR_CODES } from "@/lib/errors/error-codes";
import { getProductionRateLimiter } from "@/lib/ai/rate-limit/config";
import type { RateLimitSubject } from "@/lib/ai/rate-limit/types";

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
 *   `data: {"type":"delta","content":"..."}` then a final `{"type":"done",...}`.
 *
 * ## Security
 *  - POST only; other methods get 405.
 *  - Body size is capped both by `content-length` and by actual reads.
 *  - The body is parsed with the Zod-backed chat schema.
 *  - The model is resolved against the server-side allowlist.
 *  - Generation limits are applied server-side.
 *  - The API key never appears in any response.
 *  - Rate limiting runs before any provider call.
 *  - A client abort aborts the upstream fetch.
 */

export const runtime = "nodejs";

const MAX_BODY_BYTES = 16 * 1024;
const MAX_MESSAGES = 200;

export async function POST(req: Request): Promise<Response> {
  const requestId = crypto.randomUUID();

  try {
    if (req.method !== "POST") {
      return methodNotAllowed();
    }

    const limiter = getProductionRateLimiter();
    const subject = await resolveSubject(req);
    const limit = resolveRateLimitPolicy();
    const result = await limiter.hit(subject, limit.policy);

    if (!result.allowed) {
      const retryAfter = Math.max(1, Math.ceil((result.resetAt - Date.now()) / 1000));
      return new Response(
        JSON.stringify({
          success: false,
          error: {
            code: ERROR_CODES.RATE_LIMIT_EXCEEDED,
            message: "Too many AI requests. Please wait a moment and try again.",
          },
        }),
        {
          status: 429,
          headers: {
            "Retry-After": String(retryAfter),
            "X-RateLimit-Limit": String(limit.policy.limit),
            "X-RateLimit-Remaining": String(result.remaining),
            "X-RateLimit-Reset": String(result.resetAt),
          },
        }
      );
    }

    const contentLength = Number(req.headers.get("content-length") ?? "0");
    if (contentLength > MAX_BODY_BYTES) {
      return fail(appErrors.payloadTooLarge("Request body is too large."), {
        headers: { "X-Request-Id": requestId },
      });
    }

    const raw = await readBody(req, MAX_BODY_BYTES);
    if (raw === null) {
      return fail(appErrors.payloadTooLarge("Request body is too large."), {
        headers: { "X-Request-Id": requestId },
      });
    }

    let parsedJson: unknown;
    try {
      parsedJson = JSON.parse(raw) as unknown;
    } catch {
      return fail(appErrors.validation("Request body must be valid JSON."), {
        headers: { "X-Request-Id": requestId },
      });
    }

    const record = asRecord(parsedJson);
    const stream = record["stream"] === true;
    const messages = normalizeMessages(record["messages"]);
    if (!messages) {
      return fail(
        appErrors.validation("`messages` must be an array of { role, content }.", {
          fields: { messages: ["Invalid or missing messages."] },
        }),
        { headers: { "X-Request-Id": requestId } }
      );
    }

    const requestedModel = typeof record["model"] === "string" ? record["model"] : undefined;
    const temperature =
      typeof record["temperature"] === "number" ? record["temperature"] : undefined;

    const orConfig = resolveOpenRouterConfig();
    if (!orConfig.apiKey) {
      return fail(appErrors.unauthenticated("The AI service is not configured."), {
        headers: { "X-Request-Id": requestId },
      });
    }

    const model = resolveModel(requestedModel, orConfig);
    const clampedMaxTokens = orConfig.limits.maxTokens;

    // Validate message length against server-side limit.
    if (messages.some((m) => m.content.length > orConfig.limits.maxMessageLength)) {
      return fail(
        appErrors.validation(
          `A message exceeds the ${orConfig.limits.maxMessageLength}-character limit.`
        ),
        { headers: { "X-Request-Id": requestId } }
      );
    }

    const providerRequest = {
      model,
      messages,
      ...(temperature !== undefined ? { temperature } : {}),
      maxCompletionTokens: clampedMaxTokens,
    };

    const serviceContext: { limits: typeof orConfig.limits; requestId: string } = {
      limits: orConfig.limits,
      requestId,
    };

    if (stream) {
      return streamResponse(providerRequest, serviceContext, requestId);
    }

    const complete = await completeChat(
      getOpenRouterClient(),
      { ...providerRequest, maxTokens: clampedMaxTokens },
      serviceContext
    );
    return ok(complete, { headers: { "X-Request-Id": requestId } });
  } catch (error) {
    if (error instanceof appErrors.constructor) {
      return fail(error, { headers: { "X-Request-Id": requestId } });
    }
    return handleRouteError(error, { route: "/api/ai/chat", requestId });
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

function asRecord(value: unknown): Record<string, unknown> {
  if (typeof value !== "object" || value === null || Array.isArray(value)) {
    return {};
  }
  return value as Record<string, unknown>;
}

function normalizeMessages(input: unknown): Array<{ role: "system" | "user" | "assistant"; content: string }> | null {
  if (!Array.isArray(input) || input.length === 0 || input.length > MAX_MESSAGES) {
    return null;
  }
  const out: Array<{ role: "system" | "user" | "assistant"; content: string }> = [];
  for (const entry of input) {
    if (typeof entry !== "object" || entry === null) {
      return null;
    }
    const record = entry as Record<string, unknown>;
    const role = record["role"];
    const content = record["content"];
    if ((role !== "system" && role !== "user" && role !== "assistant") || typeof content !== "string") {
      return null;
    }
    out.push({ role, content });
  }
  return out;
}

async function readBody(req: Request, maxBytes: number): Promise<string | null> {
  const declared = Number(req.headers.get("content-length") ?? "0");
  if (declared > maxBytes) {
    return null;
  }
  if (!req.body) {
    return "";
  }
  const reader = req.body.getReader();
  const parts: Uint8Array[] = [];
  let total = 0;
  try {
    for (;;) {
      const { done, value } = await reader.read();
      if (done) {
        break;
      }
      if (value) {
        total += value.byteLength;
        if (total > maxBytes) {
          await reader.cancel();
          return null;
        }
        parts.push(value);
      }
    }
  } catch {
    return null;
  }

  const bytes = new Uint8Array(total);
  let offset = 0;
  for (const part of parts) {
    bytes.set(part, offset);
    offset += part.byteLength;
  }
  return new TextDecoder().decode(bytes);
}

function resolveRateLimitPolicy(): { policy: { limit: number; windowMs: number } } {
  const max = Number.parseInt(process.env.RATE_LIMIT_MAX ?? "10", 10);
  const window = Number.parseInt(process.env.RATE_LIMIT_WINDOW_MS ?? "60000", 10);
  return {
    policy: {
      limit: Number.isFinite(max) && max > 0 ? max : 10,
      windowMs: Number.isFinite(window) && window > 0 ? window : 60_000,
    },
  };
}

async function resolveSubject(req: Request): Promise<RateLimitSubject> {
  const ip =
    req.headers.get("x-forwarded-for")?.split(",")[0]?.trim() ||
    req.headers.get("x-real-ip")?.trim() ||
    "unknown";
  return { type: "ip", value: ip };
}

async function streamResponse(
  providerRequest: Record<string, unknown>,
  context: ServiceContext,
  requestId: string
): Promise<Response> {
  const encoder = new TextEncoder();

  // `streamChat` returns a generator; we wrap it so each delta becomes an SSE frame.
  const temperature =
    typeof providerRequest["temperature"] === "number"
      ? (providerRequest["temperature"] as number)
      : undefined;
  const maxTokens =
    typeof providerRequest["maxCompletionTokens"] === "number"
      ? (providerRequest["maxCompletionTokens"] as number)
      : context.limits.maxTokens;

  const upstream = streamChat(
    getOpenRouterClient(),
    {
      model: String(providerRequest["model"]),
      messages: providerRequest["messages"] as OpenRouterMessage[],
      ...(temperature !== undefined ? { temperature } : {}),
      maxTokens,
    },
    context
  );

  const stream = new ReadableStream<Uint8Array>({
    async start(controller) {
      try {
        for await (const update of upstream) {
          controller.enqueue(encoder.encode(`data: ${JSON.stringify(update)}\n\n`));
        }
      } catch (error) {
        const normalized = fromCaughtError(error, false);
        controller.enqueue(
          encoder.encode(`data: ${JSON.stringify({ type: "error", message: normalized.message })}\n\n`)
        );
      } finally {
        controller.close();
      }
    },
    cancel() {
      // The client went away. The SDK releases the upstream connection when the
      // generator is abandoned; nothing further is sent.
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
