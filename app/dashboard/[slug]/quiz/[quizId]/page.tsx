import { getQuizPlaySessionData } from "@/app/data/quiz/get-student-quiz-data";
import { buttonVariants } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { ArrowLeft, HelpCircle, Lock } from "lucide-react";
import Link from "next/link";
import { QuizletLearnPlayer } from "./_components/QuizletLearnPlayer";

type Params = Promise<{
  slug: string;
  quizId: string;
}>;

type SearchParams = Promise<{
  retry?: string;
}>;

export default async function StudentQuizPlayPage({
  params,
  searchParams,
}: {
  params: Params;
  searchParams: SearchParams;
}) {
  const [{ slug, quizId }, { retry }] = await Promise.all([
    params,
    searchParams,
  ]);
  const sessionData = await getQuizPlaySessionData(slug, quizId);
  const backHref = sessionData.quiz.fallbackLessonId
    ? `/dashboard/${slug}/${sessionData.quiz.fallbackLessonId}`
    : `/dashboard/${slug}/mastery`;

  if (sessionData.status === "locked") {
    return (
      <div className="max-w-sm mx-auto py-12">
        <Card className="text-center">
          <CardHeader>
            <div className="mx-auto flex size-10 items-center justify-center rounded-full bg-muted mb-1">
              <Lock className="size-5 text-muted-foreground" />
            </div>
            <CardTitle className="text-base">Quiz Locked</CardTitle>
          </CardHeader>
          <CardContent className="space-y-4">
            <div className="flex flex-wrap justify-center gap-2">
              {sessionData.quiz.missingPrerequisites.map((p) => (
                <Link
                  key={p.id}
                  href={`/dashboard/${slug}/quiz/${p.id}`}
                  className={buttonVariants({ variant: "secondary", size: "sm" })}
                >
                  {p.title}
                </Link>
              ))}
            </div>

            <div className="flex justify-center">
              <Link
                href={backHref}
                className={buttonVariants({ variant: "outline", size: "sm" })}
              >
                <ArrowLeft className="size-4 mr-1.5" />
                Back
              </Link>
            </div>
          </CardContent>
        </Card>
      </div>
    );
  }

  if (sessionData.questions.length === 0) {
    return (
      <div className="max-w-sm mx-auto py-12">
        <Card className="text-center">
          <CardHeader>
            <div className="mx-auto flex size-10 items-center justify-center rounded-full bg-muted mb-1">
              <HelpCircle className="size-5 text-muted-foreground" />
            </div>
            <CardTitle className="text-base">No Questions Yet</CardTitle>
          </CardHeader>
          <CardContent className="flex justify-center">
            <Link
              href={backHref}
              className={buttonVariants({ variant: "outline", size: "sm" })}
            >
              <ArrowLeft className="size-4 mr-1.5" />
              Back
            </Link>
          </CardContent>
        </Card>
      </div>
    );
  }

  return (
    <QuizletLearnPlayer
      key={retry ?? "initial"}
      courseSlug={slug}
      quiz={sessionData.quiz}
      questions={sessionData.questions}
    />
  );
}
