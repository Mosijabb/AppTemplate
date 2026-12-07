import type { Metadata } from "next";
import { connection } from "next/server";

import { PlaygroundClient, type PlaygroundStatus } from "@/features/ai-playground/PlaygroundClient";
import { getAiAccessState } from "@/lib/ai/access";
import { getAiStatus } from "@/lib/ai/status";
import { logger } from "@/lib/logger";

export const metadata: Metadata = { title: "AI Playground" };

/**
 * AI Playground route. When an `Auth` implementation is configured
 * (`src/lib/auth`, e.g. AUTH_PASSWORD + AUTH_SECRET) it shows a sign-in prompt
 * to anonymous visitors; the API routes enforce the same rule server-side.
 *
 * The AI configuration is resolved here, on the server, and handed to the
 * client as a small secret-free object. That removes the client-side
 * `/api/ai/status` round trip (and its loading spinner) before the right UI
 * can render. Chat history is kept in client-side state only.
 */
export default async function PlaygroundPage() {
  // Read the environment per request rather than freezing it into the build
  // output, so adding a key and restarting is enough to enable the playground.
  await connection();

  let status: PlaygroundStatus;
  try {
    const { configured, defaultModel, allowedModels } = getAiStatus();
    const { authRequired, signedIn } = await getAiAccessState();
    status = { configured, defaultModel, allowedModels, authRequired, signedIn };
  } catch (error) {
    // Misconfiguration (e.g. default model not allowlisted) shows the setup
    // screen instead of crashing the route.
    logger.error("playground.status", {
      error: error instanceof Error ? error.message : "unknown",
    });
    status = { configured: false, defaultModel: "", allowedModels: [] };
  }

  return <PlaygroundClient status={status} />;
}
