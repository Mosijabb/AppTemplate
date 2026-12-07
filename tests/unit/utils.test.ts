import { describe, expect, it } from "vitest";

import { cn } from "@/lib/utils";

/**
 * Sanity check that the shared utility compiles and behaves as expected.
 *
 * The full component suite is added in Phase 3; this file exists so that
 * `tsc --noEmit` and `vitest run` have something meaningful to validate on the
 * Day-1 skeleton.
 */
describe("cn", () => {
  it("merges conditional class names", () => {
    expect(cn("p-4", false && "hidden", ["text-sm", undefined])).toBe("p-4 text-sm");
  });

  it("lets a consumer override a conflicting utility", () => {
    expect(cn("p-4", "p-8")).toBe("p-8");
  });
});
describe("CSP-safe Zod entry point", () => {
  it("runs Zod jitless so no `new Function` probe trips the strict CSP", async () => {
    const { z } = await import("@/lib/validation/zod");
    expect(z.config().jitless).toBe(true);
    expect(z.object({ a: z.string() }).parse({ a: "ok" })).toEqual({ a: "ok" });
  });
});
