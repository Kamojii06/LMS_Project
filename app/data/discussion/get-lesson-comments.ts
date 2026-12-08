import "server-only";

import { prisma } from "@/lib/db";

export async function getLessonComments(lessonId: string) {
  const comments = await prisma.lessonComment.findMany({
    where: {
      lessonId,
      parentId: null,
      isHidden: false,
    },
    orderBy: { createdAt: "desc" },
    select: {
      id: true,
      content: true,
      createdAt: true,
      User: {
        select: {
          id: true,
          name: true,
          email: true,
          image: true,
          role: true,
        },
      },
      replies: {
        where: { isHidden: false },
        orderBy: { createdAt: "asc" },
        select: {
          id: true,
          content: true,
          createdAt: true,
          User: {
            select: {
              id: true,
              name: true,
              email: true,
              image: true,
              role: true,
            },
          },
        },
      },
    },
  });

  return comments.map((c) => ({
    id: c.id,
    content: c.content,
    createdAt: c.createdAt.toISOString(),
    user: {
      id: c.User.id,
      name: c.User.name || c.User.email.split("@")[0] || "User",
      image: c.User.image,
      role: c.User.role,
    },
    replies: c.replies.map((r) => ({
      id: r.id,
      content: r.content,
      createdAt: r.createdAt.toISOString(),
      user: {
        id: r.User.id,
        name: r.User.name || r.User.email.split("@")[0] || "User",
        image: r.User.image,
        role: r.User.role,
      },
    })),
  }));
}

export type LessonCommentItem = Awaited<
  ReturnType<typeof getLessonComments>
>[number];
