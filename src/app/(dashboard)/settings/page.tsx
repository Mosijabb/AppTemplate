import { SettingsClient } from "@/features/settings/SettingsClient";

export const metadata = { title: "Settings" };

/**
 * Public settings route. No authentication is required in this template;
 * authentication is an optional extension per the architecture spec.
 *
 * User data is placeholder/demo data. Future applications replace this with
 * their own data layer. The page is statically prerendered while it only uses
 * demo data; reading the session (`cookies()`/`headers()`) later makes it
 * dynamic automatically, so no `dynamic = "force-dynamic"` is needed.
 */
export default function SettingsRoute() {
  const user = {
    name: "Demo User",
    email: "demo@example.com",
    image: null,
    emailVerified: "2024-01-15",
    createdAt: "2024-01-15",
  };

  return <SettingsClient user={user} />;
}
