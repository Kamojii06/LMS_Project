import { PublicCourseCardSkeleton } from "../_components/PublicCourseCard";
import { RouteLoadingSignal } from "@/components/general/TopNavigationProgress";
import { Skeleton } from "@/components/ui/skeleton";

export default function CoursesLoading() {
  return (
    <div className="mt-5">
      <RouteLoadingSignal />
      <div className="flex flex-col space-y-2 mb-10">
        <Skeleton className="h-9 w-64" />
        <Skeleton className="h-5 w-96 max-w-full" />
      </div>
      <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-6">
        {Array.from({ length: 6 }).map((_, idx) => (
          <PublicCourseCardSkeleton key={idx} />
        ))}
      </div>
    </div>
  );
}
