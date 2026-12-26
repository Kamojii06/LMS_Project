import "server-only";

import { prisma } from "@/lib/db";
import { normalizeLessonAttachments } from "@/lib/lesson-attachments";
import { requireAdmin } from "./require-admin";
import { notFound } from "next/navigation";

export async function adminGetLesson(
  id: string,
  chapterId?: string,
  courseId?: string
) {
  await requireAdmin();

  const data = await prisma.lesson.findFirst({
    where: {
      id: id,
      ...(chapterId ? { chapterId } : {}),
      ...(courseId ? { Chapter: { courseId } } : {}),
    },
    select: {
      title: true,
      videoKey: true,
      thumbnailKey: true,
      attachments: true,
      description: true,
      id: true,
      position: true,
    },
  });

  if (!data) {
    return notFound();
  }

  return {
    ...data,
    attachments: normalizeLessonAttachments(data.attachments),
  };
}

export type AdminLessonType = Awaited<ReturnType<typeof adminGetLesson>>;
