import { getAiStatus } from "@/lib/ai/status";
import { handleRouteError, ok } from "@/lib/api/response";

export const runtime = "nodejs";

/**
 * GET /api/ai/status
 *
 * Returns whether the AI service is configured, without exposing any secrets.
 * The AI Playground resolves the same data server-side via `getAiStatus()`;
 * this endpoint remains for clients that need it at runtime.
 */
export async function GET(): Promise<Response> {
  try {
    return ok(getAiStatus());
  } catch (error) {
    return handleRouteError(error, { route: "/api/ai/status" });
  }
}
