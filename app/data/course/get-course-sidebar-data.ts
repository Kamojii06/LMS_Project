import "server-only";
import { prisma } from "@/lib/db";
import { requireUser } from "../user/require-user";
import { notFound } from "next/navigation";

export async function getCourseSidebarData(slug: string) {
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
              description: true,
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

  if (session.role !== "admin") {
    const enrolled = await prisma.enrollment.findUnique({
      where: {
        userId_courseId: {
          userId: session.id,
          courseId: course.id,
        },
      },
      select: { status: true },
    });

    if (!enrolled || enrolled.status !== "Active") {
      return notFound();
    }
  }

  let previousChaptersCleared = true;

  const enrichedChapters = course.chapter.map((ch) => {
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
          pooledQuestionCount,
          completed: chapterQuizCompleted,
          unlocked: !isLocked && allLessonQuizzesPassed,
        }
      : null;

    if (ch.chapterQuiz && !chapterQuizCompleted) {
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
      ...course,
      chapter: enrichedChapters,
    },
  };
}

export type CourseSidebarDataType = Awaited<
  ReturnType<typeof getCourseSidebarData>
>;
