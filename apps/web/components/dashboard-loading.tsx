import { Skeleton } from "@heroui/react";

/**
 * Shown the moment a sidebar link is clicked, while the page's data loads.
 * Next only shows it for segments that have their own loading.tsx, so every
 * route folder with child pages re-exports this component.
 */
export function DashboardLoading() {
  return (
    <div aria-busy="true" className="space-y-6">
      <span className="sr-only" role="status">
        Loading page
      </span>
      <div className="space-y-2">
        <Skeleton className="h-8 w-48 rounded-lg" />
        <Skeleton className="h-4 w-72 max-w-full rounded-lg" />
      </div>
      <Skeleton className="h-28 w-full rounded-2xl" />
      <Skeleton className="h-96 w-full rounded-2xl" />
    </div>
  );
}
