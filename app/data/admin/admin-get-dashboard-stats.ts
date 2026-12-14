import "server-only";

import { cache } from "react";
import { requireAdmin } from "./require-admin";
import { prisma } from "@/lib/db";

export const adminGetDashboardStats = cache(async () => {
  await requireAdmin();

  const [
    totalSignups,
    totalCustomers,
    totalCourses,
    totalLessons,
    activeEnrollments,
    completedLessonRecords,
    totalQuizAttempts,
    passedQuizMasteries,
    totalQuizMasteries,
    pendingReports,
  ] = await Promise.all([
    prisma.user.count(),
    prisma.user.count({
      where: {
        enrollment: {
          some: {
            status: "Active",
          },
        },
      },
    }),
    prisma.course.count(),
    prisma.lesson.count(),
    prisma.enrollment.count({ where: { status: "Active" } }),
    prisma.lessonProgress.count({ where: { completed: true } }),
    prisma.quizAttempt.count(),
    prisma.userQuizMastery.count({ where: { hardPassed: true } }),
    prisma.userQuizMastery.count(),
    prisma.contentReport.count({ where: { status: "PENDING" } }),
  ]);

  const masteryPassRatePct =
    totalQuizMasteries > 0
      ? Math.round((passedQuizMasteries / totalQuizMasteries) * 100)
      : 0;

  return {
    totalSignups,
    totalCustomers,
    totalCourses,
    totalLessons,
    activeEnrollments,
    completedLessonRecords,
    totalQuizAttempts,
    passedQuizMasteries,
    totalQuizMasteries,
    masteryPassRatePct,
    pendingReports,
  };
});
