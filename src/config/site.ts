/**
 * Site identity — the single source of truth for the product name and URLs.
 *
 * Client-safe: only `NEXT_PUBLIC_*` variables are read here, and Next.js
 * inlines them at **build time** (changing them requires a rebuild/redeploy).
 * Never read a server secret in this file.
 *
 * Used by: root metadata (`app/layout.tsx`), the web manifest
 * (`app/manifest.ts`), the app shell brand (`components/layout`), the landing
 * page, and the OpenRouter `appTitle` fallback.
 *
 * To rename a fork: set `NEXT_PUBLIC_APP_NAME` (and `NEXT_PUBLIC_APP_URL`), or
 * change the defaults below.
 */

const DEFAULT_APP_NAME = "MosiTemplate";
const DEFAULT_APP_URL = "http://localhost:3000";

function readName(): string {
  const value = process.env.NEXT_PUBLIC_APP_NAME?.trim();
  return value ? value : DEFAULT_APP_NAME;
}

function readUrl(): string {
  const value = process.env.NEXT_PUBLIC_APP_URL?.trim();
  if (!value) {
    return DEFAULT_APP_URL;
  }
  try {
    // Normalise (and reject garbage) without throwing at import time.
    return new URL(value).origin;
  } catch {
    return DEFAULT_APP_URL;
  }
}

export const siteConfig = {
  /** Product name shown in the UI, metadata and manifest. */
  name: readName(),
  /** Short name for the manifest / tight spaces. */
  shortName: readName(),
  /** One-line description used in metadata. */
  description:
    "A reusable Next.js App Router SaaS starter with a server-side OpenRouter integration.",
  /** Canonical origin of the deployed app (used for `metadataBase`). */
  url: readUrl(),
  /** Source repository (landing page links / quick start). */
  repositoryUrl: "https://github.com/mosijabb/AppTemplate",
} as const;

/** Directory `git clone` creates for `siteConfig.repositoryUrl`. */
export const repositoryDirName =
  siteConfig.repositoryUrl.split("/").filter(Boolean).pop() ?? siteConfig.name;

export type SiteConfig = typeof siteConfig;
