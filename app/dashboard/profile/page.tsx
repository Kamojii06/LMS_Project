import { requireUser } from "@/app/data/user/require-user";
import { prisma } from "@/lib/db";
import { isDemoUser } from "@/lib/demo-account";
import { ProfileSettingsClient } from "./_components/ProfileSettingsClient";

export default async function DashboardProfilePage() {
  const user = await requireUser();

  const [enrollments, completedLessons, quizAttempts] = await Promise.all([
    prisma.enrollment.findMany({
      where: { userId: user.id, status: "Active" },
      orderBy: { createdAt: "desc" },
      select: {
        Course: {
          select: {
            id: true,
            title: true,
            slug: true,
            category: true,
            level: true,
          },
        },
      },
    }),
    prisma.lessonProgress.count({
      where: { userId: user.id, completed: true },
    }),
    prisma.quizAttempt.count({
      where: { userId: user.id },
    }),
  ]);

  return (
    <ProfileSettingsClient
      user={{
        name: user.name || user.email.split("@")[0] || "User",
        email: user.email,
        role: user.role || "user",
      }}
      isDemo={isDemoUser(user)}
      stats={{
        activeCourses: enrollments.length,
        completedLessons,
        quizAttempts,
      }}
      enrolledCourses={enrollments.map((e) => e.Course)}
    />
  );
}
