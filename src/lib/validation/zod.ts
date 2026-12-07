import { z } from "zod";

/**
 * The project's Zod entry point — import `z` from here, not from "zod"
 * (enforced by ESLint `no-restricted-imports`).
 *
 * Why: Zod 4 compiles object parsers with `new Function` for speed, and to
 * decide whether it may, it probes `new Function("")` once. Under the app's
 * strict CSP (no `'unsafe-eval'` in production) that probe is blocked and the
 * browser reports a CSP violation on every page with a form. `jitless` skips
 * the probe and uses the interpreted parser: identical results, no eval, no
 * violation. It must run before any schema is created, which importing `z`
 * from this module guarantees.
 */
z.config({ jitless: true });

export { z };
export type { ZodType } from "zod";
