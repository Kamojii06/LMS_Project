import "server-only";

import { auth } from "@/lib/auth";
import { prisma } from "@/lib/db";
import { headers } from "next/headers";
import { notFound } from "next/navigation";

export async function getIndividualCourse(slug: string) {
  const session = await auth.api.getSession({
    headers: await headers(),
  });
  const isAdmin = session?.user?.role === "admin";

  const course = await prisma.course.findFirst({
    where: {
      slug: slug,
      ...(isAdmin ? {} : { status: "Published" }),
    },
    select: {
      id: true,
      title: true,
      description: true,
      smallDescription: true,
      fileKey: true,
      price: true,
      duration: true,
      level: true,
      category: true,
      slug: true,
      status: true,
      chapter: {
        select: {
          id: true,
          title: true,
          position: true,
          lessons: {
            select: {
              id: true,
              title: true,
              position: true,
              _count: {
                select: {
                  quizzes: true,
                },
              },
            },
            orderBy: {
              position: "asc",
            },
          },
        },
        orderBy: {
          position: "asc",
        },
      },
    },
  });

  if (!course) {
    return notFound();
  }

  return course;
}

export type IndividualCourseType = Awaited<
  ReturnType<typeof getIndividualCourse>
>;
