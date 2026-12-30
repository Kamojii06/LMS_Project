"use client";

import { CourseSidebarDataType } from "@/app/data/course/get-course-sidebar-data";
import { Button, buttonVariants } from "@/components/ui/button";
import {
  Collapsible,
  CollapsibleContent,
  CollapsibleTrigger,
} from "@/components/ui/collapsible";
import { Progress } from "@/components/ui/progress";
import { useCourseProgress } from "@/hooks/use-course-progress";
import { cn } from "@/lib/utils";
import {
  Award,
  Check,
  ChevronDown,
  Lock,
  MapIcon,
  PanelLeftClose,
  Play,
} from "lucide-react";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { LessonItem } from "./LessonItem";

interface iAppProps {
  course: CourseSidebarDataType["course"];
  onCollapse?: () => void;
}

export function CourseSidebar({ course, onCollapse }: iAppProps) {
  const pathname = usePathname();
  const currentSegment = pathname.split("/").pop();
  const isMasteryActive = pathname.endsWith(`/dashboard/${course.slug}/mastery`);

  const { completedLessons, totalLessons, progressPercentage } =
    useCourseProgress({ courseData: course });

  let totalQuizzes = 0;
  let masteredQuizzes = 0;
  for (const ch of course.chapter) {
    for (const l of ch.lessons) {
      totalQuizzes += l.quizzes.length;
      masteredQuizzes += l.quizzes.filter((q) =>
        q.masteries.some((m) => m.hardPassed)
      ).length;
    }
    if (ch.chapterQuiz) {
      totalQuizzes += 1;
      if (ch.chapterQuiz.completed) {
        masteredQuizzes += 1;
      }
    }
  }

  return (
    <div className="flex flex-col h-full lg:pr-4">
      <div className="pb-4 border-b border-border space-y-4">
        <div className="flex items-center gap-3">
          <div className="size-10 rounded-lg bg-primary/10 flex items-center justify-center shrink-0">
            <Play className="size-5 text-primary" />
          </div>

          <div className="flex-1 min-w-0">
            <h1 className="font-semibold text-base leading-tight truncate">
              {course.title}
            </h1>
            <p className="text-xs text-muted-foreground mt-1 truncate">
              {course.category}
            </p>
          </div>

          {onCollapse && (
            <Button
              type="button"
              variant="ghost"
              size="icon-sm"
              onClick={onCollapse}
              title="Ẩn sidebar (Ctrl+B)"
              className="hidden lg:inline-flex shrink-0 text-muted-foreground hover:text-foreground"
            >
              <PanelLeftClose className="size-4" />
            </Button>
          )}
        </div>

        <div className="space-y-2">
          <div className="flex justify-between text-xs">
            <span className="text-muted-foreground">Lesson Progress</span>
            <span className="font-medium">
              {completedLessons}/{totalLessons} lessons
            </span>
          </div>
          <Progress value={progressPercentage} className="h-1.5" />
          <p className="text-xs text-muted-foreground">
            {progressPercentage}% complete
          </p>
        </div>

        <Link
          href={`/dashboard/${course.slug}/mastery`}
          className={buttonVariants({
            variant: isMasteryActive ? "default" : "secondary",
            className: cn(
              "w-full justify-between h-auto py-2 px-3",
              !isMasteryActive && "border border-border"
            ),
          })}
        >
          <span className="flex items-center gap-2 text-xs font-medium">
            <MapIcon className="size-4" />
            Mastery Map
          </span>
          <span className="text-[11px] text-muted-foreground">
            {masteredQuizzes}/{totalQuizzes}
          </span>
        </Link>
      </div>

      <div className="py-4 space-y-3">
        {course.chapter.map((chapter, index) => {
          const hasActiveLesson = chapter.lessons.some(
            (l) => l.id === currentSegment
          );
          const isChapterQuizActive =
            Boolean(chapter.chapterQuiz) &&
            pathname.includes(`/quiz/${chapter.chapterQuiz?.id}`);

          const hasLeadingLabel =
            /^(?:第[0-9０-９一二三四五六七八九十]+課|Chapter\s+\d+|Chương\s+\d+)/i.test(
              chapter.title.trim()
            );
          const displayChapterTitle = hasLeadingLabel
            ? chapter.title
            : `${chapter.position}: ${chapter.title}`;

          return (
            <Collapsible
              key={chapter.id}
              defaultOpen={
                (index === 0 && !chapter.isLocked) ||
                hasActiveLesson ||
                isChapterQuizActive
              }
            >
              <CollapsibleTrigger
                render={
                  <Button
                    variant="outline"
                    className={cn(
                      "group w-full p-3 h-auto flex items-center gap-2",
                      chapter.isLocked && "opacity-75 bg-muted/30"
                    )}
                  />
                }
              >
                <div className="shrink-0">
                  {chapter.isLocked ? (
                    <Lock className="size-4 text-muted-foreground" />
                  ) : (
                    <ChevronDown className="size-4 text-primary transition-transform duration-200 group-data-[state=closed]:-rotate-90 group-aria-[expanded=false]:-rotate-90" />
                  )}
                </div>
                <div className="flex-1 text-left min-w-0">
                  <p className="font-semibold text-sm truncate text-foreground">
                    {displayChapterTitle}
                  </p>
                  <p className="text-[10px] text-muted-foreground font-medium truncate">
                    {chapter.lessons.length}{" "}
                    {chapter.lessons.length === 1 ? "lesson" : "lessons"}
                    {chapter.isLocked ? " • Locked" : ""}
                  </p>
                </div>
              </CollapsibleTrigger>
              <CollapsibleContent className="mt-3 pl-4 border-l-2 space-y-2.5">
                {chapter.lessons.map((lesson) => {
                  const masteredInLesson = lesson.quizzes.filter((q) =>
                    q.masteries.some((m) => m.hardPassed)
                  ).length;

                  return (
                    <LessonItem
                      key={lesson.id}
                      lesson={lesson}
                      slug={course.slug}
                      isActive={currentSegment === lesson.id}
                      locked={chapter.isLocked}
                      completed={
                        lesson.lessonProgress.find(
                          (progress) => progress.lessonId === lesson.id
                        )?.completed || false
                      }
                      quizCount={lesson.quizzes.length}
                      masteredQuizCount={masteredInLesson}
                    />
                  );
                })}

                {chapter.chapterQuiz && (
                  <Link
                    href={`/dashboard/${course.slug}/quiz/${chapter.chapterQuiz.id}`}
                    className={buttonVariants({
                      variant: chapter.chapterQuiz.completed
                        ? "secondary"
                        : "outline",
                      className: cn(
                        "w-full p-2.5 h-auto justify-start transition-all border-dashed",
                        !chapter.chapterQuiz.unlocked &&
                          "opacity-65 bg-muted/30",
                        chapter.chapterQuiz.completed &&
                          "border-solid bg-green-100 dark:bg-green-900/30 border-green-300 dark:border-green-700 hover:bg-green-200 dark:hover:bg-green-900/50 text-green-800 dark:text-green-200",
                        isChapterQuizActive &&
                          !chapter.chapterQuiz.completed &&
                          "border-solid bg-primary/10 dark:bg-primary/20 border-primary/50 text-foreground"
                      ),
                    })}
                  >
                    <div className="flex items-center gap-2.5 w-full min-w-0">
                      <div className="shrink-0">
                        {chapter.chapterQuiz.completed ? (
                          <div className="size-5 rounded-full bg-green-600 dark:bg-green-500 flex items-center justify-center">
                            <Check className="size-3 text-white" />
                          </div>
                        ) : !chapter.chapterQuiz.unlocked ? (
                          <div className="size-5 rounded-full border bg-muted flex items-center justify-center">
                            <Lock className="size-2.5 text-muted-foreground" />
                          </div>
                        ) : (
                          <div className="size-5 rounded-full border border-primary/60 bg-primary/10 flex items-center justify-center">
                            <Award className="size-3 text-primary" />
                          </div>
                        )}
                      </div>

                      <div className="flex-1 text-left min-w-0">
                        <p
                          className={cn(
                            "text-xs font-medium truncate",
                            chapter.chapterQuiz.completed
                              ? "text-green-800 dark:text-green-200"
                              : isChapterQuizActive
                              ? "text-primary font-semibold"
                              : "text-foreground"
                          )}
                        >
                          {chapter.chapterQuiz.title}
                        </p>
                        {(chapter.chapterQuiz.completed ||
                          !chapter.chapterQuiz.unlocked) && (
                          <p className="text-[10px] text-muted-foreground truncate mt-0.5">
                            {chapter.chapterQuiz.completed
                              ? "Completed"
                              : "Locked"}
                          </p>
                        )}
                      </div>
                    </div>
                  </Link>
                )}
              </CollapsibleContent>
            </Collapsible>
          );
        })}
      </div>
    </div>
  );
}
