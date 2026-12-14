import "server-only";

import { prisma } from "@/lib/db";

export interface LessonCommentItem {
  id: string;
  content: string;
  createdAt: string;
  user: {
    id: string;
    name: string;
    image: string | null;
    role: string | null;
  };
  replies: LessonCommentItem[];
}

export async function getLessonComments(
  lessonId: string
): Promise<LessonCommentItem[]> {
  const rows = await prisma.lessonComment.findMany({
    where: {
      lessonId,
      isHidden: false,
    },
    orderBy: { createdAt: "asc" },
    select: {
      id: true,
      content: true,
      parentId: true,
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
  });

  const nodeMap = new Map<string, LessonCommentItem>();
  for (const row of rows) {
    nodeMap.set(row.id, {
      id: row.id,
      content: row.content,
      createdAt: row.createdAt.toISOString(),
      user: {
        id: row.User.id,
        name: row.User.name || row.User.email.split("@")[0] || "User",
        image: row.User.image,
        role: row.User.role,
      },
      replies: [],
    });
  }

  const roots: LessonCommentItem[] = [];
  for (const row of rows) {
    const node = nodeMap.get(row.id);
    if (!node) continue;
    if (row.parentId && nodeMap.has(row.parentId)) {
      nodeMap.get(row.parentId)!.replies.push(node);
    } else if (!row.parentId) {
      roots.push(node);
    }
  }

  // Keep newest top-level discussions at top while keeping replies chronological
  return roots.reverse();
}
