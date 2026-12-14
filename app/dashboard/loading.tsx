import { PublicCourseCardSkeleton } from "@/app/(public)/_components/PublicCourseCard";
import { RouteLoadingSignal } from "@/components/general/TopNavigationProgress";
import { Skeleton } from "@/components/ui/skeleton";

export default function DashboardLoading() {
  return (
    <div className="space-y-12">
      <RouteLoadingSignal />
      <section className="space-y-4">
        <div className="space-y-2">
          <Skeleton className="h-9 w-56" />
          <Skeleton className="h-5 w-80 max-w-full" />
        </div>
        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-6">
          {Array.from({ length: 3 }).map((_, idx) => (
            <PublicCourseCardSkeleton key={idx} />
          ))}
        </div>
      </section>
    </div>
  );
}
