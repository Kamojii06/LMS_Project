import { RouteLoadingSignal } from "@/components/general/TopNavigationProgress";
import { Skeleton } from "@/components/ui/skeleton";

export default function QuizPlayLoading() {
  return (
    <div className="max-w-3xl mx-auto space-y-6 py-4">
      <RouteLoadingSignal />
      <div className="flex items-center justify-between">
        <Skeleton className="h-7 w-48" />
        <Skeleton className="h-6 w-24 rounded-full" />
      </div>
      <Skeleton className="h-2 w-full rounded-full" />
      <Skeleton className="h-72 w-full rounded-xl" />
    </div>
  );
}
