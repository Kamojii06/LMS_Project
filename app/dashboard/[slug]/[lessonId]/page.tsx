import { getCourseSidebarData } from "@/app/data/course/get-course-sidebar-data";
import { getLessonContent } from "@/app/data/course/get-lesson-content";
import { getLessonComments } from "@/app/data/discussion/get-lesson-comments";
import { getLessonQuizzesForStudent } from "@/app/data/quiz/get-student-quiz-data";
import { requireUser } from "@/app/data/user/require-user";
import { buttonVariants } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Skeleton } from "@/components/ui/skeleton";
import { isDemoUser } from "@/lib/demo-account";
import { Lock } from "lucide-react";
import Link from "next/link";
import { Suspense } from "react";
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
  const sidebarPromise = getCourseSidebarData(slug);
  const quizzesPromise = sidebarPromise
    .then((sidebar) => getLessonQuizzesForStudent(sidebar.course.id, lessonId))
    .catch(() => []);

  const [user, lesson, quizzes] = await Promise.all([
    requireUser(),
    getLessonContent(lessonId),
    quizzesPromise,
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

  const isDemo = isDemoUser(user);
  const canComplete = !isDemo && quizzes.every((q) => q.hardPassed);

  return (
    <div className="pb-12">
      <CourseContent data={lesson} canComplete={canComplete} isDemo={isDemo} />
      <LessonQuizzesSection
        courseSlug={slug}
        quizzes={quizzes}
        isDemo={isDemo}
      />
      <Suspense fallback={<DiscussionSkeleton />}>
        <LessonDiscussionLoader
          courseSlug={slug}
          lessonId={lesson.id}
          currentUserId={user.id}
          isAdmin={user.role === "admin"}
          isDemo={isDemo}
        />
      </Suspense>
    </div>
  );
}

async function LessonDiscussionLoader({
  courseSlug,
  lessonId,
  currentUserId,
  isAdmin,
  isDemo,
}: {
  courseSlug: string;
  lessonId: string;
  currentUserId: string;
  isAdmin: boolean;
  isDemo: boolean;
}) {
  const comments = await getLessonComments(lessonId);
  return (
    <LessonDiscussionSection
      courseSlug={courseSlug}
      lessonId={lessonId}
      currentUserId={currentUserId}
      isAdmin={isAdmin}
      isDemo={isDemo}
      comments={comments}
    />
  );
}

function DiscussionSkeleton() {
  return (
    <div className="mt-8 space-y-3 border-t border-border pt-6">
      <Skeleton className="h-6 w-48" />
      <Skeleton className="h-24 w-full rounded-lg" />
      <Skeleton className="h-16 w-full rounded-lg" />
    </div>
  );
}
