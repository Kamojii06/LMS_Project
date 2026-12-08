import { getCourseMasteryMapData } from "@/app/data/quiz/get-student-quiz-data";
import { Badge } from "@/components/ui/badge";
import { buttonVariants } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { cn } from "@/lib/utils";
import {
  ArrowDown,
  Award,
  BookOpen,
  CheckCircle2,
  Compass,
  GitBranch,
  Lock,
  MapIcon,
  Play,
  RotateCcw,
} from "lucide-react";
import Link from "next/link";
import { LearnerProfileSimulator } from "./_components/LearnerProfileSimulator";
import { RecentAttemptsCard } from "./_components/RecentAttemptsCard";

type Params = Promise<{ slug: string }>;

export default async function CourseMasteryMapPage({
  params,
}: {
  params: Params;
}) {
  const { slug } = await params;
  const {
    course,
    quizzes,
    tiers,
    recommendation,
    simulation,
    stats,
    recentAttempts,
  } = await getCourseMasteryMapData(slug);

  return (
    <div className="space-y-8 pb-12">
      <div className="flex flex-wrap items-start justify-between gap-4">
        <div className="space-y-1">
          <h1 className="text-2xl font-bold tracking-tight">Mastery Map</h1>
          <p className="text-sm text-muted-foreground">
            {course.title} • {stats.masteredCount}/{stats.totalQuizzes} mastered
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <Badge variant="outline">
            Unlocked: {stats.unlockedCount}/{stats.totalQuizzes}
          </Badge>
          <Badge variant="secondary">Attempts: {stats.totalAttempts}</Badge>
        </div>
      </div>

      {quizzes.length > 0 && recommendation.quizId && (
        <Card
          className={cn(
            "py-0 overflow-hidden",
            recommendation.type === "remediation"
              ? "border-amber-500/40 bg-amber-500/5"
              : "border-primary/40 bg-primary/5"
          )}
        >
          <CardContent className="p-4 flex flex-wrap items-center justify-between gap-4">
            <div className="flex items-start gap-3 min-w-0">
              <div
                className={cn(
                  "flex size-9 shrink-0 items-center justify-center rounded-lg",
                  recommendation.type === "remediation"
                    ? "bg-amber-500/15 text-amber-600 dark:text-amber-400"
                    : "bg-primary/15 text-primary"
                )}
              >
                {recommendation.type === "remediation" ? (
                  <RotateCcw className="size-4" />
                ) : (
                  <Compass className="size-4" />
                )}
              </div>

              <div className="min-w-0 space-y-0.5">
                <p className="text-xs font-medium text-muted-foreground">
                  {recommendation.type === "remediation"
                    ? "Adaptive Remediation"
                    : recommendation.type === "chapter_final"
                    ? "Chapter Assessment Ready"
                    : recommendation.type === "reinforce"
                    ? "Mastery Reinforcement"
                    : "Recommended Next Step"}
                </p>
                <p className="font-semibold text-sm truncate">
                  {recommendation.quizTitle}
                </p>
                <p className="text-xs text-muted-foreground">
                  {recommendation.reason}
                </p>
              </div>
            </div>

            <div className="flex items-center gap-2 shrink-0">
              {recommendation.type === "remediation" &&
                recommendation.lessonId && (
                  <Link
                    href={`/dashboard/${slug}/${recommendation.lessonId}`}
                    className={buttonVariants({
                      size: "sm",
                      variant: "outline",
                    })}
                  >
                    <BookOpen className="size-3.5 mr-1.5" />
                    Review Lesson
                  </Link>
                )}

              <Link
                href={`/dashboard/${slug}/quiz/${recommendation.quizId}`}
                className={buttonVariants({ size: "sm" })}
              >
                <Play className="size-3.5 mr-1.5" />
                {recommendation.type === "remediation" ? "Retry Quiz" : "Start"}
              </Link>
            </div>
          </CardContent>
        </Card>
      )}

      {quizzes.length === 0 ? (
        <Card className="p-8 text-center space-y-2">
          <MapIcon className="size-8 mx-auto text-muted-foreground" />
          <p className="font-medium text-sm">No quizzes yet</p>
        </Card>
      ) : (
        <div className="space-y-6">
          {tiers.map((tierQuizzes, tierIdx) => (
            <div key={tierIdx} className="space-y-3">
              {tierIdx > 0 && (
                <div className="flex justify-center">
                  <ArrowDown className="size-4 text-muted-foreground" />
                </div>
              )}

              <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                {tierQuizzes.map((quiz) => {
                  const canPlay =
                    quiz.unlocked && quiz.questionCounts.total > 0;
                  const lastAttempt = quiz.attempts[0];
                  const bestAttempt = quiz.attempts.reduce<
                    (typeof quiz.attempts)[number] | null
                  >(
                    (best, curr) =>
                      !best || curr.correctCount > best.correctCount
                        ? curr
                        : best,
                    null
                  );
                  const displayCount = Math.min(
                    quiz.questionCount,
                    quiz.questionCounts.total
                  );
                  const isRecommended =
                    recommendation.quizId === quiz.id && !quiz.hardPassed;

                  return (
                    <Card
                      key={quiz.id}
                      className={cn(
                        "py-0 gap-0 overflow-hidden",
                        quiz.hardPassed && "border-emerald-500/50",
                        isRecommended && "ring-1 ring-primary/50",
                        !quiz.unlocked && "opacity-75 bg-muted/20"
                      )}
                    >
                      <CardHeader className="py-4 border-b space-y-1.5">
                        <div className="flex items-start justify-between gap-2">
                          <div className="space-y-1 min-w-0">
                            {quiz.lessonId ? (
                              <Link
                                href={`/dashboard/${slug}/${quiz.lessonId}`}
                                className="inline-flex items-center gap-1 text-xs text-muted-foreground hover:text-primary"
                              >
                                <BookOpen className="size-3" />
                                {quiz.lessonTitle}
                              </Link>
                            ) : (
                              <span className="inline-flex items-center gap-1 text-xs text-primary font-medium">
                                <Award className="size-3.5" />
                                {quiz.chapterTitle}
                              </span>
                            )}
                            <CardTitle className="text-base truncate">
                              {quiz.title}
                            </CardTitle>
                          </div>

                          {quiz.hardPassed ? (
                            <Badge
                              variant="outline"
                              className="border-emerald-500/40 bg-emerald-500/10 text-emerald-700 dark:text-emerald-400 shrink-0"
                            >
                              <CheckCircle2 className="size-3 mr-1" />
                              Completed
                            </Badge>
                          ) : !quiz.unlocked ? (
                            <Badge variant="secondary" className="shrink-0">
                              <Lock className="size-3 mr-1" />
                              Locked
                            </Badge>
                          ) : isRecommended ? (
                            <Badge variant="outline" className="shrink-0">
                              {recommendation.type === "remediation"
                                ? "Needs Review"
                                : "Recommended"}
                            </Badge>
                          ) : null}
                        </div>

                        {quiz.prerequisites.length > 0 && (
                          <div className="flex flex-wrap items-center gap-1.5 pt-1">
                            <GitBranch className="size-3 text-muted-foreground shrink-0" />
                            {quiz.prerequisites.map((prereq) => (
                              <span
                                key={prereq.id}
                                className={cn(
                                  "inline-flex items-center gap-1 rounded px-1.5 py-0.5 text-[10px] border",
                                  prereq.passed
                                    ? "border-emerald-500/30 bg-emerald-500/10 text-emerald-700 dark:text-emerald-400"
                                    : "border-border bg-muted/50 text-muted-foreground"
                                )}
                              >
                                {prereq.passed ? (
                                  <CheckCircle2 className="size-2.5" />
                                ) : (
                                  <Lock className="size-2.5" />
                                )}
                                {prereq.title}
                              </span>
                            ))}
                          </div>
                        )}
                      </CardHeader>

                      <CardContent className="p-4 flex items-center justify-between gap-3">
                        <div className="text-xs text-muted-foreground space-x-2">
                          <span>
                            {quiz.unlocked
                              ? `Pass: ${quiz.requiredCorrect}/${displayCount}`
                              : "Locked"}
                          </span>

                          {bestAttempt && (
                            <span className="font-medium text-foreground">
                              Best: {bestAttempt.correctCount}/
                              {bestAttempt.totalQuestions}
                            </span>
                          )}

                          {lastAttempt && (
                            <Link
                              href={`/dashboard/${slug}/attempts/${lastAttempt.id}`}
                              className="text-primary hover:underline font-medium"
                            >
                              Review
                            </Link>
                          )}
                        </div>

                        {canPlay ? (
                          <Link
                            href={`/dashboard/${slug}/quiz/${quiz.id}`}
                            className={buttonVariants({
                              size: "sm",
                              variant: quiz.hardPassed ? "outline" : "default",
                            })}
                          >
                            <Play className="size-3.5 mr-1" />
                            {quiz.attempts.length > 0 ? "Retry" : "Start"}
                          </Link>
                        ) : (
                          <span
                            className={buttonVariants({
                              size: "sm",
                              variant: "secondary",
                              className: "pointer-events-none opacity-60",
                            })}
                          >
                            <Lock className="size-3.5 mr-1" />
                            Locked
                          </span>
                        )}
                      </CardContent>
                    </Card>
                  );
                })}
              </div>
            </div>
          ))}
        </div>
      )}

      <LearnerProfileSimulator simulation={simulation} />

      <RecentAttemptsCard slug={slug} recentAttempts={recentAttempts} />
    </div>
  );
}
