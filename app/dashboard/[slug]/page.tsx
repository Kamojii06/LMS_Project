import { getCoursePlayData } from "@/app/data/course/get-enrolled-courses";
import { EmptyState } from "@/components/general/EmptyState";
import { redirect } from "next/navigation";

type Params = Promise<{ slug: string }>;

export default async function DashboardCourseEntryPage({
  params,
}: {
  params: Params;
}) {
  const { slug } = await params;
  const course = await getCoursePlayData(slug);

  const firstLesson = course.chapter.flatMap((ch) => ch.lessons)[0];

  if (firstLesson) {
    redirect(`/dashboard/${course.slug}/${firstLesson.id}`);
  }

  return (
    <div className="py-12">
      <EmptyState
        title="No lessons published yet"
        description={`"${course.title}" does not have any lessons available yet. Please check back soon!`}
        buttonText="Back to Dashboard"
        href="/dashboard"
      />
    </div>
  );
}
