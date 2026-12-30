import { ReactNode } from "react";
import { CourseSidebarShell } from "../_components/CourseSidebarShell";
import { getCourseSidebarData } from "@/app/data/course/get-course-sidebar-data";

interface iAppProps {
  params: Promise<{ slug: string }>;
  children: ReactNode;
}

export default async function CourseLayout({ children, params }: iAppProps) {
  const { slug } = await params;
  const course = await getCourseSidebarData(slug);

  return (
    <CourseSidebarShell course={course.course}>{children}</CourseSidebarShell>
  );
}
