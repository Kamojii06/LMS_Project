import "server-only";

import { cache } from "react";
import { requireUser } from "@/app/data/user/require-user";
import {
  computeAdaptiveRecommendation,
  computeRequiredCorrectCount,
  isScorePassingChapterRatio,
  MasterySnapshot,
  normalizeAttemptAnswers,
  normalizeQuestionAudio,
  normalizeQuestionImage,
  normalizeQuizOptions,
  QuestionType,
  QuizDifficultyLevel,
  resolveActiveDifficulty,
  resolveClozeWordBanks,
  sampleAdaptiveQuestions,
} from "@/lib/adaptive-quiz";
import { prisma } from "@/lib/db";
import { notFound } from "next/navigation";

async function assertStudentOrAdminCourseAccess(
  userId: string,
  userRole: string | null | undefined,
  courseId: string
) {
  if (userRole === "admin") return;

  const enrollment = await prisma.enrollment.findUnique({
    where: {
      userId_courseId: {
        userId,
        courseId,
      },
    },
    select: { status: true },
  });

  if (!enrollment || enrollment.status !== "Active") {
    return notFound();
  }
}

function summarizeAttemptCounts(params: {
  rawAnswers: unknown;
  score: number;
  passCount: number;
  questionCount: number;
  fallbackTotal: number;
}) {
  const parsed = normalizeAttemptAnswers(params.rawAnswers);
  if (parsed.length > 0) {
    const totalQuestions = parsed.length;
    const correctCount = parsed.filter((a) => a.isCorrect).length;
    const failedCritical = parsed.some((a) => a.isCritical && !a.isCorrect);
    const requiredCorrect = computeRequiredCorrectCount(
      params.passCount,
      params.questionCount,
      totalQuestions
    );
    return {
      correctCount,
      totalQuestions,
      failedCritical,
      passed: !failedCritical && correctCount >= requiredCorrect,
    };
  }

  const totalQuestions = Math.max(1, params.fallbackTotal);
  const correctCount = Math.round((params.score / 10) * totalQuestions);
  return {
    correctCount,
    totalQuestions,
    failedCritical: false,
    passed: isScorePassingChapterRatio(
      params.score,
      params.passCount,
      params.questionCount
    ),
  };
}

export const fetchCourseQuizContext = cache(
  async (courseId: string, userId: string) => {
    const chapters = await prisma.chapter.findMany({
      where: { courseId },
      orderBy: { position: "asc" },
      select: {
        id: true,
        title: true,
        position: true,
        lessons: {
          orderBy: { position: "asc" },
          select: {
            id: true,
            title: true,
            position: true,
            quizzes: {
              where: { isChapterQuiz: false },
              orderBy: { position: "asc" },
              select: {
                id: true,
                title: true,
                position: true,
                passCount: true,
                questionCount: true,
                prerequisites: {
                  select: { prerequisiteQuizId: true },
                },
                questions: {
                  select: { id: true, difficulty: true },
                },
                masteries: {
                  where: { userId },
                  select: {
                    currentDifficulty: true,
                    easyPassed: true,
                    mediumPassed: true,
                    hardPassed: true,
                    bestHardScore: true,
                  },
                },
                attempts: {
                  where: { userId },
                  orderBy: { createdAt: "desc" },
                  take: 10,
                  select: {
                    id: true,
                    difficulty: true,
                    score: true,
                    answers: true,
                    createdAt: true,
                  },
                },
              },
            },
          },
        },
        chapterQuiz: {
          select: {
            id: true,
            title: true,
            position: true,
            passCount: true,
            questionCount: true,
            blocksNextChapter: true,
            questions: {
              select: { id: true, difficulty: true },
            },
            masteries: {
              where: { userId },
              select: {
                currentDifficulty: true,
                easyPassed: true,
                mediumPassed: true,
                hardPassed: true,
                bestHardScore: true,
              },
            },
            attempts: {
              where: { userId },
              orderBy: { createdAt: "desc" },
              take: 10,
              select: {
                id: true,
                difficulty: true,
                score: true,
                answers: true,
                createdAt: true,
              },
            },
          },
        },
      },
    });

  const firstCourseLessonId =
    chapters.flatMap((ch) => ch.lessons)[0]?.id ?? null;

  const quizTitleById = new Map<string, string>();
  const masteryByQuizId = new Map<string, MasterySnapshot>();

  for (const ch of chapters) {
    for (const lesson of ch.lessons) {
      for (const quiz of lesson.quizzes) {
        quizTitleById.set(quiz.id, quiz.title);
        const m = quiz.masteries[0];
        if (m) {
          masteryByQuizId.set(quiz.id, {
            currentDifficulty: m.currentDifficulty as QuizDifficultyLevel,
            easyPassed: m.easyPassed,
            mediumPassed: m.mediumPassed,
            hardPassed: m.hardPassed,
            bestHardScore: m.bestHardScore,
          });
        }
      }
    }

    if (ch.chapterQuiz) {
      quizTitleById.set(ch.chapterQuiz.id, ch.chapterQuiz.title);
      const m = ch.chapterQuiz.masteries[0];
      if (m) {
        masteryByQuizId.set(ch.chapterQuiz.id, {
          currentDifficulty: m.currentDifficulty as QuizDifficultyLevel,
          easyPassed: m.easyPassed,
          mediumPassed: m.mediumPassed,
          hardPassed: m.hardPassed,
          bestHardScore: m.bestHardScore,
        });
      }
    }
  }

  const enrichedQuizzes: {
    id: string;
    title: string;
    position: number;
    passCount: number;
    questionCount: number;
    requiredCorrect: number;
    isChapterQuiz: boolean;
    blocksNextChapter: boolean;
    chapterId: string;
    chapterTitle: string;
    chapterPosition: number;
    lessonId: string | null;
    fallbackLessonId: string | null;
    lessonTitle: string;
    lessonPosition: number;
    prerequisiteIds: string[];
    prerequisites: {
      id: string;
      title: string;
      passed: boolean;
      bestHardScore: number | null;
    }[];
    unlocked: boolean;
    missingPrerequisites: { id: string; title: string }[];
    activeDifficulty: QuizDifficultyLevel;
    fastTrackedToHard: boolean;
    remediatedToEasy: boolean;
    easyPassed: boolean;
    mediumPassed: boolean;
    hardPassed: boolean;
    bestHardScore: number | null;
    questionCounts: {
      total: number;
      Easy: number;
      Medium: number;
      Hard: number;
    };
    attempts: {
      id: string;
      difficulty: QuizDifficultyLevel;
      score: number;
      correctCount: number;
      totalQuestions: number;
      passed: boolean;
      createdAt: string;
    }[];
  }[] = [];

  const precedingChapterQuizIds: string[] = [];
  let latestPrecedingChapterQuizId: string | null = null;

  for (const ch of chapters) {
    const chapterLessonQuizIds: string[] = [];
    let prevLessonQuizIds: string[] = [];
    const pooledQuestionMap = new Map<
      string,
      { id: string; difficulty: string }
    >();

    for (const lesson of ch.lessons) {
      const currentLessonQuizIds: string[] = [];
      for (const quiz of lesson.quizzes) {
        chapterLessonQuizIds.push(quiz.id);
        currentLessonQuizIds.push(quiz.id);
        for (const q of quiz.questions) {
          pooledQuestionMap.set(q.id, q);
        }

        const explicitPrereqIds = quiz.prerequisites.map(
          (p) => p.prerequisiteQuizId
        );

        const topoPrereqIds =
          explicitPrereqIds.length > 0
            ? [...explicitPrereqIds]
            : prevLessonQuizIds.length > 0
            ? [...prevLessonQuizIds]
            : latestPrecedingChapterQuizId
            ? [latestPrecedingChapterQuizId]
            : [];

        const requiredIdsForUnlock = Array.from(
          new Set([...precedingChapterQuizIds, ...explicitPrereqIds])
        );

        const missingPrerequisites = requiredIdsForUnlock
          .filter((pid) => masteryByQuizId.get(pid)?.hardPassed !== true)
          .map((pid) => ({
            id: pid,
            title: quizTitleById.get(pid) ?? "Prerequisite Quiz",
          }));

        const existingMastery = masteryByQuizId.get(quiz.id);
        const {
          difficulty: activeDifficulty,
          fastTrackedToHard,
          remediatedToEasy,
        } = resolveActiveDifficulty(
          topoPrereqIds,
          existingMastery,
          masteryByQuizId
        );

        const counts = {
          total: quiz.questions.length,
          Easy: quiz.questions.filter((q) => q.difficulty === "Easy").length,
          Medium: quiz.questions.filter((q) => q.difficulty === "Medium")
            .length,
          Hard: quiz.questions.filter((q) => q.difficulty === "Hard").length,
        };

        const safePassCount = Math.min(quiz.passCount, quiz.questionCount);
        const effectiveLessonCount = Math.max(
          1,
          Math.min(quiz.questionCount, counts.total || quiz.questionCount)
        );
        const lessonRequiredCorrect = computeRequiredCorrectCount(
          safePassCount,
          quiz.questionCount,
          effectiveLessonCount
        );

        enrichedQuizzes.push({
          id: quiz.id,
          title: quiz.title,
          position: quiz.position,
          passCount: safePassCount,
          questionCount: quiz.questionCount,
          requiredCorrect: lessonRequiredCorrect,
          isChapterQuiz: false,
          blocksNextChapter: false,
          chapterId: ch.id,
          chapterTitle: ch.title,
          chapterPosition: ch.position,
          lessonId: lesson.id,
          fallbackLessonId: lesson.id,
          lessonTitle: lesson.title,
          lessonPosition: lesson.position,
          prerequisiteIds: topoPrereqIds,
          prerequisites: topoPrereqIds.map((pid) => ({
            id: pid,
            title: quizTitleById.get(pid) ?? "Quiz",
            passed: masteryByQuizId.get(pid)?.hardPassed === true,
            bestHardScore: masteryByQuizId.get(pid)?.bestHardScore ?? null,
          })),
          unlocked: missingPrerequisites.length === 0,
          missingPrerequisites,
          activeDifficulty,
          fastTrackedToHard,
          remediatedToEasy,
          easyPassed: existingMastery?.easyPassed ?? false,
          mediumPassed: existingMastery?.mediumPassed ?? false,
          hardPassed: existingMastery?.hardPassed ?? false,
          bestHardScore: existingMastery?.bestHardScore ?? null,
          questionCounts: counts,
          attempts: quiz.attempts.map((a) => {
            const summary = summarizeAttemptCounts({
              rawAnswers: a.answers,
              score: a.score,
              passCount: safePassCount,
              questionCount: quiz.questionCount,
              fallbackTotal: effectiveLessonCount,
            });
            return {
              id: a.id,
              difficulty: a.difficulty as QuizDifficultyLevel,
              score: a.score,
              correctCount: summary.correctCount,
              totalQuestions: summary.totalQuestions,
              passed: summary.passed,
              createdAt: a.createdAt.toISOString(),
            };
          }),
        });
      }

      if (currentLessonQuizIds.length > 0) {
        prevLessonQuizIds = currentLessonQuizIds;
      }
    }

    if (ch.chapterQuiz) {
      const cq = ch.chapterQuiz;
      for (const q of cq.questions) {
        pooledQuestionMap.set(q.id, q);
      }
      const pooledQuestions = Array.from(pooledQuestionMap.values());

      const topoPrereqIds =
        chapterLessonQuizIds.length > 0
          ? [...chapterLessonQuizIds]
          : latestPrecedingChapterQuizId
          ? [latestPrecedingChapterQuizId]
          : [];

      const requiredIdsForUnlock = Array.from(
        new Set([...precedingChapterQuizIds, ...chapterLessonQuizIds])
      );

      const missingPrerequisites = requiredIdsForUnlock
        .filter((pid) => masteryByQuizId.get(pid)?.hardPassed !== true)
        .map((pid) => ({
          id: pid,
          title: quizTitleById.get(pid) ?? "Lesson Quiz",
        }));

      const existingMastery = masteryByQuizId.get(cq.id);
      const {
        difficulty: activeDifficulty,
        fastTrackedToHard,
        remediatedToEasy,
      } = resolveActiveDifficulty(
        topoPrereqIds,
        existingMastery,
        masteryByQuizId
      );

      const counts = {
        total: pooledQuestions.length,
        Easy: pooledQuestions.filter((q) => q.difficulty === "Easy").length,
        Medium: pooledQuestions.filter((q) => q.difficulty === "Medium").length,
        Hard: pooledQuestions.filter((q) => q.difficulty === "Hard").length,
      };

      const lastChapterLesson = ch.lessons[ch.lessons.length - 1];
      const safeChapterPass = Math.min(cq.passCount, cq.questionCount);
      const effectiveChapterCount = Math.max(
        1,
        Math.min(cq.questionCount, counts.total || cq.questionCount)
      );
      const chapterRequiredCorrect = computeRequiredCorrectCount(
        safeChapterPass,
        cq.questionCount,
        effectiveChapterCount
      );

      enrichedQuizzes.push({
        id: cq.id,
        title: cq.title,
        position: cq.position,
        passCount: safeChapterPass,
        questionCount: cq.questionCount,
        requiredCorrect: chapterRequiredCorrect,
        isChapterQuiz: true,
        blocksNextChapter: cq.blocksNextChapter,
        chapterId: ch.id,
        chapterTitle: ch.title,
        chapterPosition: ch.position,
        lessonId: null,
        fallbackLessonId: lastChapterLesson?.id ?? firstCourseLessonId,
        lessonTitle: `${ch.title} • Final Quiz`,
        lessonPosition: (lastChapterLesson?.position ?? 0) + 1,
        prerequisiteIds: topoPrereqIds,
        prerequisites: topoPrereqIds.map((pid) => ({
          id: pid,
          title: quizTitleById.get(pid) ?? "Quiz",
          passed: masteryByQuizId.get(pid)?.hardPassed === true,
          bestHardScore: masteryByQuizId.get(pid)?.bestHardScore ?? null,
        })),
        unlocked: missingPrerequisites.length === 0,
        missingPrerequisites,
        activeDifficulty,
        fastTrackedToHard,
        remediatedToEasy,
        easyPassed: existingMastery?.easyPassed ?? false,
        mediumPassed: existingMastery?.mediumPassed ?? false,
        hardPassed: existingMastery?.hardPassed ?? false,
        bestHardScore: existingMastery?.bestHardScore ?? null,
        questionCounts: counts,
        attempts: cq.attempts.map((a) => {
          const summary = summarizeAttemptCounts({
            rawAnswers: a.answers,
            score: a.score,
            passCount: safeChapterPass,
            questionCount: cq.questionCount,
            fallbackTotal: effectiveChapterCount,
          });
          return {
            id: a.id,
            difficulty: a.difficulty as QuizDifficultyLevel,
            score: a.score,
            correctCount: summary.correctCount,
            totalQuestions: summary.totalQuestions,
            passed: summary.passed,
            createdAt: a.createdAt.toISOString(),
          };
        }),
      });

      if (cq.blocksNextChapter) {
        precedingChapterQuizIds.push(cq.id);
        latestPrecedingChapterQuizId = cq.id;
      }
    }
  }

    return { enrichedQuizzes, quizTitleById, masteryByQuizId, chapters };
  }
);

export async function getLessonQuizzesForStudent(
  courseId: string,
  lessonId: string
) {
  const user = await requireUser();
  await assertStudentOrAdminCourseAccess(user.id, user.role, courseId);

  const { enrichedQuizzes } = await fetchCourseQuizContext(courseId, user.id);
  return enrichedQuizzes.filter(
    (q) => !q.isChapterQuiz && q.lessonId === lessonId
  );
}

export type StudentQuizSummary = Awaited<
  ReturnType<typeof getLessonQuizzesForStudent>
>[0];

export async function getCourseMasteryMapData(slug: string) {
  const user = await requireUser();

  const course = await prisma.course.findUnique({
    where: { slug },
    select: {
      id: true,
      title: true,
      slug: true,
      category: true,
    },
  });

  if (!course) {
    return notFound();
  }

  await assertStudentOrAdminCourseAccess(user.id, user.role, course.id);

  const [{ enrichedQuizzes }, recentCourseAttempts] = await Promise.all([
    fetchCourseQuizContext(course.id, user.id),
    prisma.quizAttempt.findMany({
      where: {
        userId: user.id,
        Quiz: {
          OR: [
            {
              Lesson: {
                Chapter: {
                  courseId: course.id,
                },
              },
            },
            {
              Chapter: {
                courseId: course.id,
              },
            },
          ],
        },
      },
      orderBy: { createdAt: "desc" },
      // 2026-12-10: Mastery page only shows the 5 latest attempts now.
      take: 5,
      include: {
        Quiz: {
          select: {
            id: true,
            title: true,
            lessonId: true,
            isChapterQuiz: true,
            passCount: true,
            questionCount: true,
          },
        },
      },
    }),
  ]);

  const quizMetaById = new Map(enrichedQuizzes.map((q) => [q.id, q]));
  const recommendation = computeAdaptiveRecommendation(enrichedQuizzes);

  // 2026-12-10: Simplified payload for the refined Mastery page — the
  // topological tiers and learner-profile simulation are no longer rendered
  // for students (both helpers remain in lib/adaptive-quiz for tests/reports).
  const masteredCount = enrichedQuizzes.filter((q) => q.hardPassed).length;

  return {
    course,
    quizzes: enrichedQuizzes,
    recommendation,
    stats: {
      totalQuizzes: enrichedQuizzes.length,
      masteredCount,
    },
    recentAttempts: recentCourseAttempts.map((a) => {
      const qMeta = quizMetaById.get(a.quizId);
      const fallbackTotal = qMeta
        ? Math.max(
            1,
            Math.min(
              qMeta.questionCount,
              qMeta.questionCounts.total || qMeta.questionCount
            )
          )
        : a.Quiz.questionCount;
      const safePass = Math.min(a.Quiz.passCount, a.Quiz.questionCount);
      const summary = summarizeAttemptCounts({
        rawAnswers: a.answers,
        score: a.score,
        passCount: safePass,
        questionCount: a.Quiz.questionCount,
        fallbackTotal,
      });

      return {
        id: a.id,
        quizId: a.quizId,
        quizTitle: a.Quiz.title,
        isChapterQuiz: a.Quiz.isChapterQuiz,
        lessonId: a.Quiz.lessonId,
        difficulty: a.difficulty as QuizDifficultyLevel,
        score: a.score,
        correctCount: summary.correctCount,
        totalQuestions: summary.totalQuestions,
        passed: summary.passed,
        createdAt: a.createdAt.toISOString(),
      };
    }),
  };
}

export type CourseMasteryMapData = Awaited<
  ReturnType<typeof getCourseMasteryMapData>
>;

export async function getQuizPlaySessionData(slug: string, quizId: string) {
  const user = await requireUser();

  const course = await prisma.course.findUnique({
    where: { slug },
    select: {
      id: true,
      title: true,
      slug: true,
    },
  });

  if (!course) {
    return notFound();
  }

  await assertStudentOrAdminCourseAccess(user.id, user.role, course.id);

  const { enrichedQuizzes } = await fetchCourseQuizContext(course.id, user.id);
  const targetQuizMeta = enrichedQuizzes.find((q) => q.id === quizId);

  if (!targetQuizMeta) {
    return notFound();
  }

  if (!targetQuizMeta.unlocked) {
    return {
      status: "locked" as const,
      course,
      quiz: targetQuizMeta,
      questions: [],
    };
  }

  await prisma.userQuizMastery.upsert({
    where: {
      userId_quizId: {
        userId: user.id,
        quizId: quizId,
      },
    },
    update: {},
    create: {
      userId: user.id,
      quizId: quizId,
      currentDifficulty: targetQuizMeta.activeDifficulty,
    },
  });

  const allQuestionsRaw = targetQuizMeta.isChapterQuiz
    ? await prisma.quizQuestion.findMany({
        where: {
          OR: [
            { quizId },
            {
              Quiz: {
                Lesson: {
                  chapterId: targetQuizMeta.chapterId,
                },
              },
            },
          ],
        },
      })
    : await prisma.quizQuestion.findMany({
        where: { quizId },
      });

  const normalizedQuestions = allQuestionsRaw.map((q) => {
    const qType = (q.questionType as QuestionType) || "MULTIPLE_CHOICE";
    const clozeBanks =
      qType === "CLOZE_DRAG"
        ? resolveClozeWordBanks(q.questionText, q.correctAnswer, q.options)
        : null;
    return {
      id: q.id,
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
      explanation: q.explanation ?? null,
      image: normalizeQuestionImage(q.image),
      audio: normalizeQuestionAudio(q.audio),
      difficulty: q.difficulty as QuizDifficultyLevel,
    };
  });

  const sampledQuestions = sampleAdaptiveQuestions(
    normalizedQuestions,
    targetQuizMeta.activeDifficulty,
    targetQuizMeta.questionCount,
    { prioritizeFinalPinned: targetQuizMeta.isChapterQuiz }
  );

  return {
    status: "ready" as const,
    course,
    quiz: targetQuizMeta,
    questions: sampledQuestions,
  };
}

export type QuizPlaySessionData = Awaited<
  ReturnType<typeof getQuizPlaySessionData>
>;

export async function getQuizAttemptReviewData(
  slug: string,
  attemptId: string
) {
  const user = await requireUser();

  const course = await prisma.course.findUnique({
    where: { slug },
    select: {
      id: true,
      title: true,
      slug: true,
    },
  });

  if (!course) {
    return notFound();
  }

  await assertStudentOrAdminCourseAccess(user.id, user.role, course.id);

  const attempt = await prisma.quizAttempt.findFirst({
    where: {
      id: attemptId,
      userId: user.id,
      Quiz: {
        OR: [
          {
            Lesson: {
              Chapter: {
                courseId: course.id,
              },
            },
          },
          {
            Chapter: {
              courseId: course.id,
            },
          },
        ],
      },
    },
    include: {
      Quiz: {
        select: {
          id: true,
          title: true,
          isChapterQuiz: true,
          passCount: true,
          questionCount: true,
          lessonId: true,
          _count: {
            select: { questions: true },
          },
          Lesson: {
            select: {
              id: true,
              title: true,
            },
          },
          Chapter: {
            select: {
              id: true,
              title: true,
              lessons: {
                orderBy: { position: "asc" },
                select: { id: true },
              },
            },
          },
        },
      },
    },
  });

  if (!attempt) {
    return notFound();
  }

  const savedAnswers = normalizeAttemptAnswers(attempt.answers);
  const missingDiffIds = savedAnswers
    .filter((a) => !a.difficulty && a.questionId)
    .map((a) => a.questionId);

  if (missingDiffIds.length > 0) {
    const dbDiffs = await prisma.quizQuestion.findMany({
      where: { id: { in: missingDiffIds } },
      select: { id: true, difficulty: true },
    });
    const diffMap = new Map(
      dbDiffs.map((q) => [q.id, q.difficulty as QuizDifficultyLevel])
    );
    for (const ans of savedAnswers) {
      if (!ans.difficulty && diffMap.has(ans.questionId)) {
        ans.difficulty = diffMap.get(ans.questionId);
      }
    }
  }
  const safePass = Math.min(attempt.Quiz.passCount, attempt.Quiz.questionCount);
  const fallbackTotal = Math.max(
    1,
    Math.min(
      attempt.Quiz.questionCount,
      attempt.Quiz._count.questions || attempt.Quiz.questionCount
    )
  );
  const summary = summarizeAttemptCounts({
    rawAnswers: attempt.answers,
    score: attempt.score,
    passCount: safePass,
    questionCount: attempt.Quiz.questionCount,
    fallbackTotal,
  });

  const chapterLessons = attempt.Quiz.Chapter?.lessons ?? [];
  const fallbackLessonId =
    attempt.Quiz.lessonId ??
    chapterLessons[chapterLessons.length - 1]?.id ??
    null;

  return {
    course,
    attempt: {
      id: attempt.id,
      quizId: attempt.Quiz.id,
      quizTitle: attempt.Quiz.title,
      isChapterQuiz: attempt.Quiz.isChapterQuiz,
      difficulty: attempt.difficulty as QuizDifficultyLevel,
      lessonId: attempt.Quiz.lessonId,
      fallbackLessonId,
      score: attempt.score,
      correctCount: summary.correctCount,
      totalQuestions: summary.totalQuestions,
      failedCritical: summary.failedCritical,
      passed: summary.passed,
      createdAt: attempt.createdAt.toISOString(),
      answers: savedAnswers,
    },
  };
}

export type QuizAttemptReviewData = Awaited<
  ReturnType<typeof getQuizAttemptReviewData>
>;
