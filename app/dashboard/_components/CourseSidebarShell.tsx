"use client";

import { CourseSidebarDataType } from "@/app/data/course/get-course-sidebar-data";
import { Button } from "@/components/ui/button";
import {
  Sheet,
  SheetContent,
  SheetHeader,
  SheetTitle,
} from "@/components/ui/sheet";
import { useCourseProgress } from "@/hooks/use-course-progress";
import { cn } from "@/lib/utils";
import { PanelLeftClose, PanelLeftOpen } from "lucide-react";
import { usePathname } from "next/navigation";
import { ReactNode, useEffect, useState } from "react";
import { CourseSidebar } from "./CourseSidebar";

interface CourseSidebarShellProps {
  course: CourseSidebarDataType["course"];
  children: ReactNode;
}

export function CourseSidebarShell({
  course,
  children,
}: CourseSidebarShellProps) {
  const pathname = usePathname();
  const [desktopOpen, setDesktopOpen] = useState(true);
  const [mobileOpen, setMobileOpen] = useState(false);

  const { completedLessons, totalLessons, progressPercentage } =
    useCourseProgress({ courseData: course });

  useEffect(() => {
    setMobileOpen(false);
  }, [pathname]);

  useEffect(() => {
    function handleKeyDown(e: KeyboardEvent) {
      if (!(e.ctrlKey || e.metaKey) || e.key.toLowerCase() !== "b") return;
      const target = e.target as HTMLElement | null;
      if (
        target &&
        (target.tagName === "INPUT" ||
          target.tagName === "TEXTAREA" ||
          target.tagName === "SELECT" ||
          target.isContentEditable)
      ) {
        return;
      }
      if (window.innerWidth >= 1024) {
        e.preventDefault();
        setDesktopOpen((v) => !v);
      }
    }

    window.addEventListener("keydown", handleKeyDown);
    return () => window.removeEventListener("keydown", handleKeyDown);
  }, []);

  return (
    <div className="flex flex-1 min-w-0">
      {/* Desktop collapsible sticky sidebar (open by default) */}
      <aside
        aria-label="Mục lục khóa học"
        className={cn(
          "hidden lg:block shrink-0 transition-[width,opacity,padding] duration-200 ease-out",
          desktopOpen
            ? "w-80 opacity-100 border-r border-border pr-4 mr-6"
            : "w-0 opacity-0 pointer-events-none overflow-hidden border-r-0 pr-0 mr-0"
        )}
      >
        <div className="sticky top-20 max-h-[calc(100vh-6rem)] overflow-y-auto w-[19rem] pr-1">
          <CourseSidebar
            course={course}
            onCollapse={() => setDesktopOpen(false)}
          />
        </div>
      </aside>

      {/* Mobile slide-out Sheet */}
      <Sheet open={mobileOpen} onOpenChange={setMobileOpen}>
        <SheetContent
          side="left"
          className="w-[86vw] max-w-80 p-4 overflow-y-auto"
          showCloseButton={true}
        >
          <SheetHeader className="sr-only">
            <SheetTitle>Mục lục khóa học</SheetTitle>
          </SheetHeader>
          <div className="pt-4">
            <CourseSidebar course={course} />
          </div>
        </SheetContent>
      </Sheet>

      {/* Main Content */}
      <div className="flex-1 min-w-0 flex flex-col">
        <div className="mb-4 flex items-center justify-between gap-2 pb-3 border-b border-border/60">
          <div className="flex items-center gap-2 min-w-0">
            <Button
              type="button"
              variant="outline"
              size="sm"
              onClick={() => setDesktopOpen((v) => !v)}
              title="Bật/tắt thanh mục lục (Ctrl+B)"
              className="hidden lg:inline-flex h-8 gap-1.5 text-xs"
            >
              {desktopOpen ? (
                <>
                  <PanelLeftClose className="size-4" />
                  Ẩn mục lục
                </>
              ) : (
                <>
                  <PanelLeftOpen className="size-4" />
                  Mở mục lục
                </>
              )}
            </Button>

            <Button
              type="button"
              variant="outline"
              size="sm"
              onClick={() => setMobileOpen(true)}
              className="inline-flex lg:hidden h-8 gap-1.5 text-xs"
            >
              <PanelLeftOpen className="size-4" />
              Mục lục khóa học
            </Button>
          </div>

          <div
            className={cn(
              "text-xs text-muted-foreground tabular-nums truncate",
              desktopOpen ? "lg:hidden" : "lg:block"
            )}
          >
            {completedLessons}/{totalLessons} lessons · {progressPercentage}%
          </div>
        </div>

        <div className="flex-1 min-w-0">{children}</div>
      </div>
    </div>
  );
}
