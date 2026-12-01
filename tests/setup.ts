/**
 * Global test setup.
 *
 * Runs for every test file. DOM matchers and `cleanup` are only registered
 * when the file opted into `jsdom`, so Node-only unit tests stay clean.
 */
import { afterEach } from "vitest";

if (typeof document !== "undefined") {
  const { cleanup } = await import("@testing-library/react");
  afterEach(() => {
    cleanup();
  });
}