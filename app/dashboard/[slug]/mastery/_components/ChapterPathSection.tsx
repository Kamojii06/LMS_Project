"use client";

import { CourseMasteryMapData } from "@/app/data/quiz/get-student-quiz-data";
import { buttonVariants } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import {
  Collapsible,
  CollapsibleContent,
  CollapsibleTrigger,
} from "@/components/ui/collapsible";
import { Progress } from "@/components/ui/progress";
import { cn } from "@/lib/utils";
import {
  Award,
  CheckCircle2,
  ChevronDown,
  Circle,
  CircleDot,
  Lock,
} from "lucide-react";
import Link from "next/link";
import { useState } from "react";

// 2026-12-10: One collapsible block per chapter for the refined Mastery page.
// Each quiz is a compact row (status • title • best score • one action),
// replacing the tiered card grid with prerequisite chips.

type MasteryQuiz = CourseMasteryMapData["quizzes"][number];

interface ChapterPathSectionProps {
  slug: string;
  chapterNumber: number;
  chapterTitle: string;
  quizzes: MasteryQuiz[];
  recommendedQuizId: string | null;
  defaultOpen: boolean;
}

export function ChapterPathSection({
  slug,
  chapterNumber,
  chapterTitle,
  quizzes,
  recommendedQuizId,
  defaultOpen,
}: ChapterPathSectionProps) {
  const [open, setOpen] = useState(defaultOpen);

  const doneCount = quizzes.filter((q) => q.hardPassed).length;
  const isComplete = doneCount === quizzes.length;
  const isLocked = quizzes.every((q) => !q.unlocked);
  const percent = Math.round((doneCount / Math.max(1, quizzes.length)) * 100);

  return (
    <Collapsible open={open} onOpenChange={setOpen}>
      <Card
        className={cn(
          "py-0 gap-0 overflow-hidden",
          isLocked && "bg-muted/20"
        )}
      >
        <CollapsibleTrigger
          className="flex w-full items-center gap-3 px-4 py-3.5 text-left cursor-pointer hover:bg-muted/30"
        >
          <div
            className={cn(
              "flex size-8 shrink-0 items-center justify-center rounded-full text-xs font-semibold",
              isComplete
                ? "bg-emerald-500/15 text-emerald-600 dark:text-emerald-400"
                : isLocked
                ? "bg-muted text-muted-foreground"
                : "bg-primary/15 text-primary"
            )}
          >
            {isComplete ? (
              <CheckCircle2 className="size-4" />
            ) : isLocked ? (
              <Lock className="size-3.5" />
            ) : (
              chapterNumber
            )}
          </div>

          <div className="min-w-0 flex-1 space-y-1.5">
            <div className="flex items-center justify-between gap-2">
              <p
                className={cn(
                  "font-semibold text-sm truncate",
                  isLocked && "text-muted-foreground"
                )}
              >
                {chapterTitle}
              </p>
              <span className="text-xs text-muted-foreground tabular-nums shrink-0">
                {doneCount}/{quizzes.length}
              </span>
            </div>
            <Progress
              value={percent}
              aria-label={`${chapterTitle} progress`}
              className="[&_[data-slot=progress-indicator]]:bg-emerald-500"
            />
          </div>

          <ChevronDown
            className={cn(
              "size-4 shrink-0 text-muted-foreground transition-transform",
              !open && "-rotate-90"
            )}
          />
        </CollapsibleTrigger>

        <CollapsibleContent>
          <ul className="divide-y border-t">
            {quizzes.map((quiz) => (
              <QuizRow
                key={quiz.id}
                slug={slug}
                quiz={quiz}
                isRecommended={quiz.id === recommendedQuizId}
              />
            ))}
          </ul>
        </CollapsibleContent>
      </Card>
    </Collapsible>
  );
}

function QuizRow({
  slug,
  quiz,
  isRecommended,
}: {
  slug: string;
  quiz: MasteryQuiz;
  isRecommended: boolean;
}) {
  const hasQuestions = quiz.questionCounts.total > 0;
  const lastAttempt = quiz.attempts[0];
  const bestAttempt = quiz.attempts.reduce<MasteryQuiz["attempts"][number] | null>(
    (best, curr) => (!best || curr.correctCount > best.correctCount ? curr : best),
    null
  );

  const StatusIcon = quiz.hardPassed
    ? CheckCircle2
    : !quiz.unlocked
    ? Lock
    : isRecommended
    ? CircleDot
    : Circle;

  // Short hint for locked quizzes: name only the first missing prerequisite.
  const missing = quiz.missingPrerequisites;
  const lockedHint =
    missing.length > 0
      ? `Complete "${missing[0].title}"${
          missing.length > 1 ? ` +${missing.length - 1} more` : ""
        } first`
      : null;

  const title = (
    <span className="inline-flex items-center gap-1.5 min-w-0">
      {quiz.isChapterQuiz && (
        <Award className="size-3.5 shrink-0 text-primary" />
      )}
      <span className="truncate">{quiz.title}</span>
    </span>
  );

  return (
    <li
      className={cn(
        "flex items-center gap-3 px-4 py-3",
        isRecommended && !quiz.hardPassed && "bg-primary/5"
      )}
    >
      <StatusIcon
        className={cn(
          "size-4 shrink-0",
          quiz.hardPassed
            ? "text-emerald-600 dark:text-emerald-400"
            : !quiz.unlocked
            ? "text-muted-foreground/60"
            : isRecommended
            ? "text-primary"
            : "text-muted-foreground"
        )}
      />

      <div className="min-w-0 flex-1">
        {/* Clicking the title of an attempted quiz opens its latest review. */}
        {lastAttempt ? (
          <Link
            href={`/dashboard/${slug}/attempts/${lastAttempt.id}`}
            className="block text-sm font-medium hover:text-primary hover:underline"
            title="Review your latest attempt"
          >
            {title}
          </Link>
        ) : (
          <p
            className={cn(
              "text-sm font-medium",
              !quiz.unlocked && "text-muted-foreground"
            )}
          >
            {title}
          </p>
        )}
        {!quiz.unlocked && lockedHint && (
          <p className="text-xs text-muted-foreground truncate">{lockedHint}</p>
        )}
        {quiz.unlocked && !hasQuestions && (
          <p className="text-xs text-muted-foreground">No questions yet</p>
        )}
      </div>

      {bestAttempt && (
        <span
          className={cn(
            "text-xs tabular-nums shrink-0",
            quiz.hardPassed
              ? "text-emerald-600 dark:text-emerald-400 font-medium"
              : "text-muted-foreground"
          )}
          title="Best score"
        >
          {bestAttempt.correctCount}/{bestAttempt.totalQuestions}
        </span>
      )}

      {quiz.unlocked && hasQuestions && (
        <Link
          href={`/dashboard/${slug}/quiz/${quiz.id}`}
          className={buttonVariants({
            size: "xs",
            variant: isRecommended && !quiz.hardPassed ? "default" : "outline",
            className: "shrink-0",
          })}
        >
          {quiz.hardPassed
            ? "Practice"
            : quiz.attempts.length > 0
            ? "Retry"
            : "Start"}
        </Link>
      )}
    </li>
  );
}
