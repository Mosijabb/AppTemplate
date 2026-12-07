"use client";

import Link from "next/link";

import { AppShell } from "@/components/layout/app-shell";
import { siteConfig } from "@/config/site";
import { appNavGroups } from "@/features/layout";
import { ThemeToggle } from "@/components/ui/theme-toggle";

/**
 * Wraps authenticated-area content in the responsive application shell.
 *
 * `AppShell` is a client component (it owns the mobile drawer state), so it is
 * rendered here rather than from a server page. Every page in the area should
 * render its content as `children` and let this own the frame.
 */
export function AppLayout({
  children,
  className,
}: {
  children: React.ReactNode;
  className?: string;
}) {
  return (
    <AppShell
      groups={appNavGroups}
      header={
        <div className="flex flex-1 items-center justify-between gap-3">
          {/* Brand link, not a heading: each page owns its single <h1>. */}
          <Link
            href="/"
            className="truncate rounded-sm text-base font-semibold text-foreground transition-colors hover:text-primary"
          >
            {siteConfig.name}
          </Link>
          <ThemeToggle />
        </div>
      }
      className={className}
    >
      {children}
    </AppShell>
  );
}