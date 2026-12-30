import "server-only";

import { requireAdmin } from "@/app/data/admin/require-admin";
import {
  normalizeQuestionAudio,
  normalizeQuestionImage,
  normalizeQuizOptions,
  QuestionType,
  QuizDifficultyLevel,
  resolveClozeWordBanks,
} from "@/lib/adaptive-quiz";
import { prisma } from "@/lib/db";

export async function adminGetLessonQuizzesData(
  courseId: string,
  lessonId: string
) {
  await requireAdmin();

  const [lessonQuizzesRaw, courseQuizzesRaw] = await Promise.all([
    prisma.quiz.findMany({
      where: {
        lessonId,
        isChapterQuiz: false,
        Lesson: {
          Chapter: {
            courseId,
          },
        },
      },
      orderBy: {
        position: "asc",
      },
      include: {
        prerequisites: {
          select: {
            prerequisiteQuizId: true,
          },
        },
        questions: {
          orderBy: {
            difficulty: "asc",
          },
        },
      },
    }),
    prisma.quiz.findMany({
      where: {
        isChapterQuiz: false,
        lessonId: { not: null },
        Lesson: {
          Chapter: {
            courseId,
          },
        },
      },
      orderBy: [
        { Lesson: { Chapter: { position: "asc" } } },
        { Lesson: { position: "asc" } },
        { position: "asc" },
      ],
      select: {
        id: true,
        title: true,
        position: true,
        questionCount: true,
        lessonId: true,
        Lesson: {
          select: {
            id: true,
            title: true,
            position: true,
            Chapter: {
              select: {
                id: true,
                title: true,
                position: true,
              },
            },
          },
        },
        prerequisites: {
          select: {
            prerequisiteQuizId: true,
          },
        },
      },
    }),
  ]);

  const lessonQuizzes = lessonQuizzesRaw.map((quiz) => ({
    id: quiz.id,
    title: quiz.title,
    position: quiz.position,
    passCount: Math.min(quiz.passCount, quiz.questionCount),
    questionCount: quiz.questionCount,
    lessonId: quiz.lessonId!,
    prerequisiteQuizIds: quiz.prerequisites.map((p) => p.prerequisiteQuizId),
    questions: quiz.questions.map((q) => {
      const qType = (q.questionType as QuestionType) || "MULTIPLE_CHOICE";
      const clozeBanks =
        qType === "CLOZE_DRAG"
          ? resolveClozeWordBanks(q.questionText, q.correctAnswer, q.options)
          : null;
      return {
        id: q.id,
        quizId: q.quizId,
        questionType: qType,
        questionText: q.questionText,
        options: normalizeQuizOptions(q.options),
        wordBank: clozeBanks
          ? [
              ...clozeBanks.vocabBank,
              ...clozeBanks.grammarBank,
              ...clozeBanks.sharedBank,
            ]
          : [],
        vocabBank: clozeBanks?.vocabBank ?? [],
        grammarBank: clozeBanks?.grammarBank ?? [],
        correctAnswer: q.correctAnswer,
        isCritical: Boolean(q.isCritical),
        includeInFinal: Boolean(q.includeInFinal),
        explanation: q.explanation ?? "",
        difficulty: q.difficulty as QuizDifficultyLevel,
        image: normalizeQuestionImage(q.image),
        audio: normalizeQuestionAudio(q.audio),
      };
    }),
  }));

  const courseQuizzes = courseQuizzesRaw
    .filter((q) => q.Lesson !== null)
    .map((q) => ({
      id: q.id,
      title: q.title,
      position: q.position,
      questionCount: q.questionCount,
      lessonId: q.lessonId!,
      lessonTitle: q.Lesson!.title,
      lessonPosition: q.Lesson!.position,
      chapterTitle: q.Lesson!.Chapter.title,
      chapterPosition: q.Lesson!.Chapter.position,
      prerequisiteQuizIds: q.prerequisites.map((p) => p.prerequisiteQuizId),
    }));

  return {
    lessonQuizzes,
    courseQuizzes,
  };
}

export type AdminLessonQuizzesData = Awaited<
  ReturnType<typeof adminGetLessonQuizzesData>
>;
