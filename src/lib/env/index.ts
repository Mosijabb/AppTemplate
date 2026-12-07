// ---------------------------------------------------------------------------
// Server environment (server-side only)
// ---------------------------------------------------------------------------
// `server-only` makes a client import of this barrel a *build error*, so a
// `"use client"` module cannot transitively pull server configuration into
// the browser bundle.
//
// Layout of configuration in this template:
//   - Public, build-time values (NEXT_PUBLIC_*) → `src/config/site.ts`
//   - Server variables: catalogue + fail-fast validation → `./validate.ts`
//     (run once at startup by `src/instrumentation.ts`)
//   - Typed runtime readers for a subsystem stay next to it:
//       OpenRouter → `src/lib/openrouter/config.ts` (`resolveOpenRouterConfig`)
//       Rate limit → `src/lib/ai/rate-limit/config.ts` (`resolveRateLimitConfig`)
//
// When adding a variable: add it to `.env.example`, to the schema in
// `./validate.ts`, and read it through a typed resolver — never sprinkle
// `process.env.X` through feature code.
import "server-only";

export {
  formatEnvReport,
  validateServerEnv,
  type EnvValidationResult,
  type ServerEnv,
} from "./validate";
