import { RouteLoadingSignal } from "@/components/general/TopNavigationProgress";
import { Skeleton } from "@/components/ui/skeleton";

export default function LessonPlayerLoading() {
  return (
    <div className="space-y-6 pb-12">
      <RouteLoadingSignal />
      <Skeleton className="aspect-video w-full rounded-xl" />
      <div className="flex items-center justify-between gap-4">
        <Skeleton className="h-8 w-1/2" />
        <Skeleton className="h-9 w-36 rounded-md" />
      </div>
      <Skeleton className="h-32 w-full rounded-xl" />
      <Skeleton className="h-44 w-full rounded-xl" />
    </div>
  );
}
