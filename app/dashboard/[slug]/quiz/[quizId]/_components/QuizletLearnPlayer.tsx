"use client";

import { QuizPlaySessionData } from "@/app/data/quiz/get-student-quiz-data";
import { ExplanationText, PromptText } from "@/components/quiz/PromptText";
import { QuestionImageView } from "@/components/quiz/QuestionImageView";
import { QuizAudioPlayer } from "@/components/quiz/QuizAudioPlayer";
import { ReadingPassagePane } from "@/components/quiz/ReadingPassagePane";
import { Badge } from "@/components/ui/badge";
import { Button, buttonVariants } from "@/components/ui/button";
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Progress } from "@/components/ui/progress";
import { tryCatch } from "@/hooks/try-catch";
import { useConfetti } from "@/hooks/use-confetti";
import {
  evaluateClozeAnswers,
  formatStarOrderSentence,
  formatStarOrderSequence,
  isTextAnswerCorrect,
  parseClozePrompt,
  QUIZ_OPTION_KEYS,
  QuizDifficultyLevel,
  QuizOptionKey,
  splitPromptContext,
} from "@/lib/adaptive-quiz";
import { cn } from "@/lib/utils";
import {
  ArrowLeft,
  ArrowRight,
  Check,
  CheckCircle2,
  Lightbulb,
  Loader2,
  RotateCcw,
  XCircle,
} from "lucide-react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useCallback, useEffect, useState, useTransition } from "react";
import { toast } from "sonner";
import {
  submitQuizAttemptAction,
  SubmitQuizAttemptResponse,
} from "../actions";
import { ClozeDragPad } from "./ClozeDragPad";
import { HandwritingPad } from "./HandwritingPad";
import { StarOrderPad } from "./StarOrderPad";

type ReadyQuizSession = Extract<QuizPlaySessionData, { status: "ready" }>;

interface QuizletLearnPlayerProps {
  courseSlug: string;
  quiz: ReadyQuizSession["quiz"];
  questions: ReadyQuizSession["questions"];
}

interface RecordedAnswerState {
  questionId: string;
  selectedOption?: QuizOptionKey;
  textAnswer?: string;
  isCorrect: boolean;
}

const difficultyStyles: Record<QuizDifficultyLevel, string> = {
  Easy: "border-emerald-500/40 bg-emerald-500/10 text-emerald-700 dark:text-emerald-400",
  Medium:
    "border-amber-500/40 bg-amber-500/10 text-amber-700 dark:text-amber-400",
  Hard: "border-rose-500/40 bg-rose-500/10 text-rose-700 dark:text-rose-400",
};

export function QuizletLearnPlayer({
  courseSlug,
  quiz,
  questions,
}: QuizletLearnPlayerProps) {
  const router = useRouter();
  const { triggerConfetti } = useConfetti();
  const [submitting, startSubmitTransition] = useTransition();

  const [currentIndex, setCurrentIndex] = useState(0);
  const [selectedOption, setSelectedOption] = useState<QuizOptionKey | null>(
    null
  );
  const [typedInput, setTypedInput] = useState("");
  const [checkedNonMcq, setCheckedNonMcq] = useState<{
    isCorrect: boolean;
    textAnswer: string;
    clozeSummary?: { correctBlanks: number; totalBlanks: number };
  } | null>(null);

  const [recordedAnswers, setRecordedAnswers] = useState<RecordedAnswerState[]>(
    []
  );
  const [audioPlaysByKey, setAudioPlaysByKey] = useState<Record<string, number>>(
    {}
  );
  const [highlightsByPassage, setHighlightsByPassage] = useState<
    Record<string, number[]>
  >({});
  const [submissionResult, setSubmissionResult] = useState<Extract<
    SubmitQuizAttemptResponse,
    { status: "success" }
  > | null>(null);

  const currentQuestion = questions[currentIndex];
  const isMcq = currentQuestion?.questionType === "MULTIPLE_CHOICE";
  const isAnswered = isMcq ? selectedOption !== null : checkedNonMcq !== null;
  const isLastQuestion = currentIndex === questions.length - 1;

  const correctSoFar = recordedAnswers.filter((a) => a.isCorrect).length;
  const wrongSoFar = recordedAnswers.length - correctSoFar;
  const progressPercent = Math.round(
    (recordedAnswers.length / Math.max(questions.length, 1)) * 100
  );

  const backHref = quiz.fallbackLessonId
    ? `/dashboard/${courseSlug}/${quiz.fallbackLessonId}`
    : `/dashboard/${courseSlug}/mastery`;

  const handleSelectOption = useCallback(
    (option: QuizOptionKey) => {
      if (
        selectedOption !== null ||
        !currentQuestion ||
        currentQuestion.questionType !== "MULTIPLE_CHOICE" ||
        submitting
      ) {
        return;
      }

      const isCorrect =
        option.toUpperCase() === currentQuestion.correctAnswer.toUpperCase();
      setSelectedOption(option);
      setRecordedAnswers((prev) => [
        ...prev,
        {
          questionId: currentQuestion.id,
          selectedOption: option,
          isCorrect,
        },
      ]);
    },
    [selectedOption, currentQuestion, submitting]
  );

  const handleCheckTextInput = useCallback(() => {
    if (
      checkedNonMcq !== null ||
      !currentQuestion ||
      currentQuestion.questionType !== "TEXT_INPUT" ||
      submitting
    ) {
      return;
    }

    const trimmed = typedInput.trim();
    if (!trimmed) return;

    const isCorrect = isTextAnswerCorrect(
      trimmed,
      currentQuestion.correctAnswer
    );
    setCheckedNonMcq({ isCorrect, textAnswer: trimmed });
    setRecordedAnswers((prev) => [
      ...prev,
      {
        questionId: currentQuestion.id,
        textAnswer: trimmed,
        isCorrect,
      },
    ]);
  }, [checkedNonMcq, currentQuestion, submitting, typedInput]);

  const handleHandwritingResult = useCallback(
    (res: { isCorrect: boolean; recognizedText: string }) => {
      if (checkedNonMcq !== null || !currentQuestion || submitting) return;
      setCheckedNonMcq({
        isCorrect: res.isCorrect,
        textAnswer: res.recognizedText,
      });
      setRecordedAnswers((prev) => [
        ...prev,
        {
          questionId: currentQuestion.id,
          textAnswer: res.recognizedText,
          isCorrect: res.isCorrect,
        },
      ]);
    },
    [checkedNonMcq, currentQuestion, submitting]
  );

  const handleStarOrderResult = useCallback(
    (res: { isCorrect: boolean; orderAnswer: string }) => {
      if (checkedNonMcq !== null || !currentQuestion || submitting) return;
      setCheckedNonMcq({
        isCorrect: res.isCorrect,
        textAnswer: res.orderAnswer,
      });
      setRecordedAnswers((prev) => [
        ...prev,
        {
          questionId: currentQuestion.id,
          textAnswer: res.orderAnswer,
          isCorrect: res.isCorrect,
        },
      ]);
    },
    [checkedNonMcq, currentQuestion, submitting]
  );

  const handleClozeDragResult = useCallback(
    (res: {
      isCorrect: boolean;
      answersJson: string;
      correctBlanks: number;
      totalBlanks: number;
    }) => {
      if (checkedNonMcq !== null || !currentQuestion || submitting) return;
      setCheckedNonMcq({
        isCorrect: res.isCorrect,
        textAnswer: res.answersJson,
        clozeSummary: {
          correctBlanks: res.correctBlanks,
          totalBlanks: res.totalBlanks,
        },
      });
      setRecordedAnswers((prev) => [
        ...prev,
        {
          questionId: currentQuestion.id,
          textAnswer: res.answersJson,
          isCorrect: res.isCorrect,
        },
      ]);
    },
    [checkedNonMcq, currentQuestion, submitting]
  );

  const handleNextOrFinish = useCallback(() => {
    if (!isAnswered || submitting) return;

    if (!isLastQuestion) {
      setCurrentIndex((prev) => prev + 1);
      setSelectedOption(null);
      setTypedInput("");
      setCheckedNonMcq(null);
      return;
    }

    startSubmitTransition(async () => {
      const { data: res, error } = await tryCatch(
        submitQuizAttemptAction({
          quizId: quiz.id,
          courseSlug,
          answers: recordedAnswers.map((a) => ({
            questionId: a.questionId,
            selectedOption: a.selectedOption,
            textAnswer: a.textAnswer,
          })),
        })
      );

      if (error || !res) {
        toast.error("Failed to save attempt");
        return;
      }

      if (res.status === "error") {
        toast.error(res.message);
        return;
      }

      setSubmissionResult(res);
      if (res.transition.passedLevel) {
        triggerConfetti();
      }
    });
  }, [
    isAnswered,
    submitting,
    isLastQuestion,
    quiz.id,
    courseSlug,
    recordedAnswers,
    triggerConfetti,
  ]);

  useEffect(() => {
    if (submissionResult) return;

    function onKeyDown(e: KeyboardEvent) {
      const target = e.target as HTMLElement | null;
      if (
        target &&
        (target.tagName === "INPUT" ||
          target.tagName === "TEXTAREA" ||
          target.isContentEditable)
      ) {
        return;
      }

      if (!isAnswered && isMcq) {
        const keyUpper = e.key.toUpperCase();
        if (keyUpper === "1" || keyUpper === "A") {
          e.preventDefault();
          handleSelectOption("A");
        } else if (keyUpper === "2" || keyUpper === "B") {
          e.preventDefault();
          handleSelectOption("B");
        } else if (keyUpper === "3" || keyUpper === "C") {
          e.preventDefault();
          handleSelectOption("C");
        } else if (keyUpper === "4" || keyUpper === "D") {
          e.preventDefault();
          handleSelectOption("D");
        }
      } else if (isAnswered && (e.key === "Enter" || e.key === " ")) {
        e.preventDefault();
        handleNextOrFinish();
      }
    }

    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [
    isAnswered,
    isMcq,
    submissionResult,
    handleSelectOption,
    handleNextOrFinish,
  ]);

  if (submissionResult) {
    const {
      correctCount,
      totalQuestions,
      requiredCorrect,
      failedCritical,
      transition,
      recommendation,
      newlyUnlockedQuizzes,
      unlockedNextChapter,
    } = submissionResult;
    const passed = transition.passedLevel;

    return (
      <div className="max-w-2xl mx-auto space-y-6 pb-12">
        <Card className="overflow-hidden py-0 gap-0">
          <CardHeader className="py-7 border-b text-center space-y-2">
            <div
              className={cn(
                "mx-auto flex size-13 items-center justify-center rounded-full",
                passed
                  ? "bg-emerald-500/15 text-emerald-600 dark:text-emerald-400"
                  : failedCritical
                  ? "bg-rose-500/15 text-rose-600 dark:text-rose-400"
                  : "bg-muted text-muted-foreground"
              )}
            >
              {passed ? (
                <CheckCircle2 className="size-7" />
              ) : (
                <RotateCcw className="size-6" />
              )}
            </div>

            <CardTitle className="text-3xl font-bold">
              {correctCount} / {totalQuestions}
            </CardTitle>

            <CardDescription
              className={cn(
                "text-sm",
                failedCritical && "text-rose-600 dark:text-rose-400 font-medium"
              )}
            >
              {passed
                ? "Passed"
                : failedCritical
                ? "Failed — Critical question incorrect"
                : `Need ${requiredCorrect}/${totalQuestions}`}
            </CardDescription>
          </CardHeader>

          <CardContent className="p-5 space-y-4">
            {unlockedNextChapter && (
              <div className="rounded-lg border border-emerald-500/40 bg-emerald-500/10 p-3 flex items-center justify-between gap-3">
                <p className="text-sm font-medium">
                  Unlocked: {unlockedNextChapter.title}
                </p>
                <Link
                  href={
                    unlockedNextChapter.firstLessonId
                      ? `/dashboard/${courseSlug}/${unlockedNextChapter.firstLessonId}`
                      : `/dashboard/${courseSlug}/mastery`
                  }
                  className={buttonVariants({ size: "sm" })}
                >
                  Continue
                  <ArrowRight className="size-4 ml-1" />
                </Link>
              </div>
            )}

            {newlyUnlockedQuizzes.length > 0 && (
              <div className="rounded-lg border border-emerald-500/40 bg-emerald-500/10 p-3 space-y-2">
                {newlyUnlockedQuizzes.map((uq) => (
                  <div
                    key={uq.id}
                    className="flex items-center justify-between gap-2 text-sm"
                  >
                    <span className="font-medium">Unlocked: {uq.title}</span>
                    <Link
                      href={`/dashboard/${courseSlug}/quiz/${uq.id}`}
                      className={buttonVariants({ size: "xs" })}
                    >
                      Start
                    </Link>
                  </div>
                ))}
              </div>
            )}

            {!passed && quiz.fallbackLessonId && (
              <div className="rounded-lg border border-amber-500/40 bg-amber-500/10 p-3 flex items-center justify-between gap-3">
                <p className="text-sm font-medium">
                  Adaptive Recommendation: Review lesson before retrying
                </p>
                <Link
                  href={`/dashboard/${courseSlug}/${quiz.fallbackLessonId}`}
                  className={buttonVariants({ size: "sm", variant: "outline" })}
                >
                  Review Lesson
                </Link>
              </div>
            )}

            {passed &&
              !unlockedNextChapter &&
              newlyUnlockedQuizzes.length === 0 &&
              recommendation.quizId &&
              recommendation.quizId !== quiz.id && (
                <div className="rounded-lg border border-primary/30 bg-primary/5 p-3 flex items-center justify-between gap-3">
                  <div className="min-w-0">
                    <p className="text-sm font-medium truncate">
                      Next: {recommendation.quizTitle}
                    </p>
                    <p className="text-xs text-muted-foreground truncate">
                      {recommendation.reason}
                    </p>
                  </div>
                  <Link
                    href={`/dashboard/${courseSlug}/quiz/${recommendation.quizId}`}
                    className={buttonVariants({ size: "sm" })}
                  >
                    Continue
                    <ArrowRight className="size-4 ml-1" />
                  </Link>
                </div>
              )}

            <div className="flex flex-wrap items-center justify-between gap-3">
              <Link
                href={backHref}
                className={buttonVariants({ variant: "outline" })}
              >
                <ArrowLeft className="size-4 mr-1.5" />
                Back
              </Link>

              <Button
                type="button"
                onClick={() =>
                  router.push(
                    `/dashboard/${courseSlug}/quiz/${quiz.id}?retry=${Date.now()}`
                  )
                }
              >
                <RotateCcw className="size-4 mr-1.5" />
                Retry
              </Button>
            </div>
          </CardContent>
        </Card>

        <Card>
          <CardHeader>
            <CardTitle className="text-base">Review Answers</CardTitle>
          </CardHeader>
          <CardContent className="space-y-3">
            {questions.map((q, idx) => {
              const userAns = recordedAnswers.find(
                (a) => a.questionId === q.id
              );
              const isCorrect = userAns?.isCorrect ?? false;
              const qIsMcq = q.questionType === "MULTIPLE_CHOICE";
              const qIsStarOrder = q.questionType === "STAR_ORDER";
              const qIsCloze = q.questionType === "CLOZE_DRAG";
              const correctOptKey = q.correctAnswer as QuizOptionKey;
              const starUserSentence =
                qIsStarOrder && userAns?.textAnswer
                  ? formatStarOrderSentence(userAns.textAnswer, q.options)
                  : "";
              const starCorrectSentence = qIsStarOrder
                ? formatStarOrderSentence(q.correctAnswer, q.options)
                : "";
              const clozeEval = qIsCloze
                ? evaluateClozeAnswers(userAns?.textAnswer ?? "", q.correctAnswer)
                : null;
              const clozeBlanks = qIsCloze
                ? parseClozePrompt(q.questionText).blanks
                : [];

              return (
                <div
                  key={q.id}
                  className={cn(
                    "rounded-lg border p-4 space-y-2 text-sm",
                    isCorrect
                      ? "border-emerald-500/30 bg-emerald-500/5"
                      : "border-rose-500/30 bg-rose-500/5"
                  )}
                >
                  <div className="flex items-center justify-between gap-2">
                    <div className="flex items-center gap-2">
                      <span className="text-xs font-medium text-muted-foreground">
                        #{idx + 1}
                      </span>
                      <Badge
                        variant="outline"
                        className={cn(
                          "text-[10px] py-0",
                          difficultyStyles[q.difficulty]
                        )}
                      >
                        {q.difficulty}
                      </Badge>
                      {q.isCritical && (
                        <Badge
                          variant="destructive"
                          className="text-[10px] py-0"
                        >
                          Critical
                        </Badge>
                      )}
                    </div>
                    {isCorrect ? (
                      <CheckCircle2 className="size-4 text-emerald-600 dark:text-emerald-400" />
                    ) : (
                      <XCircle className="size-4 text-rose-600 dark:text-rose-400" />
                    )}
                  </div>

                  <div className="font-medium">
                    <PromptText
                      text={q.questionText}
                      enableUnderline={
                        q.questionType === "HANDWRITING" ||
                        q.questionType === "TEXT_INPUT"
                      }
                    />
                  </div>
                  {q.audio && (
                    <QuizAudioPlayer audio={q.audio} allowTranscript compact />
                  )}
                  {q.image && <QuestionImageView image={q.image} />}

                  <div className="text-xs space-y-1.5 pt-1">
                    {qIsCloze && clozeEval ? (
                      <div className="space-y-1.5">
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
                                  "inline-flex items-center gap-1 rounded border px-2 py-0.5 text-[11px]",
                                  matched
                                    ? "border-emerald-500/45 bg-emerald-500/10 text-emerald-800 dark:text-emerald-300"
                                    : "border-rose-500/45 bg-rose-500/10 text-rose-800 dark:text-rose-300"
                                )}
                              >
                                <span className="font-bold">{lbl}</span>
                                <span>{matched ? exp : `${sub} → ${exp}`}</span>
                              </span>
                            );
                          })}
                        </div>
                      </div>
                    ) : (
                      <>
                        <p className="text-muted-foreground">
                          Your answer:{" "}
                          <span className="font-medium text-foreground">
                            {qIsMcq
                              ? userAns?.selectedOption
                                ? `${userAns.selectedOption}. ${
                                    q.options[userAns.selectedOption]
                                  }`
                                : "None"
                              : qIsStarOrder
                              ? userAns?.textAnswer
                                ? `${formatStarOrderSequence(
                                    userAns.textAnswer
                                  )}${
                                    starUserSentence
                                      ? ` (${starUserSentence})`
                                      : ""
                                  }`
                                : "None"
                              : userAns?.textAnswer || "None"}
                          </span>
                        </p>

                        {!isCorrect && (
                          <p className="text-emerald-700 dark:text-emerald-400 font-medium">
                            Correct:{" "}
                            {qIsMcq
                              ? `${correctOptKey}. ${q.options[correctOptKey]}`
                              : qIsStarOrder
                              ? `${formatStarOrderSequence(q.correctAnswer)}${
                                  starCorrectSentence
                                    ? ` (${starCorrectSentence})`
                                    : ""
                                }`
                              : q.correctAnswer}
                          </p>
                        )}
                      </>
                    )}

                    {q.explanation && (
                      <div className="flex items-start gap-2 rounded-md bg-background/80 border px-3 py-2.5 text-muted-foreground">
                        <Lightbulb className="size-3.5 text-amber-500 shrink-0 mt-0.5" />
                        <div className="flex-1 min-w-0">
                          <ExplanationText text={q.explanation} />
                        </div>
                      </div>
                    )}
                  </div>
                </div>
              );
            })}
          </CardContent>
        </Card>
      </div>
    );
  }

  const chosenIsCorrect = isMcq
    ? selectedOption !== null &&
      selectedOption.toUpperCase() ===
        currentQuestion.correctAnswer.toUpperCase()
    : Boolean(checkedNonMcq?.isCorrect);

  const splitPrompt = splitPromptContext(currentQuestion.questionText);
  const hasPassageOrAudio = Boolean(
    splitPrompt.contextText || currentQuestion.audio
  );
  const getPassageGroupKey = (q: (typeof questions)[number]): string | null => {
    const sp = splitPromptContext(q.questionText);
    if (sp.contextText) return `ctx:${sp.contextText}`;
    if (q.audio?.key) return `audio:${q.audio.key}`;
    return null;
  };
  const currentPassageKey = getPassageGroupKey(currentQuestion);
  let sectionInfo: { current: number; total: number } | null = null;
  if (currentPassageKey) {
    let start = currentIndex;
    while (
      start > 0 &&
      getPassageGroupKey(questions[start - 1]) === currentPassageKey
    ) {
      start--;
    }
    let end = currentIndex;
    while (
      end + 1 < questions.length &&
      getPassageGroupKey(questions[end + 1]) === currentPassageKey
    ) {
      end++;
    }
    if (end > start) {
      sectionInfo = {
        current: currentIndex - start + 1,
        total: end - start + 1,
      };
    }
  }
  const activePromptForCard = hasPassageOrAudio
    ? splitPrompt.mainText
    : currentQuestion.questionText;

  function handleToggleHighlight(paraIdx: number) {
    if (!currentPassageKey) return;
    setHighlightsByPassage((prev) => {
      const existing = prev[currentPassageKey] ?? [];
      const next = existing.includes(paraIdx)
        ? existing.filter((i) => i !== paraIdx)
        : [...existing, paraIdx];
      return { ...prev, [currentPassageKey]: next };
    });
  }

  function handleAudioPlayStarted() {
    const audioKey = currentQuestion.audio?.key;
    if (!audioKey) return;
    setAudioPlaysByKey((prev) => ({
      ...prev,
      [audioKey]: (prev[audioKey] ?? 0) + 1,
    }));
  }

  const questionCard = (
      <Card className="py-0 gap-0 overflow-hidden">
        <CardHeader className="py-5 px-6 border-b">
          <div className="flex items-center justify-between gap-2 mb-1">
            <span className="text-xs font-medium text-muted-foreground">
              Question {currentIndex + 1}
            </span>
            <Badge
              variant="outline"
              className={cn(
                "text-[11px]",
                difficultyStyles[currentQuestion.difficulty]
              )}
            >
              {currentQuestion.difficulty}
            </Badge>
          </div>
          <div className="text-lg font-semibold leading-relaxed text-foreground">
            {currentQuestion.questionType === "STAR_ORDER" ? (
              <span className="text-base font-medium text-muted-foreground">
                Arrange A, B, C, D into the blanks in the correct order
              </span>
            ) : currentQuestion.questionType === "CLOZE_DRAG" ? (
              <span className="text-base font-medium text-muted-foreground">
                Drag words from the word bank into the blanks in the passage
              </span>
            ) : (
              <PromptText
                text={activePromptForCard}
                enableUnderline={
                  currentQuestion.questionType === "HANDWRITING" ||
                  currentQuestion.questionType === "TEXT_INPUT"
                }
              />
            )}
          </div>
          {/* 2026-12-24: Optional question image, sized by the author. */}
          {currentQuestion.image && (
            <QuestionImageView
              key={currentQuestion.id}
              image={currentQuestion.image}
              className="mt-3"
            />
          )}
        </CardHeader>

        <CardContent className="p-6 space-y-5">
          {currentQuestion.questionType === "MULTIPLE_CHOICE" && (
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              {QUIZ_OPTION_KEYS.map((optKey) => {
                const isThisSelected = selectedOption === optKey;
                const isThisTrueAnswer =
                  currentQuestion.correctAnswer.toUpperCase() === optKey;

                let cardStyle =
                  "border-border bg-background hover:border-primary hover:bg-accent/40 cursor-pointer";

                if (isAnswered) {
                  if (isThisTrueAnswer) {
                    cardStyle =
                      "border-emerald-500 bg-emerald-500/10 text-emerald-900 dark:text-emerald-200";
                  } else if (isThisSelected && !isThisTrueAnswer) {
                    cardStyle =
                      "border-rose-500 bg-rose-500/10 text-rose-900 dark:text-rose-200";
                  } else {
                    cardStyle = "border-border bg-muted/20 opacity-55";
                  }
                }

                return (
                  <button
                    key={optKey}
                    type="button"
                    disabled={isAnswered || submitting}
                    onClick={() => handleSelectOption(optKey)}
                    className={cn(
                      "group flex items-start gap-3 rounded-lg border p-3.5 text-left transition-colors",
                      cardStyle
                    )}
                  >
                    <span
                      className={cn(
                        "flex size-6 shrink-0 items-center justify-center rounded-md border text-xs font-semibold",
                        isAnswered && isThisTrueAnswer
                          ? "border-emerald-600 bg-emerald-600 text-white"
                          : isAnswered && isThisSelected && !isThisTrueAnswer
                          ? "border-rose-600 bg-rose-600 text-white"
                          : "border-border bg-muted text-muted-foreground group-hover:border-primary group-hover:text-primary"
                      )}
                    >
                      {optKey}
                    </span>

                    <span className="flex-1 text-sm leading-snug pt-0.5">
                      {currentQuestion.options[optKey]}
                    </span>

                    {isAnswered && isThisTrueAnswer && (
                      <CheckCircle2 className="size-4 text-emerald-600 dark:text-emerald-400 shrink-0 mt-1" />
                    )}
                    {isAnswered && isThisSelected && !isThisTrueAnswer && (
                      <XCircle className="size-4 text-rose-600 dark:text-rose-400 shrink-0 mt-1" />
                    )}
                  </button>
                );
              })}
            </div>
          )}

          {currentQuestion.questionType === "HANDWRITING" && (
            <HandwritingPad
              key={currentQuestion.id}
              targetAnswer={currentQuestion.correctAnswer}
              disabled={isAnswered || submitting}
              onResult={handleHandwritingResult}
            />
          )}

          {currentQuestion.questionType === "STAR_ORDER" && (
            <StarOrderPad
              key={currentQuestion.id}
              questionText={activePromptForCard}
              options={currentQuestion.options}
              targetOrder={currentQuestion.correctAnswer}
              disabled={isAnswered || submitting}
              onResult={handleStarOrderResult}
            />
          )}

          {currentQuestion.questionType === "CLOZE_DRAG" && (
            <ClozeDragPad
              key={currentQuestion.id}
              questionText={activePromptForCard}
              wordBank={currentQuestion.wordBank}
              vocabBank={currentQuestion.vocabBank}
              grammarBank={currentQuestion.grammarBank}
              expectedAnswer={currentQuestion.correctAnswer}
              disabled={isAnswered || submitting}
              onResult={handleClozeDragResult}
            />
          )}

          {currentQuestion.questionType === "TEXT_INPUT" && (
            <div className="flex items-center gap-2">
              <Input
                value={typedInput}
                disabled={isAnswered || submitting}
                placeholder="Type your answer..."
                onChange={(e) => setTypedInput(e.target.value)}
                onKeyDown={(e) => {
                  if (e.nativeEvent.isComposing) return;
                  if (e.key === "Enter") {
                    e.preventDefault();
                    if (!isAnswered) {
                      handleCheckTextInput();
                    } else {
                      handleNextOrFinish();
                    }
                  }
                }}
              />
              {!isAnswered && (
                <Button
                  type="button"
                  disabled={!typedInput.trim() || submitting}
                  onClick={handleCheckTextInput}
                >
                  <Check className="size-4 mr-1" />
                  Check
                </Button>
              )}
            </div>
          )}

          {isAnswered && (
            <div
              className={cn(
                "rounded-lg border p-4 space-y-3 animate-in fade-in-50",
                chosenIsCorrect
                  ? "border-emerald-500/40 bg-emerald-500/10"
                  : "border-rose-500/40 bg-rose-500/10"
              )}
            >
              {chosenIsCorrect ? (
                <div className="space-y-3">
                  <div className="flex items-center justify-between gap-3">
                    <span className="text-sm font-medium text-emerald-800 dark:text-emerald-300">
                      Correct!
                      {currentQuestion.questionType === "CLOZE_DRAG" &&
                        checkedNonMcq?.clozeSummary && (
                          <span className="ml-1.5 text-xs font-normal opacity-85">
                            ({checkedNonMcq.clozeSummary.correctBlanks}/
                            {checkedNonMcq.clozeSummary.totalBlanks} blanks)
                          </span>
                        )}
                    </span>

                    {!currentQuestion.explanation && (
                      <Button
                        type="button"
                        size="sm"
                        disabled={submitting}
                        onClick={handleNextOrFinish}
                      >
                        {submitting ? (
                          <>
                            <Loader2 className="size-4 animate-spin mr-1.5" />
                            Saving...
                          </>
                        ) : isLastQuestion ? (
                          "Finish"
                        ) : (
                          <>
                            Next
                            <ArrowRight className="size-4 ml-1" />
                          </>
                        )}
                      </Button>
                    )}
                  </div>

                  {currentQuestion.explanation && (
                    <>
                      <div className="flex items-start gap-2 rounded-md bg-background/85 border px-3 py-2.5 text-xs text-muted-foreground">
                        <Lightbulb className="size-3.5 text-amber-500 shrink-0 mt-0.5" />
                        <div className="flex-1 min-w-0">
                          <ExplanationText text={currentQuestion.explanation} />
                        </div>
                      </div>

                      <div className="flex justify-end">
                        <Button
                          type="button"
                          size="sm"
                          disabled={submitting}
                          onClick={handleNextOrFinish}
                        >
                          {submitting ? (
                            <>
                              <Loader2 className="size-4 animate-spin mr-1.5" />
                              Saving...
                            </>
                          ) : isLastQuestion ? (
                            "Finish"
                          ) : (
                            <>
                              Next
                              <ArrowRight className="size-4 ml-1" />
                            </>
                          )}
                        </Button>
                      </div>
                    </>
                  )}
                </div>
              ) : (
                <div className="space-y-3">
                  <div className="space-y-1.5 text-sm">
                    {currentQuestion.questionType === "CLOZE_DRAG" ? (
                      (() => {
                        const evalRes = evaluateClozeAnswers(
                          checkedNonMcq?.textAnswer ?? "",
                          currentQuestion.correctAnswer
                        );
                        const blanks = parseClozePrompt(
                          currentQuestion.questionText
                        ).blanks;
                        return (
                          <div className="space-y-2">
                            <p className="font-medium text-rose-800 dark:text-rose-300">
                              {evalRes.correctCount} / {evalRes.totalBlanks}{" "}
                              blanks correct
                            </p>
                            <div className="flex flex-wrap gap-1.5">
                              {evalRes.expected.map((exp, bIdx) => {
                                const matched = evalRes.slotResults[bIdx];
                                const lbl = blanks[bIdx]?.label ?? bIdx + 1;
                                const sub = evalRes.submitted[bIdx] || "—";
                                return (
                                  <span
                                    key={`${bIdx}-${exp}`}
                                    className={cn(
                                      "inline-flex items-center gap-1 rounded border px-2 py-0.5 text-xs",
                                      matched
                                        ? "border-emerald-500/45 bg-emerald-500/10 text-emerald-800 dark:text-emerald-300"
                                        : "border-rose-500/45 bg-background/80 text-rose-800 dark:text-rose-300"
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
                        );
                      })()
                    ) : (
                      <p className="font-medium text-rose-800 dark:text-rose-300">
                        Correct:{" "}
                        <strong>
                          {isMcq
                            ? `${currentQuestion.correctAnswer}. ${
                                currentQuestion.options[
                                  currentQuestion.correctAnswer as QuizOptionKey
                                ]
                              }`
                            : currentQuestion.questionType === "STAR_ORDER"
                            ? `${formatStarOrderSequence(
                                currentQuestion.correctAnswer
                              )}${
                                formatStarOrderSentence(
                                  currentQuestion.correctAnswer,
                                  currentQuestion.options
                                )
                                  ? ` (${formatStarOrderSentence(
                                      currentQuestion.correctAnswer,
                                      currentQuestion.options
                                    )})`
                                  : ""
                              }`
                            : currentQuestion.correctAnswer}
                        </strong>
                      </p>
                    )}

                    {currentQuestion.explanation && (
                      <div className="flex items-start gap-2 rounded-md bg-background/85 border px-3 py-2.5 text-xs text-muted-foreground">
                        <Lightbulb className="size-3.5 text-amber-500 shrink-0 mt-0.5" />
                        <div className="flex-1 min-w-0">
                          <ExplanationText text={currentQuestion.explanation} />
                        </div>
                      </div>
                    )}
                  </div>

                  <div className="flex justify-end">
                    <Button
                      type="button"
                      size="sm"
                      disabled={submitting}
                      onClick={handleNextOrFinish}
                    >
                      {submitting ? (
                        <>
                          <Loader2 className="size-4 animate-spin mr-1.5" />
                          Saving...
                        </>
                      ) : isLastQuestion ? (
                        "Finish"
                      ) : (
                        <>
                          Continue
                          <ArrowRight className="size-4 ml-1" />
                        </>
                      )}
                    </Button>
                  </div>
                </div>
              )}
            </div>
          )}
        </CardContent>
      </Card>
  );

  return (
    <div
      className={cn(
        "mx-auto space-y-6 pb-12",
        hasPassageOrAudio
          ? "max-w-5xl"
          : currentQuestion.questionType === "CLOZE_DRAG"
          ? "max-w-3xl"
          : "max-w-2xl"
      )}
    >
      <div className="space-y-3">
        <div className="flex items-center justify-between gap-3">
          <div className="flex items-center gap-2.5 min-w-0">
            <Link
              href={backHref}
              className={buttonVariants({ variant: "outline", size: "icon-sm" })}
              aria-label="Back"
            >
              <ArrowLeft className="size-4" />
            </Link>
            <h1 className="font-semibold text-base md:text-lg truncate">
              {quiz.title}
            </h1>
          </div>

          <div className="flex items-center gap-2 text-xs font-medium shrink-0">
            <span className="text-emerald-600 dark:text-emerald-400">
              {correctSoFar} correct
            </span>
            <span className="text-muted-foreground">•</span>
            <span className="text-rose-600 dark:text-rose-400">
              {wrongSoFar} wrong
            </span>
          </div>
        </div>

        <div className="space-y-1">
          <div className="flex items-center justify-between text-xs text-muted-foreground">
            <span>
              {currentIndex + 1} / {questions.length}
            </span>
            <span>{progressPercent}%</span>
          </div>
          <Progress value={progressPercent} className="h-1.5" />
        </div>
      </div>

      {hasPassageOrAudio ? (
        <div className="grid grid-cols-1 lg:grid-cols-[minmax(0,1.05fr)_minmax(0,1fr)] gap-6 items-start">
          <ReadingPassagePane
            contextText={splitPrompt.contextText}
            audio={currentQuestion.audio}
            audioPlaysUsed={
              currentQuestion.audio?.key
                ? audioPlaysByKey[currentQuestion.audio.key] ?? 0
                : 0
            }
            onAudioPlayStarted={handleAudioPlayStarted}
            allowTranscript={isAnswered}
            sectionInfo={sectionInfo}
            highlightedParagraphs={
              currentPassageKey
                ? highlightsByPassage[currentPassageKey] ?? []
                : []
            }
            onToggleHighlight={handleToggleHighlight}
          />
          {questionCard}
        </div>
      ) : (
        questionCard
      )}
    </div>
  );
}