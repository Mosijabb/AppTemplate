/**
 * Browser-safe helpers for consuming `POST /api/ai/chat`.
 *
 * This module has no server imports, so client components can use it without
 * pulling `lib/openrouter` (or the API key) into the client bundle.
 *
 * Wire format (see `app/api/ai/chat/route.ts`): Server-Sent Events, one JSON
 * payload per `data:` line, events separated by a blank line.
 */

/** Usage/result payload carried by the final `done` event. */
export interface ChatStreamResult {
  text: string;
  model?: string;
  requestId?: string;
  usage?: {
    promptTokens?: number;
    completionTokens?: number;
    totalTokens?: number;
  } | null;
}

export type ChatStreamEvent =
  | { type: "delta"; content: string }
  | { type: "done"; result: ChatStreamResult };

/**
 * Parse an SSE response body into chat events.
 *
 * Network chunks do not respect event boundaries: one chunk may hold several
 * events or only half of one. Text is buffered until a full event
 * (`\n\n`-terminated) is available, so no delta is silently dropped.
 *
 * A server-side `{ type: "error" }` event is thrown as an `Error` carrying the
 * already user-safe message, so callers handle every failure in one `catch`.
 */
export async function* parseChatStream(
  body: ReadableStream<Uint8Array>
): AsyncGenerator<ChatStreamEvent> {
  const reader = body.getReader();
  const decoder = new TextDecoder();
  let buffer = "";

  try {
    while (true) {
      const { value, done } = await reader.read();
      buffer += done ? decoder.decode() : decoder.decode(value, { stream: true });

      let boundary = buffer.indexOf("\n\n");
      while (boundary !== -1) {
        const rawEvent = buffer.slice(0, boundary);
        buffer = buffer.slice(boundary + 2);
        const event = parseEvent(rawEvent);
        if (event) {
          yield event;
        }
        boundary = buffer.indexOf("\n\n");
      }

      if (done) {
        // A trailing event without the final blank line is still delivered.
        const event = parseEvent(buffer);
        if (event) {
          yield event;
        }
        return;
      }
    }
  } finally {
    reader.releaseLock();
  }
}

function parseEvent(rawEvent: string): ChatStreamEvent | null {
  const data = rawEvent
    .split("\n")
    .filter((line) => line.startsWith("data:"))
    .map((line) => line.slice(5).trimStart())
    .join("\n");

  if (!data) {
    return null;
  }

  let payload: unknown;
  try {
    payload = JSON.parse(data);
  } catch {
    return null;
  }

  if (!payload || typeof payload !== "object") {
    return null;
  }

  const event = payload as { type?: unknown; content?: unknown; message?: unknown; result?: unknown };
  if (event.type === "delta" && typeof event.content === "string") {
    return { type: "delta", content: event.content };
  }
  if (event.type === "done" && event.result && typeof event.result === "object") {
    return { type: "done", result: event.result as ChatStreamResult };
  }
  if (event.type === "error") {
    throw new Error(
      typeof event.message === "string" && event.message
        ? event.message
        : "The AI response was interrupted. Please try again."
    );
  }
  return null;
}

/**
 * Extract the user-safe message from a failed API response.
 *
 * Falls back to a generic message when the body is not the standard
 * `{ success: false, error: { message } }` envelope (e.g. an HTML error page).
 */
export async function readApiErrorMessage(res: Response): Promise<string> {
  try {
    const body = (await res.json()) as { error?: { message?: unknown } };
    if (typeof body?.error?.message === "string" && body.error.message) {
      return body.error.message;
    }
  } catch {
    // Not JSON — fall through to the generic message.
  }
  return res.status === 429
    ? "Too many requests. Please wait a moment and try again."
    : `Request failed (HTTP ${res.status}). Please try again.`;
}
