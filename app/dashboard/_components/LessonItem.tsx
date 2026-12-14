import { buttonVariants } from "@/components/ui/button";
import { cn } from "@/lib/utils";
import { Check, HelpCircle, Lock, Play } from "lucide-react";
import Link from "next/link";

interface iAppProps {
  lesson: {
    id: string;
    title: string;
    position: number;
    description?: string | null;
  };
  slug: string;
  isActive?: boolean;
  completed: boolean;
  locked?: boolean;
  quizCount?: number;
  masteredQuizCount?: number;
}

export function LessonItem({
  lesson,
  slug,
  isActive,
  completed,
  locked = false,
  quizCount = 0,
  masteredQuizCount = 0,
}: iAppProps) {
  const allQuizzesMastered = quizCount > 0 && masteredQuizCount === quizCount;

  return (
    <Link
      href={`/dashboard/${slug}/${lesson.id}`}
      className={buttonVariants({
        variant: completed ? "secondary" : "outline",
        className: cn(
          "w-full p-2.5 h-auto justify-start transition-all",
          locked && "opacity-65 bg-muted/30",
          completed &&
            !locked &&
            "bg-green-100 dark:bg-green-900/30 border-green-300 dark:border-green-700 hover:bg-green-200 dark:hover:bg-green-900/50 text-green-800 dark:text-green-200",
          isActive &&
            !completed &&
            "bg-primary/10 dark:bg-primary/20 border-primary/50 hover:bg-primary/20 dark:hover:bg-primary/30 text-foreground"
        ),
      })}
    >
      <div className="flex items-center gap-2.5 w-full min-w-0">
        <div className="shrink-0">
          {locked ? (
            <div className="size-5 rounded-full border bg-muted flex items-center justify-center">
              <Lock className="size-2.5 text-muted-foreground" />
            </div>
          ) : completed ? (
            <div className="size-5 rounded-full bg-green-600 dark:bg-green-500 flex items-center justify-center">
              <Check className="size-3 text-white" />
            </div>
          ) : (
            <div
              className={cn(
                "size-5 rounded-full border-2 bg-background flex justify-center items-center",
                isActive
                  ? "border-primary bg-primary/10 dark:bg-primary/20"
                  : "border-muted-foreground/60"
              )}
            >
              <Play
                className={cn(
                  "size-2.5 fill-current",
                  isActive ? "text-primary" : "text-muted-foreground"
                )}
              />
            </div>
          )}
        </div>

        <div className="flex-1 text-left min-w-0">
          <p
            className={cn(
              "text-xs font-medium truncate",
              completed
                ? "text-green-800 dark:text-green-200"
                : isActive
                ? "text-primary font-semibold"
                : "text-foreground"
            )}
          >
            {lesson.position}. {lesson.title}
          </p>

          <div className="flex items-center gap-2 mt-0.5">
            {completed && (
              <span className="text-[10px] text-green-700 dark:text-green-300 font-medium">
                Completed
              </span>
            )}

            {isActive && !completed && (
              <span className="text-[10px] text-primary font-medium">
                Currently Watching
              </span>
            )}

            {quizCount > 0 && (
              <span
                className={cn(
                  "inline-flex items-center gap-0.5 text-[10px] font-medium",
                  allQuizzesMastered
                    ? "text-emerald-600 dark:text-emerald-400"
                    : "text-muted-foreground"
                )}
              >
                <HelpCircle className="size-2.5" />
                {masteredQuizCount}/{quizCount} Quiz
              </span>
            )}
          </div>
        </div>
      </div>
    </Link>
  );
}
