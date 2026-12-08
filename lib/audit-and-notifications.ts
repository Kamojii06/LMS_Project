import "server-only";

import { prisma } from "@/lib/db";

export async function recordAdminAuditLog(params: {
  actorId: string;
  action: string;
  targetType: string;
  targetId?: string | null;
  details: string;
}) {
  try {
    await prisma.adminAuditLog.create({
      data: {
        actorId: params.actorId,
        action: params.action,
        targetType: params.targetType,
        targetId: params.targetId ?? null,
        details: params.details,
      },
    });
  } catch (err) {
    console.error("Failed to record audit log:", err);
  }
}

export async function createNotification(params: {
  userId: string;
  title: string;
  message: string;
  link?: string | null;
}) {
  try {
    await prisma.notification.create({
      data: {
        userId: params.userId,
        title: params.title,
        message: params.message,
        link: params.link ?? null,
      },
    });
  } catch (err) {
    console.error("Failed to create notification:", err);
  }
}

export async function notifyEnrolledStudents(params: {
  courseId: string;
  excludeUserId?: string;
  title: string;
  message: string;
  link?: string | null;
}) {
  try {
    const enrollments = await prisma.enrollment.findMany({
      where: {
        courseId: params.courseId,
        status: "Active",
        ...(params.excludeUserId
          ? { userId: { not: params.excludeUserId } }
          : {}),
      },
      select: { userId: true },
    });

    if (enrollments.length === 0) return;

    await prisma.notification.createMany({
      data: enrollments.map((e) => ({
        userId: e.userId,
        title: params.title,
        message: params.message,
        link: params.link ?? null,
      })),
    });
  } catch (err) {
    console.error("Failed to notify enrolled students:", err);
  }
}
