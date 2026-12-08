import { getLessonContent } from "@/app/data/course/get-lesson-content";
import { getLessonComments } from "@/app/data/discussion/get-lesson-comments";
import { getLessonQuizzesForStudent } from "@/app/data/quiz/get-student-quiz-data";
import { requireUser } from "@/app/data/user/require-user";
import { buttonVariants } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Lock } from "lucide-react";
import Link from "next/link";
import { CourseContent } from "./_components/CourseContent";
import { LessonDiscussionSection } from "./_components/LessonDiscussionSection";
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
  const [user, lesson] = await Promise.all([
    requireUser(),
    getLessonContent(lessonId),
  ]);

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

  const [quizzes, comments] = await Promise.all([
    getLessonQuizzesForStudent(lesson.Chapter.courseId, lesson.id),
    getLessonComments(lesson.id),
  ]);
  const canComplete = quizzes.every((q) => q.hardPassed);

  return (
    <div className="pb-12">
      <CourseContent data={lesson} canComplete={canComplete} />
      <LessonQuizzesSection courseSlug={slug} quizzes={quizzes} />
      <LessonDiscussionSection
        courseSlug={slug}
        lessonId={lesson.id}
        currentUserId={user.id}
        isAdmin={user.role === "admin"}
        comments={comments}
      />
    </div>
  );
}
