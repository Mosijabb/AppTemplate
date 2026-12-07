import type { MetadataRoute } from "next";

import { siteConfig } from "@/config/site";

/**
 * Web app manifest (`/manifest.webmanifest`), generated from `siteConfig` so
 * the installable-app name always matches the UI. Add `icons` once the fork
 * has its own brand assets in `public/`.
 */
export default function manifest(): MetadataRoute.Manifest {
  return {
    name: siteConfig.name,
    short_name: siteConfig.shortName,
    description: siteConfig.description,
    start_url: "/",
    display: "standalone",
  };
}
