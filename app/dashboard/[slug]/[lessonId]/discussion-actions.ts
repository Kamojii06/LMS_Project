"use server";

import { requireUser } from "@/app/data/user/require-user";
import {
  createNotification,
  recordAdminAuditLog,
} from "@/lib/audit-and-notifications";
import { prisma } from "@/lib/db";
import { DEMO_READ_ONLY_ERROR, isDemoUser } from "@/lib/demo-account";
import { ApiResponse } from "@/lib/types";
import { revalidatePath } from "next/cache";

export async function createLessonCommentAction(input: {
  lessonId: string;
  courseSlug: string;
  content: string;
  parentId?: string;
}): Promise<ApiResponse> {
  const user = await requireUser();
  if (isDemoUser(user)) {
    return DEMO_READ_ONLY_ERROR;
  }

  try {
    const cleanContent = input.content.trim();
    if (cleanContent.length < 1 || cleanContent.length > 1500) {
      return {
        status: "error",
        message: "Comment must be between 1 and 1500 characters",
      };
    }

    const lesson = await prisma.lesson.findUnique({
      where: { id: input.lessonId },
      select: {
        id: true,
        title: true,
        Chapter: {
          select: {
            Course: {
              select: {
                id: true,
                slug: true,
                userID: true,
              },
            },
          },
        },
      },
    });

    if (!lesson) {
      return { status: "error", message: "Lesson not found" };
    }

    if (user.role !== "admin") {
      const enrollment = await prisma.enrollment.findUnique({
        where: {
          userId_courseId: {
            userId: user.id,
            courseId: lesson.Chapter.Course.id,
          },
        },
        select: { status: true },
      });

      if (!enrollment || enrollment.status !== "Active") {
        return { status: "error", message: "Active enrollment required" };
      }
    }

    let parentUserId: string | null = null;
    if (input.parentId) {
      const parent = await prisma.lessonComment.findFirst({
        where: {
          id: input.parentId,
          lessonId: lesson.id,
          isHidden: false,
        },
        select: { id: true, userId: true },
      });

      if (!parent) {
        return { status: "error", message: "Parent comment not found" };
      }
      parentUserId = parent.userId;
    }

    await prisma.lessonComment.create({
      data: {
        content: cleanContent,
        lessonId: lesson.id,
        userId: user.id,
        parentId: input.parentId ?? null,
      },
    });

    const lessonUrl = `/dashboard/${lesson.Chapter.Course.slug}/${lesson.id}`;
    const actorName = user.name || user.email.split("@")[0] || "Someone";

    if (parentUserId && parentUserId !== user.id) {
      await createNotification({
        userId: parentUserId,
        title: "New Reply",
        message: `${actorName} replied in "${lesson.title}"`,
        link: lessonUrl,
      });
    } else if (
      !input.parentId &&
      lesson.Chapter.Course.userID &&
      lesson.Chapter.Course.userID !== user.id
    ) {
      await createNotification({
        userId: lesson.Chapter.Course.userID,
        title: "New Lesson Question",
        message: `${actorName} commented on "${lesson.title}"`,
        link: lessonUrl,
      });
    }

    revalidatePath(lessonUrl);
    return { status: "success", message: "Posted" };
  } catch {
    return { status: "error", message: "Failed to post comment" };
  }
}

export async function deleteLessonCommentAction(input: {
  commentId: string;
  courseSlug: string;
  lessonId: string;
}): Promise<ApiResponse> {
  const user = await requireUser();
  if (isDemoUser(user)) {
    return DEMO_READ_ONLY_ERROR;
  }

  try {
    const comment = await prisma.lessonComment.findUnique({
      where: { id: input.commentId },
      select: { id: true, userId: true, lessonId: true },
    });

    if (!comment || comment.lessonId !== input.lessonId) {
      return { status: "error", message: "Comment not found" };
    }

    if (comment.userId !== user.id && user.role !== "admin") {
      return { status: "error", message: "Unauthorized" };
    }

    await prisma.lessonComment.delete({
      where: { id: comment.id },
    });

    if (comment.userId !== user.id && user.role === "admin") {
      await recordAdminAuditLog({
        actorId: user.id,
        action: "COMMENT_DELETED",
        targetType: "LessonComment",
        targetId: comment.id,
        details: `Deleted comment ${comment.id}`,
      });
    }

    revalidatePath(`/dashboard/${input.courseSlug}/${input.lessonId}`);
    return { status: "success", message: "Comment removed" };
  } catch {
    return { status: "error", message: "Failed to delete comment" };
  }
}

export async function reportLessonCommentAction(input: {
  commentId: string;
  courseSlug: string;
  lessonId: string;
  reason: string;
  details?: string;
}): Promise<ApiResponse> {
  const user = await requireUser();
  if (isDemoUser(user)) {
    return DEMO_READ_ONLY_ERROR;
  }

  try {
    const reason = input.reason.trim();
    if (!reason) {
      return { status: "error", message: "Reason is required" };
    }

    const comment = await prisma.lessonComment.findUnique({
      where: { id: input.commentId },
      select: { id: true, userId: true, lessonId: true, isHidden: true },
    });

    if (!comment || comment.lessonId !== input.lessonId || comment.isHidden) {
      return { status: "error", message: "Comment not found" };
    }

    if (comment.userId === user.id) {
      return { status: "error", message: "You cannot report your own comment" };
    }

    const existingPending = await prisma.contentReport.findFirst({
      where: {
        commentId: comment.id,
        reporterId: user.id,
        status: "PENDING",
      },
      select: { id: true },
    });

    if (existingPending) {
      return { status: "error", message: "You already reported this comment" };
    }

    await prisma.contentReport.create({
      data: {
        commentId: comment.id,
        reporterId: user.id,
        reason,
        details: input.details?.trim() || null,
        status: "PENDING",
      },
    });

    revalidatePath("/admin");
    revalidatePath("/admin/moderation");
    return { status: "success", message: "Report submitted" };
  } catch {
    return { status: "error", message: "Failed to submit report" };
  }
}
