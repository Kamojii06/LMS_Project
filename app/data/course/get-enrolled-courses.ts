import "server-only";

import { requireUser } from "@/app/data/user/require-user";
import { prisma } from "@/lib/db";
import { notFound, redirect } from "next/navigation";

export async function getEnrolledCourses() {
  const user = await requireUser();

  const enrollments = await prisma.enrollment.findMany({
    where: {
      userId: user.id,
      status: "Active",
    },
    orderBy: {
      createdAt: "desc",
    },
    select: {
      Course: {
        select: {
          id: true,
          title: true,
          smallDescription: true,
          fileKey: true,
          coverSettings: true,
          level: true,
          duration: true,
          category: true,
          slug: true,
          chapter: {
            orderBy: { position: "asc" },
            select: {
              id: true,
              lessons: {
                orderBy: { position: "asc" },
                select: {
                  id: true,
                  lessonProgress: {
                    where: {
                      userId: user.id,
                    },
                    select: {
                      completed: true,
                      lessonId: true,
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

  return enrollments.map((e) => e.Course);
}

export type EnrolledCourseType = Awaited<
  ReturnType<typeof getEnrolledCourses>
>[0];

export async function getCoursePlayData(slug: string) {
  const user = await requireUser();

  const course = await prisma.course.findUnique({
    where: { slug },
    select: {
      id: true,
      title: true,
      slug: true,
      smallDescription: true,
      fileKey: true,
      level: true,
      category: true,
      chapter: {
        orderBy: { position: "asc" },
        select: {
          id: true,
          title: true,
          position: true,
          chapterQuiz: {
            select: {
              id: true,
              masteries: {
                where: { userId: user.id },
                select: { hardPassed: true },
              },
            },
          },
          lessons: {
            orderBy: { position: "asc" },
            select: {
              id: true,
              title: true,
              description: true,
              thumbnailKey: true,
              videoKey: true,
              position: true,
              lessonProgress: {
                where: { userId: user.id },
                select: { completed: true },
              },
              quizzes: {
                where: { isChapterQuiz: false },
                select: {
                  id: true,
                  masteries: {
                    where: { userId: user.id },
                    select: { hardPassed: true },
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

  if (user.role !== "admin") {
    const enrollment = await prisma.enrollment.findUnique({
      where: {
        userId_courseId: {
          userId: user.id,
          courseId: course.id,
        },
      },
      select: { status: true },
    });

    if (enrollment?.status !== "Active") {
      return redirect(`/courses/${course.slug}`);
    }
  }

  return course;
}

export type CoursePlayDataType = Awaited<ReturnType<typeof getCoursePlayData>>;
