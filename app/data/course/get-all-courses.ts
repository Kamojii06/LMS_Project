import "server-only";

import { prisma } from "@/lib/db";
import { unstable_cache } from "next/cache";

const getCachedPublishedCourses = unstable_cache(
  async () => {
    return prisma.course.findMany({
      where: {
        status: "Published",
      },
      orderBy: {
        createdAt: "desc",
      },
      select: {
        title: true,
        price: true,
        smallDescription: true,
        slug: true,
        fileKey: true,
        coverSettings: true,
        id: true,
        level: true,
        duration: true,
        category: true,
      },
    });
  },
  ["published-courses"],
  { revalidate: 30 }
);

export async function getAllCourses() {
  return getCachedPublishedCourses();
}

export type PublicCourseType = Awaited<ReturnType<typeof getAllCourses>>[0];
