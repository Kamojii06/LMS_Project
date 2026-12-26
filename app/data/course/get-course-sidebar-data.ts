import "server-only";
import { prisma } from "@/lib/db";
import { requireUser } from "../user/require-user";
import { notFound } from "next/navigation";
import { cache } from "react";

export const getCourseSidebarData = cache(async (slug: string) => {
  const session = await requireUser();

  const course = await prisma.course.findUnique({
    where: {
      slug: slug,
    },
    select: {
      id: true,
      title: true,
      fileKey: true,
      duration: true,
      level: true,
      category: true,
      slug: true,
      enrollment: {
        where: {
          userId: session.id,
          status: "Active",
        },
        select: {
          status: true,
        },
        take: 1,
      },
      chapter: {
        orderBy: {
          position: "asc",
        },
        select: {
          id: true,
          title: true,
          position: true,
          chapterQuiz: {
            select: {
              id: true,
              title: true,
              questionCount: true,
              blocksNextChapter: true,
              masteries: {
                where: {
                  userId: session.id,
                },
                select: {
                  hardPassed: true,
                },
              },
            },
          },
          lessons: {
            orderBy: {
              position: "asc",
            },
            select: {
              id: true,
              title: true,
              position: true,
              lessonProgress: {
                where: {
                  userId: session.id,
                },
                select: {
                  completed: true,
                  lessonId: true,
                  id: true,
                },
              },
              quizzes: {
                where: {
                  isChapterQuiz: false,
                },
                orderBy: {
                  position: "asc",
                },
                select: {
                  id: true,
                  _count: {
                    select: {
                      questions: true,
                    },
                  },
                  masteries: {
                    where: {
                      userId: session.id,
                    },
                    select: {
                      hardPassed: true,
                    },
                  },
                },
              },
            },
          },
        },
      },
    },
  });

  if (!course) {
    return notFound();
  }

  if (session.role !== "admin" && course.enrollment.length === 0) {
    return notFound();
  }

  const { enrollment: _enrollment, ...courseData } = course;
  void _enrollment;

  let previousChaptersCleared = true;

  const enrichedChapters = courseData.chapter.map((ch) => {
    const isLocked = !previousChaptersCleared;

    const allLessonQuizzesPassed = ch.lessons.every((lesson) =>
      lesson.quizzes.every((q) => q.masteries.some((m) => m.hardPassed))
    );

    const pooledQuestionCount = ch.lessons.reduce(
      (sum, lesson) =>
        sum + lesson.quizzes.reduce((qSum, q) => qSum + q._count.questions, 0),
      0
    );

    const chapterQuizCompleted = ch.chapterQuiz
      ? ch.chapterQuiz.masteries.some((m) => m.hardPassed)
      : true;

    const chapterQuiz = ch.chapterQuiz
      ? {
          id: ch.chapterQuiz.id,
          title: ch.chapterQuiz.title,
          questionCount: ch.chapterQuiz.questionCount,
          blocksNextChapter: ch.chapterQuiz.blocksNextChapter,
          pooledQuestionCount,
          completed: chapterQuizCompleted,
          unlocked: !isLocked && allLessonQuizzesPassed,
        }
      : null;

    if (
      ch.chapterQuiz &&
      ch.chapterQuiz.blocksNextChapter &&
      !chapterQuizCompleted
    ) {
      previousChaptersCleared = false;
    }

    return {
      ...ch,
      isLocked,
      chapterQuiz,
    };
  });

  return {
    course: {
      ...courseData,
      chapter: enrichedChapters,
    },
  };
});

export type CourseSidebarDataType = Awaited<
  ReturnType<typeof getCourseSidebarData>
>;
