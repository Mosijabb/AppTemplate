import type { OpenRouter } from "@openrouter/sdk";

import { fromCaughtError, normalizeOpenRouterError } from "@/lib/openrouter/errors";
import { AppError } from "@/lib/errors/app-error";
import { ERROR_CODES } from "@/lib/errors/error-codes";
import type { ZodType } from "zod";
import type { GenerationLimits, OpenRouterChatRequest } from "@/lib/openrouter/config";

/** The subset of the SDK stream chunk this service consumes. */
export interface OpenRouterStreamChunk {
  id: string;
  model: string;
  choices?: Array<{
    delta?: { content?: string | null };
    finishReason?: string | null;
  }>;
  usage?: {
    promptTokens?: number | null;
    completionTokens?: number | null;
    totalTokens?: number | null;
  } | null;
  error?: { code: number; message: string } | null;
}

/** A single completion result with normalized, provider-shaped data. */
export interface CompletionResult<T = string> {
  /** The provider's model ID for this response. */
  model: string;
  /**
   * For unstructured requests this is the assistant text; for structured requests
   * (`completeChatStructured`) it is the validated object. The generic parameter
   * makes that distinction explicit.
   */
  text: T;
  /** Token counts when the provider supplied them. */
  usage?: {
    promptTokens?: number;
    completionTokens?: number;
    totalTokens?: number;
  } | null;
  /** OpenRouter's own request ID (useful for support and usage dashboards). */
  requestId?: string;
}

/** One streamed delta. */
export interface StreamDelta {
  content: string;
}

/** A yielded streaming update: either a text delta or the final usage. */
export type StreamUpdate =
  | { type: "delta"; content: string }
  | { type: "done"; result: CompletionResult };

/** Context a service call carries: limits plus request identity. */
export interface ServiceContext {
  limits: GenerationLimits;
  requestId?: string;
  /** Correlation id used in logs; not exposed to clients. */
  traceId?: string;
}

// ---------------------------------------------------------------------------
// Non-streaming
// ---------------------------------------------------------------------------

/**
 * Run a single non-streaming completion.
 *
 * The caller supplies `messages`; the shared service owns model selection,
 * allowlist enforcement, generation limits and error normalization.
 *
 * @throws {AppError} on allowlist rejection, missing configuration or a
 * provider failure. The raw provider body is never attached to the message.
 */
export async function completeChat(
  client: OpenRouter,
  input: OpenRouterChatRequest,
  context: ServiceContext
): Promise<CompletionResult> {
  const result = await client.chat.send(
    {
      chatRequest: {
        model: input.model,
        messages: input.messages,
        temperature: input.temperature,
        maxCompletionTokens: input.maxTokens,
      },
      xOpenRouterMetadata: "disabled",
    },
    { timeoutMs: context.limits.timeoutMs }
  );

  const text = extractText(result.choices[0]);

  return {
    model: result.model,
    text,
    usage: result.usage
      ? {
          promptTokens: result.usage.promptTokens ?? undefined,
          completionTokens: result.usage.completionTokens ?? undefined,
          totalTokens: result.usage.totalTokens ?? undefined,
        }
      : null,
    requestId: context.requestId,
  };
}

// ---------------------------------------------------------------------------
// Streaming
// ---------------------------------------------------------------------------

/**
 * Stream a completion, yielding deltas and then a terminal `done` update.
 *
 * - Buffering is deliberately avoided: text is yielded as it arrives.
 * - The caller may pass an `AbortSignal`; it is forwarded to the SDK's fetch
 *   (combined with the configured timeout), so aborting closes the upstream
 *   connection instead of waiting for the next chunk.
 * - A provider error chunk mid-stream is **thrown** as a normalized `AppError`
 *   after the deltas already yielded. It used to end with a normal `done`
 *   carrying the partial text, which made a truncated answer indistinguishable
 *   from a complete one; the route turns the throw into an SSE `error` event.
 */
export async function* streamChat(
  client: OpenRouter,
  input: OpenRouterChatRequest,
  context: ServiceContext,
  options?: { signal?: AbortSignal }
): AsyncGenerator<StreamUpdate> {
  // An explicit `signal` takes precedence over `timeoutMs` in the SDK, so
  // combine the caller's signal with the timeout rather than losing either.
  const requestOptions = options?.signal
    ? {
        signal: AbortSignal.any([
          options.signal,
          AbortSignal.timeout(context.limits.timeoutMs),
        ]),
      }
    : { timeoutMs: context.limits.timeoutMs };

  const stream = await client.chat.send(
    {
      chatRequest: {
        model: input.model,
        messages: input.messages,
        temperature: input.temperature,
        maxCompletionTokens: input.maxTokens,
        stream: true,
      },
      xOpenRouterMetadata: "disabled",
    },
    requestOptions
  );

  let usage: CompletionResult["usage"] = null;
  let model = input.model;
  /** Text accumulated from deltas, for the terminal `done` result. */
  let accumulatedText = "";

  for await (const chunk of stream as unknown as AsyncIterable<OpenRouterStreamChunk>) {
    if (options?.signal?.aborted) {
      break;
    }

    if (chunk.error) {
      // Raw provider text stays on `cause` (logs only); the client gets a
      // curated message via the route's SSE `error` event.
      throw normalizeOpenRouterError({
        statusCode: typeof chunk.error.code === "number" ? chunk.error.code : 502,
        body: chunk.error.message,
        cause: chunk.error,
      });
    }

    if (chunk.model) {
      model = chunk.model;
    }

    if (chunk.usage) {
      usage = {
        promptTokens: chunk.usage.promptTokens ?? undefined,
        completionTokens: chunk.usage.completionTokens ?? undefined,
        totalTokens: chunk.usage.totalTokens ?? undefined,
      };
    }

    const content = chunk.choices?.[0]?.delta?.content;
    if (content) {
      accumulatedText += content;
      yield { type: "delta", content };
    }
  }

  yield {
    type: "done",
    result: {
      model,
      // Terminal payload: the complete text, accumulated from every delta.
      text: accumulatedText,
      usage,
      requestId: context.requestId,
    },
  };
}

// ---------------------------------------------------------------------------
// Structured (JSON-schema-constrained) outputs
// ---------------------------------------------------------------------------

/**
 * Run a non-streaming completion constrained to a JSON schema, then validate the
 * returned text against `schema` before resolving.
 *
 * The provider is asked to produce JSON matching `responseSchema`; we still
 * parse and validate with a Zod schema so a malformed/contractual change from the
 * provider surfaces as a typed error rather than a silently malformed object.
 *
 * @throws {AppError} with code `UPSTREAM_ERROR` (502) when the provider returns
 * text that is not valid JSON or does not match the schema. This is a bad
 * *upstream* response, not bad client input, so it must not be a 400.
 */
export async function completeChatStructured<T>(
  client: OpenRouter,
  input: OpenRouterChatRequest & {
    responseSchema: NonNullable<OpenRouterChatRequest["responseSchema"]>;
  },
  schema: ZodType<T>,
  context: ServiceContext
): Promise<CompletionResult<T>> {
  const { responseSchema, ...request } = input;

  const result = await client.chat.send(
    {
      chatRequest: {
        model: request.model,
        messages: request.messages,
        temperature: request.temperature,
        maxCompletionTokens: request.maxTokens,
        responseFormat: {
          type: "json_schema",
          jsonSchema: {
            name: responseSchema.name,
            description: responseSchema.description,
            schema: responseSchema.schema,
            strict: true,
          },
        },
      },
      xOpenRouterMetadata: "disabled",
    },
    { timeoutMs: context.limits.timeoutMs }
  );

  const text = extractText(result.choices[0]);

  const parsed = parseJson(text, context);
  const validated = schema.safeParse(parsed);
  if (!validated.success) {
    throw new AppError({
      code: ERROR_CODES.UPSTREAM_ERROR,
      message: "The AI service returned output that did not match the expected shape.",
      details: { requestId: context.requestId },
      cause: validated.error,
    });
  }

  return {
    model: result.model,
    text: validated.data,
    usage: result.usage
      ? {
          promptTokens: result.usage.promptTokens ?? undefined,
          completionTokens: result.usage.completionTokens ?? undefined,
          totalTokens: result.usage.totalTokens ?? undefined,
        }
      : null,
    requestId: context.requestId,
  };
}

function parseJson(
  text: string,
  context: ServiceContext
): unknown {
  const trimmed = text.trim();
  // Some providers wrap JSON in a code fence even when constrained; strip it.
  const fenced = trimmed.match(/^```(?:json)?\s*([\s\S]*?)\s*```$/);
  // `match` captures; the group is present when the regex matched, but TS
  // narrows it to `string | undefined` under `noUncheckedIndexedAccess`.
  const candidate = fenced?.[1] ?? trimmed;
  try {
    return JSON.parse(candidate);
  } catch (error) {
    throw new AppError({
      code: ERROR_CODES.UPSTREAM_ERROR,
      message: "The AI service returned output that was not valid JSON.",
      details: { requestId: context.requestId },
      cause: error,
    });
  }
}

/**
 * Look up a model's metadata from the provider.
 *
 * Capabilities differ per model and change often, so we read them instead of
 * assuming: a feature that needs vision or tool calling should check the
 * returned capabilities rather than trusting a static list in this repo.
 *
 * Failures are normalized like any other call.
 */
export async function getModelCapabilities(
  client: OpenRouter,
  model: string
): Promise<{ id: string; name: string; capabilities: Record<string, boolean> | null }> {
  try {
    // The SDK's `models.get` takes `{ author, slug }`; split the canonical
    // `vendor/model` ID the rest of the app uses.
    const [author, ...slugParts] = model.split("/");
    if (!author || slugParts.length === 0) {
      throw fromCaughtError({ message: `Unparseable model id: ${model}` });
    }
    const slug = slugParts.join("/");

    const modelResponse = (await client.models.get({ author, slug })) as {
      id?: string;
      name?: string;
    };
    const id = modelResponse.id ?? model;
    return {
      id,
      name: modelResponse.name ?? id,
      capabilities: extractCapabilities(modelResponse),
    };
  } catch (error) {
    throw fromCaughtError(error);
  }
}

function extractCapabilities(model: unknown): Record<string, boolean> | null {
  if (!model || typeof model !== "object") {
    return null;
  }
  const record = model as Record<string, unknown>;
  const caps = record.capabilities;
  if (!caps || typeof caps !== "object") {
    return null;
  }
  const out: Record<string, boolean> = {};
  for (const [key, value] of Object.entries(caps as Record<string, unknown>)) {
    if (typeof value === "boolean") {
      out[key] = value;
    }
  }
  return out;
}

/**
 * Read the assistant text from a non-streaming choice.
 *
 * Non-streaming responses carry the text on `choice.message.content` (a string,
 * or an array of content parts for multimodal models). The original version
 * read `choice.delta.content` — the *streaming* shape — so every non-streaming
 * completion (and therefore every structured/classify call) silently returned
 * "" against the real API; the unit fakes mirrored the same wrong shape.
 */
function extractText(choice: unknown): string {
  if (!choice || typeof choice !== "object") {
    return "";
  }
  const message = (choice as { message?: { content?: unknown } }).message;
  const content = message?.content;
  if (typeof content === "string") {
    return content;
  }
  if (Array.isArray(content)) {
    return content
      .map((part) =>
        part && typeof part === "object" && (part as { type?: unknown }).type === "text"
          ? String((part as { text?: unknown }).text ?? "")
          : ""
      )
      .join("");
  }
  return "";
}
