import "server-only";
import { requireUser } from "../user/require-user";
import { prisma } from "@/lib/db";
import { normalizeLessonAttachments } from "@/lib/lesson-attachments";
import { notFound } from "next/navigation";

export async function getLessonContent(lessonId: string) {
  const session = await requireUser();
  const lesson = await prisma.lesson.findUnique({
    where: {
      id: lessonId,
    },
    select: {
      id: true,
      title: true,
      description: true,
      thumbnailKey: true,
      videoKey: true,
      attachments: true,
      position: true,
      lessonProgress: {
        where: {
          userId: session.id,
        },
        select: {
          completed: true,
          lessonId: true,
        },
      },
      Chapter: {
        select: {
          id: true,
          title: true,
          position: true,
          courseId: true,
          Course: {
            select: {
              slug: true,
            },
          },
        },
      },
    },
  });

  if (!lesson) {
    return notFound();
  }

  const [enrollment, precedingChaptersWithQuiz] = await Promise.all([
    session.role !== "admin"
      ? prisma.enrollment.findUnique({
          where: {
            userId_courseId: {
              userId: session.id,
              courseId: lesson.Chapter.courseId,
            },
          },
          select: {
            status: true,
          },
        })
      : Promise.resolve({ status: "Active" as const }),
    prisma.chapter.findMany({
      where: {
        courseId: lesson.Chapter.courseId,
        position: {
          lt: lesson.Chapter.position,
        },
        chapterQuiz: {
          is: {
            blocksNextChapter: true,
          },
        },
      },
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
    }),
  ]);

  if (session.role !== "admin" && (!enrollment || enrollment.status !== "Active")) {
    return notFound();
  }

  const blockingChapter = precedingChaptersWithQuiz.find(
    (ch) => !ch.chapterQuiz?.masteries.some((m) => m.hardPassed)
  );

  const lockedByChapterQuiz =
    blockingChapter && blockingChapter.chapterQuiz
      ? {
          quizId: blockingChapter.chapterQuiz.id,
          quizTitle: blockingChapter.chapterQuiz.title,
          chapterTitle: blockingChapter.title,
        }
      : null;

  return {
    ...lesson,
    attachments: normalizeLessonAttachments(lesson.attachments),
    lockedByChapterQuiz,
  };
}

export type LessonContentType = Awaited<ReturnType<typeof getLessonContent>>;
