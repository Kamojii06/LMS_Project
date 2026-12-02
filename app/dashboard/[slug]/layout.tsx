import { ReactNode } from "react";
import { CourseSidebar } from "../_components/CourseSidebar";
import { getCourseSidebarData } from "@/app/data/course/get-course-sidebar-data";

interface iAppProps {
  params: Promise<{ slug: string }>;
  children: ReactNode;
}

export default async function CourseLayout({ children, params }: iAppProps) {
  const { slug } = await params;
  const course = await getCourseSidebarData(slug);

  return (
    <div className="flex flex-col lg:flex-row flex-1 gap-6">
      <div className="w-full lg:w-80 lg:border-r border-border shrink-0">
        <CourseSidebar course={course.course} />
      </div>

      <div className="flex-1 min-w-0">{children}</div>
    </div>
  );
}
