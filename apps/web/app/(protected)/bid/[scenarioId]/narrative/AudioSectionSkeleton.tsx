"use client";

import { Skeleton } from "@/components/ui/skeleton";

export function AudioSectionSkeleton() {
  return (
    <div className="flex flex-col items-center gap-4 py-6">
      <Skeleton className="h-4 w-64" />
      <div className="flex items-center gap-4">
        <Skeleton className="h-10 w-32" />
        <Skeleton className="h-10 w-40" />
      </div>
    </div>
  );
}
