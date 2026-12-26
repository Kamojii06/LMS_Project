import { getCourseSidebarData } from "@/app/data/course/get-course-sidebar-data";
import { EmptyState } from "@/components/general/EmptyState";
import { redirect } from "next/navigation";

type Params = Promise<{ slug: string }>;

export default async function DashboardCourseEntryPage({
  params,
}: {
  params: Params;
}) {
  const { slug } = await params;
  const { course } = await getCourseSidebarData(slug);

  let prevChaptersCleared = true;

  for (const ch of course.chapter) {
    if (!prevChaptersCleared) break;

    for (const lesson of ch.lessons) {
      const isCompleted = lesson.lessonProgress.some((p) => p.completed);
      const allQuizzesPassed = lesson.quizzes.every((q) =>
        q.masteries.some((m) => m.hardPassed)
      );

      if (!isCompleted || !allQuizzesPassed) {
        redirect(`/dashboard/${course.slug}/${lesson.id}`);
      }
    }

    if (ch.chapterQuiz && ch.chapterQuiz.blocksNextChapter) {
      const chapterPassed = ch.chapterQuiz.completed;
      if (!chapterPassed) {
        redirect(`/dashboard/${course.slug}/quiz/${ch.chapterQuiz.id}`);
      }
      prevChaptersCleared = chapterPassed;
    }
  }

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
