/**
 * Global test setup.
 *
 * DOM matchers are registered on demand by component tests via the
 * `// @vitest-environment jsdom` + `@testing-library/jest-dom/vitest` docblock,
 * so the Node environment stays free of jsdom-only APIs for unit tests.
 */
import { afterEach } from "vitest";
import { cleanup } from "@testing-library/react";

afterEach(() => {
  cleanup();
});