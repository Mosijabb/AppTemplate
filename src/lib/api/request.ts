import { AppError, appErrors } from "@/lib/errors/app-error";
import { ERROR_CODES } from "@/lib/errors/error-codes";

/**
 * Request-side helpers shared by route handlers.
 *
 * Every JSON route should go through `readJsonBody` so the body is bounded
 * before it is parsed: `req.json()` buffers an unbounded body into memory.
 */

/** Default cap for JSON request bodies (16 KiB). Raise per route if needed. */
export const DEFAULT_MAX_BODY_BYTES = 16 * 1024;

/**
 * Require `Content-Type: application/json`.
 *
 * Besides rejecting malformed clients, this is a cheap CSRF control: a
 * cross-site page can only send a JSON content type after a CORS preflight
 * (which this app never approves), so other origins cannot make a visitor's
 * browser spend your AI budget with a `text/plain` "simple request".
 *
 * @throws {AppError} `VALIDATION_ERROR` with HTTP 415.
 */
export function requireJsonContentType(req: Request): void {
  const type = req.headers.get("content-type")?.split(";")[0]?.trim().toLowerCase();
  if (type !== "application/json") {
    throw new AppError({
      code: ERROR_CODES.VALIDATION_ERROR,
      status: 415,
      message: "Content-Type must be application/json.",
    });
  }
}

/**
 * Read and parse a JSON body with a hard byte limit.
 *
 * The limit is enforced on the declared `content-length` *and* on the bytes
 * actually read, so a missing or lying header cannot bypass it.
 *
 * @throws {AppError} `PAYLOAD_TOO_LARGE` (413) or `VALIDATION_ERROR` (400).
 */
export async function readJsonBody(
  req: Request,
  maxBytes: number = DEFAULT_MAX_BODY_BYTES
): Promise<unknown> {
  const declared = Number(req.headers.get("content-length") ?? "0");
  if (declared > maxBytes) {
    throw appErrors.payloadTooLarge("Request body is too large.");
  }

  const raw = await readBodyText(req, maxBytes);
  if (raw === null) {
    throw appErrors.payloadTooLarge("Request body is too large.");
  }

  try {
    return JSON.parse(raw) as unknown;
  } catch {
    throw appErrors.validation("Request body must be valid JSON.");
  }
}

async function readBodyText(req: Request, maxBytes: number): Promise<string | null> {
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
    throw appErrors.validation("Could not read the request body.");
  }

  const bytes = new Uint8Array(total);
  let offset = 0;
  for (const part of parts) {
    bytes.set(part, offset);
    offset += part.byteLength;
  }
  return new TextDecoder().decode(bytes);
}
