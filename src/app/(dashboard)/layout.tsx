import { AppLayout } from "@/components/layout/app-layout";

/**
 * Shared frame for the application area (dashboard, workflow, playground,
 * settings).
 *
 * Living in a route-group layout (instead of each page wrapping itself in
 * `AppLayout`) means the shell — sidebar, header, theme toggle — is rendered
 * once and preserved across client-side navigations: only the page segment
 * re-renders, and drawer/scroll state is not torn down on every route change.
 */
export default function DashboardAreaLayout({ children }: { children: React.ReactNode }) {
  return <AppLayout>{children}</AppLayout>;
}
