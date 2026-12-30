import { getQuizAttemptReviewData } from "@/app/data/quiz/get-student-quiz-data";
import { ExplanationText, PromptText } from "@/components/quiz/PromptText";
import { QuestionImageView } from "@/components/quiz/QuestionImageView";
import { QuizAudioPlayer } from "@/components/quiz/QuizAudioPlayer";
import { Badge } from "@/components/ui/badge";
import { buttonVariants } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import {
  evaluateClozeAnswers,
  formatStarOrderSentence,
  formatStarOrderSequence,
  parseClozePrompt,
  QUIZ_OPTION_KEYS,
  QuizDifficultyLevel,
} from "@/lib/adaptive-quiz";
import { cn } from "@/lib/utils";
import {
  ArrowLeft,
  CheckCircle2,
  Lightbulb,
  Play,
  XCircle,
} from "lucide-react";
import Link from "next/link";

type Params = Promise<{
  slug: string;
  attemptId: string;
}>;

const difficultyStyles: Record<QuizDifficultyLevel, string> = {
  Easy: "border-emerald-500/40 bg-emerald-500/10 text-emerald-700 dark:text-emerald-400",
  Medium:
    "border-amber-500/40 bg-amber-500/10 text-amber-700 dark:text-amber-400",
  Hard: "border-rose-500/40 bg-rose-500/10 text-rose-700 dark:text-rose-400",
};

export default async function QuizAttemptReviewPage({
  params,
}: {
  params: Params;
}) {
  const { slug, attemptId } = await params;
  const { attempt } = await getQuizAttemptReviewData(slug, attemptId);

  const backHref = attempt.fallbackLessonId
    ? `/dashboard/${slug}/${attempt.fallbackLessonId}`
    : `/dashboard/${slug}/mastery`;

  return (
    <div className="max-w-2xl mx-auto space-y-6 pb-12">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex items-center gap-2.5 min-w-0">
          <Link
            href={backHref}
            className={buttonVariants({ variant: "outline", size: "icon-sm" })}
            aria-label="Back"
          >
            <ArrowLeft className="size-4" />
          </Link>
          <div className="min-w-0">
            <h1 className="font-semibold text-lg truncate">
              {attempt.quizTitle}
            </h1>
            <p className="text-xs text-muted-foreground truncate">
              {new Date(attempt.createdAt).toLocaleDateString("en-US", {
                month: "short",
                day: "numeric",
                hour: "2-digit",
                minute: "2-digit",
              })}
            </p>
          </div>
        </div>

        <Link
          href={`/dashboard/${slug}/quiz/${attempt.quizId}`}
          className={buttonVariants({ size: "sm" })}
        >
          <Play className="size-3.5 mr-1.5" />
          Retry
        </Link>
      </div>

      <Card className="py-0 gap-0 overflow-hidden">
        <CardHeader className="py-5 border-b flex flex-row items-center justify-between gap-4">
          <div className="space-y-0.5">
            <CardTitle className="text-2xl font-bold">
              {attempt.correctCount} / {attempt.totalQuestions}
            </CardTitle>
            {attempt.failedCritical && (
              <p className="text-xs font-medium text-rose-600 dark:text-rose-400">
                Failed — Critical question incorrect
              </p>
            )}
          </div>

          {attempt.passed ? (
            <Badge
              variant="outline"
              className="border-emerald-500/40 bg-emerald-500/10 text-emerald-700 dark:text-emerald-400"
            >
              <CheckCircle2 className="size-3.5 mr-1" />
              Passed
            </Badge>
          ) : (
            <Badge variant="destructive">
              {attempt.failedCritical ? "Failed (Critical)" : "Failed"}
            </Badge>
          )}
        </CardHeader>

        <CardContent className="p-5 space-y-3">
          {attempt.answers.length === 0 ? (
            <p className="text-sm text-muted-foreground text-center py-4">
              No question history for this attempt.
            </p>
          ) : (
            attempt.answers.map((item, idx) => {
              const isMcq = item.questionType === "MULTIPLE_CHOICE";
              const isStarOrder = item.questionType === "STAR_ORDER";
              const isClozeDrag = item.questionType === "CLOZE_DRAG";
              const starUserSentence =
                isStarOrder && item.textAnswer
                  ? formatStarOrderSentence(item.textAnswer, item.options)
                  : "";
              const starCorrectSentence = isStarOrder
                ? formatStarOrderSentence(item.correctAnswer, item.options)
                : "";
              const clozeEval = isClozeDrag
                ? evaluateClozeAnswers(item.textAnswer ?? "", item.correctAnswer)
                : null;
              const clozeBlanks = isClozeDrag
                ? parseClozePrompt(item.questionText).blanks
                : [];

              return (
                <div
                  key={`${item.questionId}-${idx}`}
                  className={cn(
                    "rounded-lg border p-4 space-y-2.5 text-sm",
                    item.isCorrect
                      ? "border-emerald-500/30 bg-emerald-500/5"
                      : "border-rose-500/30 bg-rose-500/5"
                  )}
                >
                  <div className="flex items-center justify-between gap-2">
                    <div className="flex items-center gap-2">
                      <span className="text-xs font-medium text-muted-foreground">
                        #{idx + 1}
                      </span>
                      {item.difficulty && (
                        <Badge
                          variant="outline"
                          className={cn(
                            "text-[10px] py-0",
                            difficultyStyles[item.difficulty]
                          )}
                        >
                          {item.difficulty}
                        </Badge>
                      )}
                      {item.isCritical && (
                        <Badge
                          variant="destructive"
                          className="text-[10px] py-0"
                        >
                          Critical
                        </Badge>
                      )}
                    </div>
                    {item.isCorrect ? (
                      <CheckCircle2 className="size-4 text-emerald-600 dark:text-emerald-400" />
                    ) : (
                      <XCircle className="size-4 text-rose-600 dark:text-rose-400" />
                    )}
                  </div>

                  <div className="font-medium leading-snug">
                    <PromptText
                      text={item.questionText}
                      enableUnderline={
                        item.questionType === "HANDWRITING" ||
                        item.questionType === "TEXT_INPUT"
                      }
                    />
                  </div>
                  {item.audio && (
                    <QuizAudioPlayer audio={item.audio} allowTranscript compact />
                  )}
                  {item.image && <QuestionImageView image={item.image} />}

                  {isMcq ? (
                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                      {QUIZ_OPTION_KEYS.map((optKey) => {
                        const isSelected = item.selectedOption === optKey;
                        const isCorrectOpt = item.correctAnswer === optKey;

                        return (
                          <div
                            key={optKey}
                            className={cn(
                              "flex items-start gap-2 rounded-md border px-3 py-1.5 text-xs",
                              isCorrectOpt
                                ? "border-emerald-500/60 bg-emerald-500/10 font-medium text-emerald-900 dark:text-emerald-200"
                                : isSelected && !isCorrectOpt
                                ? "border-rose-500/60 bg-rose-500/10 font-medium text-rose-900 dark:text-rose-200"
                                : "bg-background/70 text-muted-foreground"
                            )}
                          >
                            <span className="font-semibold shrink-0">
                              {optKey}.
                            </span>
                            <span className="flex-1">
                              {item.options[optKey]}
                            </span>
                          </div>
                        );
                      })}
                    </div>
                  ) : isStarOrder ? (
                    <div className="space-y-2 text-xs">
                      <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                        {QUIZ_OPTION_KEYS.map((optKey) => (
                          <div
                            key={optKey}
                            className="flex items-start gap-2 rounded-md border bg-background/70 px-3 py-1.5 text-muted-foreground"
                          >
                            <span className="font-semibold shrink-0 text-foreground">
                              {optKey}.
                            </span>
                            <span className="flex-1">
                              {item.options[optKey]}
                            </span>
                          </div>
                        ))}
                      </div>
                      <p className="text-muted-foreground">
                        Your answer:{" "}
                        <span className="font-medium text-foreground">
                          {item.textAnswer
                            ? `${formatStarOrderSequence(item.textAnswer)}${
                                starUserSentence ? ` (${starUserSentence})` : ""
                              }`
                            : "None"}
                        </span>
                      </p>
                      {!item.isCorrect && (
                        <p className="text-emerald-700 dark:text-emerald-400 font-medium">
                          Correct: {formatStarOrderSequence(item.correctAnswer)}
                          {starCorrectSentence ? ` (${starCorrectSentence})` : ""}
                        </p>
                      )}
                    </div>
                  ) : isClozeDrag && clozeEval ? (
                    <div className="space-y-2 text-xs">
                      <p className="text-muted-foreground">
                        {clozeEval.correctCount} / {clozeEval.totalBlanks}{" "}
                        blanks correct
                      </p>
                      <div className="flex flex-wrap gap-1.5">
                        {clozeEval.expected.map((exp, bIdx) => {
                          const matched = clozeEval.slotResults[bIdx];
                          const lbl = clozeBlanks[bIdx]?.label ?? bIdx + 1;
                          const sub = clozeEval.submitted[bIdx] || "—";
                          return (
                            <span
                              key={`${bIdx}-${exp}`}
                              className={cn(
                                "inline-flex items-center gap-1 rounded-md border px-2 py-1 text-xs",
                                matched
                                  ? "border-emerald-500/45 bg-emerald-500/10 text-emerald-800 dark:text-emerald-300"
                                  : "border-rose-500/45 bg-rose-500/10 text-rose-800 dark:text-rose-300"
                              )}
                            >
                              <span className="font-bold">{lbl}</span>
                              <span>
                                {matched ? (
                                  exp
                                ) : (
                                  <>
                                    <span className="line-through opacity-75">
                                      {sub}
                                    </span>{" "}
                                    →{" "}
                                    <strong className="text-emerald-700 dark:text-emerald-300">
                                      {exp}
                                    </strong>
                                  </>
                                )}
                              </span>
                            </span>
                          );
                        })}
                      </div>
                    </div>
                  ) : (
                    <div className="text-xs space-y-1">
                      <p className="text-muted-foreground">
                        Your answer:{" "}
                        <span className="font-medium text-foreground">
                          {item.textAnswer || "None"}
                        </span>
                      </p>
                      {!item.isCorrect && (
                        <p className="text-emerald-700 dark:text-emerald-400 font-medium">
                          Correct: {item.correctAnswer}
                        </p>
                      )}
                    </div>
                  )}

                  {item.explanation && (
                    <div className="flex items-start gap-2 rounded-md bg-background/85 border px-3 py-2.5 text-xs text-muted-foreground">
                      <Lightbulb className="size-3.5 text-amber-500 shrink-0 mt-0.5" />
                      <div className="flex-1 min-w-0">
                        <ExplanationText text={item.explanation} />
                      </div>
                    </div>
                  )}
                </div>
              );
            })
          )}
        </CardContent>
      </Card>
    </div>
  );
}