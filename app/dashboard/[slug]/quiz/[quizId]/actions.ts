"use server";

import { fetchCourseQuizContext } from "@/app/data/quiz/get-student-quiz-data";
import { requireUser } from "@/app/data/user/require-user";
import {
  AdaptiveRecommendation,
  AdaptiveTransitionResult,
  computeAdaptiveRecommendation,
  computeRequiredCorrectCount,
  evaluateAdaptiveTransition,
  evaluateClozeAnswers,
  isStarOrderAnswerCorrect,
  isTextAnswerCorrect,
  normalizeClozeWordBank,
  normalizeQuestionAudio,
  normalizeQuestionImage,
  normalizeQuizOptions,
  normalizeStarOrderAnswer,
  QuestionType,
  QuizDifficultyLevel,
  QuizOptionKey,
  SavedAttemptAnswerItem,
  serializeClozeAnswers,
} from "@/lib/adaptive-quiz";
import { createNotification } from "@/lib/audit-and-notifications";
import { prisma } from "@/lib/db";
import { DEMO_READ_ONLY_ERROR, isDemoUser } from "@/lib/demo-account";
import { Prisma } from "@/lib/generated/prisma";
import {
  submitQuizAttemptSchema,
  SubmitQuizAttemptSchemaType,
} from "@/lib/zodSchemas";
import { revalidatePath } from "next/cache";

export type SubmitQuizAttemptResponse =
  | {
      status: "error";
      message: string;
    }
  | {
      status: "success";
      attemptId: string;
      score: number;
      correctCount: number;
      totalQuestions: number;
      requiredCorrect: number;
      failedCritical: boolean;
      isChapterQuiz: boolean;
      transition: AdaptiveTransitionResult;
      recommendation: AdaptiveRecommendation;
      newlyUnlockedQuizzes: {
        id: string;
        title: string;
      }[];
      unlockedNextChapter: {
        id: string;
        title: string;
        firstLessonId: string | null;
      } | null;
    };

export async function submitQuizAttemptAction(
  values: SubmitQuizAttemptSchemaType
): Promise<SubmitQuizAttemptResponse> {
  const user = await requireUser();
  if (isDemoUser(user)) {
    return DEMO_READ_ONLY_ERROR;
  }

  try {
    const parsed = submitQuizAttemptSchema.safeParse(values);
    if (!parsed.success) {
      return {
        status: "error",
        message: parsed.error.issues[0]?.message || "Invalid submission data",
      };
    }

    const { quizId, courseSlug, answers } = parsed.data;

    const course = await prisma.course.findUnique({
      where: { slug: courseSlug },
      select: { id: true, slug: true },
    });

    if (!course) {
      return { status: "error", message: "Course not found" };
    }

    if (user.role !== "admin") {
      const enrollment = await prisma.enrollment.findUnique({
        where: {
          userId_courseId: {
            userId: user.id,
            courseId: course.id,
          },
        },
        select: { status: true },
      });

      if (!enrollment || enrollment.status !== "Active") {
        return {
          status: "error",
          message: "You must be enrolled in this course to take quizzes",
        };
      }
    }

    const contextBefore = await fetchCourseQuizContext(course.id, user.id);
    const targetQuiz = contextBefore.enrichedQuizzes.find(
      (q) => q.id === quizId
    );

    if (!targetQuiz) {
      return { status: "error", message: "Quiz not found in this course" };
    }

    if (!targetQuiz.unlocked) {
      return {
        status: "error",
        message: "This quiz is locked until required quizzes are completed",
      };
    }

    const lockedBeforeIds = new Set(
      contextBefore.enrichedQuizzes
        .filter((q) => q.id !== quizId && !q.unlocked)
        .map((q) => q.id)
    );

    const wasHardPassedBefore = targetQuiz.hardPassed;
    const attemptedDifficulty = targetQuiz.activeDifficulty;

    const orderedSubmitted: {
      questionId: string;
      selectedOption?: QuizOptionKey;
      textAnswer?: string;
    }[] = [];
    const seenIds = new Set<string>();

    for (const ans of answers) {
      if (!seenIds.has(ans.questionId)) {
        seenIds.add(ans.questionId);
        orderedSubmitted.push({
          questionId: ans.questionId,
          selectedOption: ans.selectedOption,
          textAnswer: ans.textAnswer,
        });
      }
    }

    const questionIds = orderedSubmitted.map((a) => a.questionId);

    const dbQuestions = targetQuiz.isChapterQuiz
      ? await prisma.quizQuestion.findMany({
          where: {
            id: { in: questionIds },
            OR: [
              { quizId },
              {
                Quiz: {
                  Lesson: {
                    chapterId: targetQuiz.chapterId,
                  },
                },
              },
            ],
          },
          select: {
            id: true,
            questionType: true,
            questionText: true,
            options: true,
            correctAnswer: true,
            isCritical: true,
            difficulty: true,
            explanation: true,
            image: true,
            audio: true,
          },
        })
      : await prisma.quizQuestion.findMany({
          where: {
            id: { in: questionIds },
            quizId,
          },
          select: {
            id: true,
            questionType: true,
            questionText: true,
            options: true,
            correctAnswer: true,
            isCritical: true,
            difficulty: true,
            explanation: true,
            image: true,
            audio: true,
          },
        });

    if (dbQuestions.length === 0 || dbQuestions.length !== questionIds.length) {
      return {
        status: "error",
        message: "Submitted questions are invalid",
      };
    }

    const dbQuestionById = new Map(dbQuestions.map((q) => [q.id, q]));

    let correctCount = 0;
    const savedAnswers: SavedAttemptAnswerItem[] = orderedSubmitted.map(
      (sub) => {
        const dbQ = dbQuestionById.get(sub.questionId)!;
        const qType = (dbQ.questionType as QuestionType) || "MULTIPLE_CHOICE";

        if (qType === "MULTIPLE_CHOICE") {
          const correctKey =
            (dbQ.correctAnswer.toUpperCase() as QuizOptionKey) || "A";
          const selectedKey =
            (sub.selectedOption?.toUpperCase() as QuizOptionKey) || "A";
          const isCorrect = selectedKey === correctKey;

          if (isCorrect) {
            correctCount++;
          }

          return {
            questionId: dbQ.id,
            questionType: "MULTIPLE_CHOICE",
            questionText: dbQ.questionText,
            options: normalizeQuizOptions(dbQ.options),
            selectedOption: selectedKey,
            correctAnswer: correctKey,
            isCritical: Boolean(dbQ.isCritical),
            difficulty: dbQ.difficulty as QuizDifficultyLevel,
            explanation: dbQ.explanation ?? null,
            image: normalizeQuestionImage(dbQ.image),
            audio: normalizeQuestionAudio(dbQ.audio),
            isCorrect,
          };
        }

        if (qType === "STAR_ORDER") {
          const submittedOrder =
            normalizeStarOrderAnswer(sub.textAnswer ?? "") ??
            (sub.textAnswer ?? "").trim().toUpperCase();
          const normalizedExpected =
            normalizeStarOrderAnswer(dbQ.correctAnswer) ??
            dbQ.correctAnswer.trim().toUpperCase();
          const isCorrect = isStarOrderAnswerCorrect(
            submittedOrder,
            normalizedExpected
          );

          if (isCorrect) {
            correctCount++;
          }

          return {
            questionId: dbQ.id,
            questionType: "STAR_ORDER",
            questionText: dbQ.questionText,
            options: normalizeQuizOptions(dbQ.options),
            textAnswer: submittedOrder,
            correctAnswer: normalizedExpected,
            isCritical: Boolean(dbQ.isCritical),
            difficulty: dbQ.difficulty as QuizDifficultyLevel,
            explanation: dbQ.explanation ?? null,
            image: normalizeQuestionImage(dbQ.image),
            audio: normalizeQuestionAudio(dbQ.audio),
            isCorrect,
          };
        }

        if (qType === "CLOZE_DRAG") {
          const wordBank = normalizeClozeWordBank(
            dbQ.options,
            dbQ.correctAnswer
          );
          const evalRes = evaluateClozeAnswers(
            sub.textAnswer ?? "",
            dbQ.correctAnswer
          );

          if (evalRes.isCorrect) {
            correctCount++;
          }

          return {
            questionId: dbQ.id,
            questionType: "CLOZE_DRAG",
            questionText: dbQ.questionText,
            options: normalizeQuizOptions(dbQ.options),
            wordBank,
            textAnswer: serializeClozeAnswers(evalRes.submitted),
            correctAnswer: serializeClozeAnswers(evalRes.expected),
            isCritical: Boolean(dbQ.isCritical),
            difficulty: dbQ.difficulty as QuizDifficultyLevel,
            explanation: dbQ.explanation ?? null,
            image: normalizeQuestionImage(dbQ.image),
            audio: normalizeQuestionAudio(dbQ.audio),
            isCorrect: evalRes.isCorrect,
          };
        }

        const submittedText = (sub.textAnswer ?? "").trim();
        const isCorrect = isTextAnswerCorrect(submittedText, dbQ.correctAnswer);

        if (isCorrect) {
          correctCount++;
        }

        return {
          questionId: dbQ.id,
          questionType: qType,
          questionText: dbQ.questionText,
          options: normalizeQuizOptions(dbQ.options),
          textAnswer: submittedText,
          correctAnswer: dbQ.correctAnswer,
          isCritical: Boolean(dbQ.isCritical),
          difficulty: dbQ.difficulty as QuizDifficultyLevel,
          explanation: dbQ.explanation ?? null,
          image: normalizeQuestionImage(dbQ.image),
          audio: normalizeQuestionAudio(dbQ.audio),
          isCorrect,
        };
      }
    );

    const totalQuestions = savedAnswers.length;
    const score = Math.round((correctCount / totalQuestions) * 100) / 10;

    const requiredCorrect = computeRequiredCorrectCount(
      targetQuiz.passCount,
      targetQuiz.questionCount,
      totalQuestions
    );
    const failedCritical = savedAnswers.some(
      (a) => a.isCritical && !a.isCorrect
    );

    const existingMastery = contextBefore.masteryByQuizId.get(quizId);
    const transition = evaluateAdaptiveTransition({
      attemptedDifficulty,
      score,
      isChapterQuiz: targetQuiz.isChapterQuiz,
      passedOverride: !failedCritical && correctCount >= requiredCorrect,
      prevMastery: existingMastery ?? null,
    });

    const [createdAttempt] = await prisma.$transaction([
      prisma.quizAttempt.create({
        data: {
          userId: user.id,
          quizId,
          difficulty: attemptedDifficulty,
          score,
          answers: savedAnswers as unknown as Prisma.InputJsonValue,
        },
        select: {
          id: true,
        },
      }),
      prisma.userQuizMastery.upsert({
        where: {
          userId_quizId: {
            userId: user.id,
            quizId,
          },
        },
        update: {
          currentDifficulty: transition.nextDifficulty,
          easyPassed: transition.easyPassed,
          mediumPassed: transition.mediumPassed,
          hardPassed: transition.hardPassed,
          bestHardScore: transition.bestHardScore,
        },
        create: {
          userId: user.id,
          quizId,
          currentDifficulty: transition.nextDifficulty,
          easyPassed: transition.easyPassed,
          mediumPassed: transition.mediumPassed,
          hardPassed: transition.hardPassed,
          bestHardScore: transition.bestHardScore,
        },
      }),
    ]);

    const contextAfter = await fetchCourseQuizContext(course.id, user.id);
    const recommendation = computeAdaptiveRecommendation(
      contextAfter.enrichedQuizzes
    );

    const newlyUnlockedQuizzes = contextAfter.enrichedQuizzes
      .filter((q) => lockedBeforeIds.has(q.id) && q.unlocked)
      .map((q) => ({
        id: q.id,
        title: q.title,
      }));

    let unlockedNextChapter: {
      id: string;
      title: string;
      firstLessonId: string | null;
    } | null = null;

    if (
      targetQuiz.isChapterQuiz &&
      targetQuiz.blocksNextChapter &&
      !wasHardPassedBefore &&
      transition.hardPassed
    ) {
      const currentChapterIdx = contextAfter.chapters.findIndex(
        (ch) => ch.id === targetQuiz.chapterId
      );
      if (
        currentChapterIdx !== -1 &&
        currentChapterIdx + 1 < contextAfter.chapters.length
      ) {
        const nextCh = contextAfter.chapters[currentChapterIdx + 1];
        unlockedNextChapter = {
          id: nextCh.id,
          title: nextCh.title,
          firstLessonId: nextCh.lessons[0]?.id ?? null,
        };
      }
    }

    if (!wasHardPassedBefore && transition.hardPassed) {
      await createNotification({
        userId: user.id,
        title: "Quiz Completed",
        message: unlockedNextChapter
          ? `Passed "${targetQuiz.title}" and unlocked ${unlockedNextChapter.title}`
          : `Passed "${targetQuiz.title}" (${correctCount}/${totalQuestions})`,
        link: `/dashboard/${course.slug}/mastery`,
      });
    }

    revalidatePath(`/dashboard/${course.slug}`);
    if (targetQuiz.lessonId) {
      revalidatePath(`/dashboard/${course.slug}/${targetQuiz.lessonId}`);
    }
    revalidatePath(`/dashboard/${course.slug}/mastery`);
    revalidatePath(`/dashboard/${course.slug}/quiz/${quizId}`);

    return {
      status: "success",
      attemptId: createdAttempt.id,
      score,
      correctCount,
      totalQuestions,
      requiredCorrect,
      failedCritical,
      isChapterQuiz: targetQuiz.isChapterQuiz,
      transition,
      recommendation,
      newlyUnlockedQuizzes,
      unlockedNextChapter,
    };
  } catch (error) {
    console.error("Failed to submit quiz attempt:", error);
    return {
      status: "error",
      message: "Failed to save quiz attempt",
    };
  }
}
