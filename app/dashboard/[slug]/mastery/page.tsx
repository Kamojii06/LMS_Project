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
  GitBranch,
  Lock,
  MapIcon,
  Play,
} from "lucide-react";
import Link from "next/link";
import { RecentAttemptsCard } from "./_components/RecentAttemptsCard";

type Params = Promise<{ slug: string }>;

export default async function CourseMasteryMapPage({
  params,
}: {
  params: Params;
}) {
  const { slug } = await params;
  const { course, quizzes, tiers, stats, recentAttempts } =
    await getCourseMasteryMapData(slug);

  return (
    <div className="space-y-8 pb-12">
      <div className="space-y-1">
        <h1 className="text-2xl font-bold tracking-tight">Mastery Map</h1>
        <p className="text-sm text-muted-foreground">
          {course.title} • {stats.masteredCount}/{stats.totalQuizzes}
        </p>
      </div>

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
                  const displayCount = Math.min(
                    quiz.questionCount,
                    quiz.questionCounts.total
                  );

                  return (
                    <Card
                      key={quiz.id}
                      className={cn(
                        "py-0 gap-0 overflow-hidden",
                        quiz.hardPassed && "border-emerald-500/50",
                        !quiz.unlocked && "opacity-75 bg-muted/20"
                      )}
                    >
                      <CardHeader className="py-4 border-b space-y-1.5">
                        <div className="flex items-start justify-between gap-2">
                          <div className="space-y-1">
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
                            <CardTitle className="text-base">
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
                          ) : null}
                        </div>

                        {quiz.prerequisites.length > 0 && !quiz.unlocked && (
                          <p className="flex items-center gap-1.5 text-xs text-muted-foreground pt-0.5">
                            <GitBranch className="size-3 shrink-0" />
                            {quiz.prerequisites
                              .filter((p) => !p.passed)
                              .map((p) => p.title)
                              .join(", ")}
                          </p>
                        )}
                      </CardHeader>

                      <CardContent className="p-4 flex items-center justify-between gap-3">
                        <div className="text-xs text-muted-foreground space-x-2">
                          <span>
                            {quiz.unlocked
                              ? `Pass: ${quiz.requiredCorrect}/${displayCount}`
                              : "Locked"}
                          </span>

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

      <RecentAttemptsCard slug={slug} recentAttempts={recentAttempts} />
    </div>
  );
}
