"use client";

import { Menu, X } from "lucide-react";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { useEffect, useRef, useState } from "react";

import { Button } from "@/components/ui/button";
import { Sidebar } from "@/components/layout/sidebar";
import { siteConfig } from "@/config/site";
import { cn } from "@/lib/utils";
import type { AppShellProps } from "@/types/layout";

/**
 * The responsive application shell.
 *
 * Desktop: a fixed sidebar beside a scrolling main column that carries the
 * header and page content. Mobile: the same sidebar becomes a slide-in drawer
 * behind an overlay, so navigation never leaves the app frame.
 *
 * The component owns only drawer open/closed state. Navigation items come from
 * `groups`; the active item is derived from `usePathname()`.
 *
 * @example
 * ```tsx
 * <AppShell
 *   groups={[{ label: "Workspace", items: [{ label: "Dashboard", href: "/dashboard", icon: LayoutDashboard }] }]}
 * >
 *   {children}
 * </AppShell>
 * ```
 */
export function AppShell({
  children,
  groups,
  header,
  className,
}: AppShellProps) {
  const pathname = usePathname();
  const [drawerOpen, setDrawerOpen] = useState(false);

  // Closing on navigation is driven by the link handler below (a user event),
  // not an effect, so this is a single render rather than a cascade.
  const closeDrawer = () => setDrawerOpen(false);

  const menuButtonRef = useRef<HTMLButtonElement>(null);
  const closeButtonRef = useRef<HTMLButtonElement>(null);
  const drawerRef = useRef<HTMLDivElement>(null);

  // While the drawer is open it behaves like a modal dialog: focus moves into
  // it, Tab cycles inside it, Escape closes it, and focus returns to the
  // trigger afterwards so keyboard and screen-reader users keep their place.
  useEffect(() => {
    if (!drawerOpen) {
      return;
    }
    const trigger = menuButtonRef.current;
    closeButtonRef.current?.focus();

    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key === "Escape") {
        setDrawerOpen(false);
        return;
      }
      if (event.key !== "Tab" || !drawerRef.current) {
        return;
      }
      const focusable = drawerRef.current.querySelectorAll<HTMLElement>(
        'a[href], button:not([disabled]), [tabindex]:not([tabindex="-1"])'
      );
      const first = focusable[0];
      const last = focusable[focusable.length - 1];
      if (!first || !last) {
        return;
      }
      if (event.shiftKey && document.activeElement === first) {
        event.preventDefault();
        last.focus();
      } else if (!event.shiftKey && document.activeElement === last) {
        event.preventDefault();
        first.focus();
      }
    };
    document.addEventListener("keydown", onKeyDown);
    return () => {
      document.removeEventListener("keydown", onKeyDown);
      trigger?.focus();
    };
  }, [drawerOpen]);

  // Lock body scroll while the drawer is open.
  useEffect(() => {
    if (!drawerOpen) {
      return;
    }
    const previous = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    return () => {
      document.body.style.overflow = previous;
    };
  }, [drawerOpen]);

  const navContent = (
    <Sidebar groups={groups} currentPath={pathname} onNavigate={closeDrawer} />
  );

  return (
    <div className={cn("min-h-dvh bg-background", className)}>
      <a
        href="#main-content"
        className="sr-only focus:not-sr-only focus:fixed focus:left-4 focus:top-3 focus:z-toast focus:rounded-md focus:bg-surface-elevated focus:px-3 focus:py-2 focus:text-sm focus:font-medium focus:text-foreground focus:shadow-elevated"
      >
        Skip to content
      </a>
      <div className="hidden lg:fixed lg:inset-y-0 lg:left-0 lg:z-sidebar lg:flex lg:w-64 lg:flex-col">
        {navContent}
      </div>

      <div className="flex min-w-0 flex-1 flex-col lg:pl-64">
        <header className="sticky top-0 z-header flex h-14 items-center gap-3 border-b border-border bg-background/80 px-4 backdrop-blur sm:px-6">
          <Button
            ref={menuButtonRef}
            variant="ghost"
            size="icon"
            aria-label="Open navigation"
            aria-expanded={drawerOpen}
            aria-controls="mobile-navigation"
            className="lg:hidden"
            onClick={() => setDrawerOpen(true)}
          >
            <Menu className="size-5" aria-hidden />
          </Button>
          {header ?? <ShellHeader />}
        </header>

        <main
          id="main-content"
          tabIndex={-1}
          className="flex-1 px-4 py-6 focus:outline-none sm:px-6 lg:px-8"
        >
          {children}
        </main>
      </div>

      {drawerOpen ? (
        <>
          <div
            aria-hidden
            className="fixed inset-0 z-overlay bg-foreground/40 backdrop-blur-sm lg:hidden"
            onClick={() => setDrawerOpen(false)}
          />
          <div
            ref={drawerRef}
            id="mobile-navigation"
            role="dialog"
            aria-modal="true"
            aria-label="Navigation"
            className="fixed inset-y-0 left-0 z-sidebar w-72 max-w-[85vw] border-r border-border bg-surface shadow-modal lg:hidden"
          >
            <div className="flex items-center justify-between border-b border-border px-4 py-3">
              <span className="text-sm font-semibold text-foreground">Menu</span>
              <Button
                ref={closeButtonRef}
                variant="ghost"
                size="icon"
                aria-label="Close navigation"
                onClick={() => setDrawerOpen(false)}
              >
                <X className="size-4" aria-hidden />
              </Button>
            </div>
            <div className="h-[calc(100%-3.5rem)] overflow-y-auto">{navContent}</div>
          </div>
        </>
      ) : null}
    </div>
  );
}

/** Fallback header content when no `header` slot is supplied. */
function ShellHeader() {
  return (
    <span className="flex items-center gap-2 text-sm font-medium text-muted-foreground">
      <Link href="/" className="hover:text-foreground">
        {siteConfig.name}
      </Link>
    </span>
  );
}

