import { RouteLoadingSignal } from "@/components/general/TopNavigationProgress";
import { Skeleton } from "@/components/ui/skeleton";

export default function CourseDetailLoading() {
  return (
    <div className="grid grid-cols-1 gap-8 lg:grid-cols-3 mt-5">
      <RouteLoadingSignal />
      <div className="order-1 lg:col-span-2 space-y-6">
        <Skeleton className="aspect-video w-full rounded-xl" />
        <div className="space-y-3">
          <Skeleton className="h-10 w-3/4" />
          <Skeleton className="h-5 w-full" />
          <Skeleton className="h-5 w-2/3" />
        </div>
        <div className="flex gap-3">
          <Skeleton className="h-7 w-24 rounded-full" />
          <Skeleton className="h-7 w-28 rounded-full" />
          <Skeleton className="h-7 w-24 rounded-full" />
        </div>
        <Skeleton className="h-44 w-full rounded-xl" />
      </div>
      <div className="order-2 lg:col-span-1">
        <Skeleton className="h-80 w-full rounded-xl" />
      </div>
    </div>
  );
}
