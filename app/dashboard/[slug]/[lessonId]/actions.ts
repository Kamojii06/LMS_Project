"use server";

import { requireUser } from "@/app/data/user/require-user";
import { prisma } from "@/lib/db";
import { DEMO_READ_ONLY_ERROR, isDemoUser } from "@/lib/demo-account";
import { ApiResponse } from "@/lib/types";
import { revalidatePath } from "next/cache";

export async function markLessonComplete(
  lessonId: string,
  slug: string
): Promise<ApiResponse> {
  const session = await requireUser();
  if (isDemoUser(session)) {
    return DEMO_READ_ONLY_ERROR;
  }

  try {
    const lesson = await prisma.lesson.findUnique({
      where: { id: lessonId },
      select: {
        id: true,
        Chapter: {
          select: {
            id: true,
            position: true,
            courseId: true,
          },
        },
      },
    });

    if (!lesson) {
      return {
        status: "error",
        message: "Lesson not found",
      };
    }

    if (session.role !== "admin") {
      const enrollment = await prisma.enrollment.findUnique({
        where: {
          userId_courseId: {
            userId: session.id,
            courseId: lesson.Chapter.courseId,
          },
        },
        select: { status: true },
      });

      if (!enrollment || enrollment.status !== "Active") {
        return {
          status: "error",
          message: "Active enrollment required",
        };
      }
    }

    const precedingChapterQuizzes = await prisma.chapter.findMany({
      where: {
        courseId: lesson.Chapter.courseId,
        position: { lt: lesson.Chapter.position },
        chapterQuiz: {
          is: {
            blocksNextChapter: true,
          },
        },
      },
      select: {
        chapterQuiz: {
          select: {
            masteries: {
              where: { userId: session.id },
              select: { hardPassed: true },
            },
          },
        },
      },
    });

    const isChapterLocked = precedingChapterQuizzes.some(
      (ch) => !ch.chapterQuiz?.masteries.some((m) => m.hardPassed)
    );

    if (isChapterLocked) {
      return {
        status: "error",
        message: "Complete previous chapter quiz first",
      };
    }

    const lessonQuizzes = await prisma.quiz.findMany({
      where: {
        lessonId,
        isChapterQuiz: false,
      },
      select: {
        id: true,
        masteries: {
          where: { userId: session.id },
          select: { hardPassed: true },
        },
      },
    });

    const allQuizzesPassed = lessonQuizzes.every((q) =>
      q.masteries.some((m) => m.hardPassed)
    );

    if (!allQuizzesPassed) {
      return {
        status: "error",
        message: "Pass the quiz first",
      };
    }

    await prisma.lessonProgress.upsert({
      where: {
        userId_lessonId: {
          userId: session.id,
          lessonId: lessonId,
        },
      },
      update: {
        completed: true,
      },
      create: {
        lessonId: lessonId,
        userId: session.id,
        completed: true,
      },
    });

    revalidatePath("/dashboard");
    revalidatePath(`/dashboard/${slug}`);
    revalidatePath(`/dashboard/${slug}/${lessonId}`);

    return {
      status: "success",
      message: "Completed",
    };
  } catch {
    return {
      status: "error",
      message: "Failed to mark complete",
    };
  }
}
