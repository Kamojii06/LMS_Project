import "server-only";

import { requireAdmin } from "./require-admin";
import { prisma } from "@/lib/db";

export async function adminGetDashboardStats() {
  await requireAdmin();

  const [totalSignups, totalCustomers, totalCourses, totalLessons] =
    await Promise.all([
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
    ]);

  return {
    totalSignups,
    totalCustomers,
    totalCourses,
    totalLessons,
  };
}
