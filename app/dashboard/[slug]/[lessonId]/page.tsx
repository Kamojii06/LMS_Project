import { getLessonContent } from "@/app/data/course/get-lesson-content";
import { getLessonQuizzesForStudent } from "@/app/data/quiz/get-student-quiz-data";
import { buttonVariants } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Lock } from "lucide-react";
import Link from "next/link";
import { CourseContent } from "./_components/CourseContent";
import { LessonQuizzesSection } from "./_components/LessonQuizzesSection";

type Params = Promise<{
  slug: string;
  lessonId: string;
}>;

export default async function DashboardLessonPlayerPage({
  params,
}: {
  params: Params;
}) {
  const { slug, lessonId } = await params;
  const lesson = await getLessonContent(lessonId);

  if (lesson.lockedByChapterQuiz) {
    return (
      <div className="max-w-sm mx-auto py-12">
        <Card className="text-center">
          <CardHeader>
            <div className="mx-auto flex size-10 items-center justify-center rounded-full bg-muted mb-1">
              <Lock className="size-5 text-muted-foreground" />
            </div>
            <CardTitle className="text-base">Chapter Locked</CardTitle>
          </CardHeader>
          <CardContent className="flex justify-center gap-2">
            <Link
              href={`/dashboard/${slug}/quiz/${lesson.lockedByChapterQuiz.quizId}`}
              className={buttonVariants({ size: "sm" })}
            >
              {lesson.lockedByChapterQuiz.quizTitle}
            </Link>
          </CardContent>
        </Card>
      </div>
    );
  }

  const quizzes = await getLessonQuizzesForStudent(
    lesson.Chapter.courseId,
    lesson.id
  );
  const canComplete = quizzes.every((q) => q.hardPassed);

  return (
    <div className="pb-12">
      <CourseContent data={lesson} canComplete={canComplete} />
      <LessonQuizzesSection courseSlug={slug} quizzes={quizzes} />
    </div>
  );
}
