import { Skeleton } from "@/components/ui/skeleton";

/**
 * Instant loading state for the application area.
 *
 * Shown inside the persistent shell while a dynamic page segment renders, so
 * navigation gets immediate feedback instead of appearing to hang.
 */
export default function Loading() {
  return (
    <div className="space-y-6" aria-busy="true">
      <span className="sr-only" role="status">
        Loading…
      </span>
      <div className="space-y-2">
        <Skeleton className="h-8 w-48" />
        <Skeleton className="h-4 w-72 max-w-full" />
      </div>
      <div className="grid gap-4 md:grid-cols-3">
        <Skeleton className="h-28" />
        <Skeleton className="h-28" />
        <Skeleton className="h-28" />
      </div>
      <Skeleton className="h-64" />
    </div>
  );
}
