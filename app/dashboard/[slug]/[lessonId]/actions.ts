"use server";

import { requireUser } from "@/app/data/user/require-user";
import { prisma } from "@/lib/db";
import { ApiResponse } from "@/lib/types";
import { revalidatePath } from "next/cache";

export async function markLessonComplete(
  lessonId: string,
  slug: string
): Promise<ApiResponse> {
  const session = await requireUser();

  try {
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
