import { RouteLoadingSignal } from "@/components/general/TopNavigationProgress";
import { Skeleton } from "@/components/ui/skeleton";

export default function CourseSlugLoading() {
  return (
    <div className="space-y-6 pb-12">
      <RouteLoadingSignal />
      <Skeleton className="aspect-video w-full rounded-xl" />
      <div className="space-y-2">
        <Skeleton className="h-8 w-2/3" />
        <Skeleton className="h-4 w-1/2" />
      </div>
      <Skeleton className="h-40 w-full rounded-xl" />
    </div>
  );
}
