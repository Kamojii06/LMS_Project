"use server";

import { requireUser } from "@/app/data/user/require-user";
import { prisma } from "@/lib/db";
import { DEMO_READ_ONLY_ERROR, isDemoUser } from "@/lib/demo-account";
import { ApiResponse } from "@/lib/types";
import { revalidatePath } from "next/cache";

export async function updateProfileAction(input: {
  name: string;
}): Promise<ApiResponse> {
  const user = await requireUser();
  if (isDemoUser(user)) {
    return DEMO_READ_ONLY_ERROR;
  }

  try {
    const cleanName = input.name.trim();
    if (cleanName.length < 2 || cleanName.length > 60) {
      return {
        status: "error",
        message: "Name must be 2 to 60 characters",
      };
    }

    await prisma.user.update({
      where: { id: user.id },
      data: { name: cleanName },
    });

    revalidatePath("/dashboard/profile");
    revalidatePath("/dashboard");
    return { status: "success", message: "Profile updated" };
  } catch {
    return { status: "error", message: "Failed to update profile" };
  }
}

export async function leaveCourseAction(input: {
  courseId: string;
}): Promise<ApiResponse> {
  const user = await requireUser();
  if (isDemoUser(user)) {
    return DEMO_READ_ONLY_ERROR;
  }

  try {
    const enrollment = await prisma.enrollment.findUnique({
      where: {
        userId_courseId: {
          userId: user.id,
          courseId: input.courseId,
        },
      },
      select: { id: true, status: true },
    });

    if (!enrollment || enrollment.status !== "Active") {
      return { status: "error", message: "Active enrollment not found" };
    }

    await prisma.enrollment.update({
      where: { id: enrollment.id },
      data: { status: "Cancel" },
    });

    revalidatePath("/dashboard");
    revalidatePath("/dashboard/profile");
    return { status: "success", message: "Left course" };
  } catch {
    return { status: "error", message: "Failed to leave course" };
  }
}
