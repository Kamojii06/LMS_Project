"use client";

import { StudentQuizSummary } from "@/app/data/quiz/get-student-quiz-data";
import { Badge } from "@/components/ui/badge";
import { Button, buttonVariants } from "@/components/ui/button";
import { Card, CardContent } from "@/components/ui/card";
import {
  Collapsible,
  CollapsibleContent,
  CollapsibleTrigger,
} from "@/components/ui/collapsible";
import { cn } from "@/lib/utils";
import { CheckCircle2, ChevronDown, History, Lock, Play } from "lucide-react";
import Link from "next/link";

interface LessonQuizzesSectionProps {
  courseSlug: string;
  quizzes: StudentQuizSummary[];
  isDemo?: boolean;
}

export function LessonQuizzesSection({
  courseSlug,
  quizzes,
  isDemo = false,
}: LessonQuizzesSectionProps) {
  if (quizzes.length === 0) {
    return null;
  }

  return (
    <section className="mt-6 space-y-3 border-t pt-5">
      <h2 className="text-lg font-semibold tracking-tight">Quizzes</h2>

      <div className="space-y-2.5">
        {quizzes.map((quiz) => {
          const isReady = quiz.unlocked && quiz.questionCounts.total > 0;
          const displayCount = Math.min(
            quiz.questionCount,
            quiz.questionCounts.total
          );

          return (
            <Card
              key={quiz.id}
              className={cn(
                "py-0",
                !quiz.unlocked && "opacity-75 bg-muted/20"
              )}
            >
              <Collapsible>
                <CardContent className="p-3.5 space-y-3">
                  <div className="flex flex-wrap items-center justify-between gap-3">
                    <div className="space-y-0.5">
                      <div className="flex flex-wrap items-center gap-2">
                        <span className="font-medium text-sm">
                          {quiz.title}
                        </span>

                        {quiz.hardPassed ? (
                          <Badge
                            variant="outline"
                            className="border-emerald-500/40 bg-emerald-500/10 text-emerald-700 dark:text-emerald-400"
                          >
                            <CheckCircle2 className="size-3 mr-1" />
                            Completed
                          </Badge>
                        ) : !quiz.unlocked ? (
                          <Badge variant="secondary">
                            <Lock className="size-3 mr-1" />
                            Locked
                          </Badge>
                        ) : null}
                      </div>

                      <p className="text-xs text-muted-foreground">
                        {!quiz.unlocked
                          ? quiz.missingPrerequisites
                              .map((p) => p.title)
                              .join(", ")
                          : quiz.questionCounts.total === 0
                          ? "Empty"
                          : `Pass: ${quiz.requiredCorrect}/${displayCount}`}
                      </p>
                    </div>

                    <div className="flex items-center gap-2 shrink-0">
                      {quiz.attempts.length > 0 && (
                        <CollapsibleTrigger
                          render={
                            <Button variant="ghost" size="sm" type="button" />
                          }
                        >
                          <History className="size-3.5 mr-1" />
                          History ({quiz.attempts.length})
                          <ChevronDown className="size-3.5 ml-1" />
                        </CollapsibleTrigger>
                      )}

                      {isDemo ? (
                        <Button size="sm" variant="secondary" disabled>
                          <Lock className="size-3.5 mr-1" />
                          View-only
                        </Button>
                      ) : isReady ? (
                        <Link
                          href={`/dashboard/${courseSlug}/quiz/${quiz.id}`}
                          className={buttonVariants({
                            size: "sm",
                            variant: quiz.hardPassed ? "outline" : "default",
                          })}
                        >
                          <Play className="size-3.5 mr-1.5" />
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
                    </div>
                  </div>

                  {quiz.attempts.length > 0 && (
                    <CollapsibleContent className="border-t pt-2.5">
                      <div className="space-y-1.5">
                        {quiz.attempts.map((att) => (
                          <div
                            key={att.id}
                            className="flex items-center justify-between gap-3 rounded-md bg-muted/40 px-3 py-1.5 text-xs"
                          >
                            <div className="flex items-center gap-2.5">
                              <span className="font-semibold">
                                {att.correctCount}/{att.totalQuestions}
                              </span>
                              <span
                                className={cn(
                                  att.passed
                                    ? "text-emerald-600 dark:text-emerald-400 font-medium"
                                    : "text-rose-600 dark:text-rose-400 font-medium"
                                )}
                              >
                                {att.passed ? "Passed" : "Failed"}
                              </span>
                              <span className="text-muted-foreground">
                                {new Date(att.createdAt).toLocaleDateString(
                                  "en-US",
                                  {
                                    month: "short",
                                    day: "numeric",
                                    hour: "2-digit",
                                    minute: "2-digit",
                                  }
                                )}
                              </span>
                            </div>

                            <Link
                              href={`/dashboard/${courseSlug}/attempts/${att.id}`}
                              className={buttonVariants({
                                variant: "outline",
                                size: "xs",
                              })}
                            >
                              Review
                            </Link>
                          </div>
                        ))}
                      </div>
                    </CollapsibleContent>
                  )}
                </CardContent>
              </Collapsible>
            </Card>
          );
        })}
      </div>
    </section>
  );
}
