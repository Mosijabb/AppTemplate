import { defineConfig, globalIgnores } from "eslint/config";
import nextVitals from "eslint-config-next/core-web-vitals";
import nextTs from "eslint-config-next/typescript";

/** @type {import("eslint").Linter.Config[]} */
const eslintConfig = defineConfig([
  ...nextVitals,
  ...nextTs,
  {
    files: ["**/*.ts", "**/*.tsx"],
    rules: {
      "@typescript-eslint/no-unused-vars": [
        "error",
        {
          argsIgnorePattern: "^_",
          varsIgnorePattern: "^_",
          caughtErrorsIgnorePattern: "^_",
        },
      ],
    },
  },
  {
    // Zod must be configured (jitless, no `new Function` probe) before any
    // schema exists, or the strict CSP reports an eval violation. See
    // src/lib/validation/zod.ts.
    files: ["src/**/*.ts", "src/**/*.tsx"],
    ignores: ["src/lib/validation/zod.ts"],
    rules: {
      "@typescript-eslint/no-restricted-imports": [
        "error",
        {
          paths: [
            {
              name: "zod",
              message: 'Import { z } from "@/lib/validation/zod" (CSP-safe, jitless Zod).',
              allowTypeImports: true,
            },
            {
              name: "zod/mini",
              message: 'Import { z } from "@/lib/validation/zod" (CSP-safe, jitless Zod).',
            },
          ],
        },
      ],
    },
  },
  globalIgnores([
    ".next/**",
    "out/**",
    "build/**",
    "coverage/**",
    "next-env.d.ts",
    "public/**",
  ]),
]);

export default eslintConfig;