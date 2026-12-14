import { RouteLoadingSignal } from "@/components/general/TopNavigationProgress";
import { Skeleton } from "@/components/ui/skeleton";

export default function AttemptReviewLoading() {
  return (
    <div className="max-w-3xl mx-auto space-y-6 py-4">
      <RouteLoadingSignal />
      <Skeleton className="h-28 w-full rounded-xl" />
      <Skeleton className="h-52 w-full rounded-xl" />
      <Skeleton className="h-52 w-full rounded-xl" />
    </div>
  );
}
