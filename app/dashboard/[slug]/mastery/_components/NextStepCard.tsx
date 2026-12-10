import { CourseMasteryMapData } from "@/app/data/quiz/get-student-quiz-data";
import { buttonVariants } from "@/components/ui/button";
import { Card, CardContent } from "@/components/ui/card";
import { cn } from "@/lib/utils";
import { Award, BookOpen, Compass, PartyPopper, Play, RotateCcw, Target } from "lucide-react";
import Link from "next/link";

// 2026-12-10: Single "what should I do next" call-to-action for the Mastery
// page. Replaces the verbose recommendation banner (no long reason text).

interface NextStepCardProps {
  slug: string;
  recommendation: CourseMasteryMapData["recommendation"];
}

const STEP_COPY = {
  remediation: { label: "Review needed", cta: "Retry quiz", Icon: RotateCcw },
  continue: { label: "Up next", cta: "Start", Icon: Compass },
  chapter_final: { label: "Chapter final", cta: "Start", Icon: Award },
  reinforce: { label: "Optional practice", cta: "Practice", Icon: Target },
} as const;

export function NextStepCard({ slug, recommendation }: NextStepCardProps) {
  if (recommendation.type === "completed" || !recommendation.quizId) {
    return (
      <Card className="py-0 border-emerald-500/40 bg-emerald-500/5">
        <CardContent className="p-4 flex items-center gap-3">
          <div className="flex size-9 shrink-0 items-center justify-center rounded-lg bg-emerald-500/15 text-emerald-600 dark:text-emerald-400">
            <PartyPopper className="size-4" />
          </div>
          <div>
            <p className="font-semibold text-sm">All quizzes mastered</p>
            <p className="text-xs text-muted-foreground">
              Great work — you can still retry any quiz to practice.
            </p>
          </div>
        </CardContent>
      </Card>
    );
  }

  const isRemediation = recommendation.type === "remediation";
  const { label, cta, Icon } = STEP_COPY[recommendation.type];

  return (
    <Card
      className={cn(
        "py-0",
        isRemediation
          ? "border-amber-500/40 bg-amber-500/5"
          : "border-primary/40 bg-primary/5"
      )}
    >
      <CardContent className="p-4 flex flex-wrap items-center justify-between gap-3">
        <div className="flex items-center gap-3 min-w-0">
          <div
            className={cn(
              "flex size-9 shrink-0 items-center justify-center rounded-lg",
              isRemediation
                ? "bg-amber-500/15 text-amber-600 dark:text-amber-400"
                : "bg-primary/15 text-primary"
            )}
          >
            <Icon className="size-4" />
          </div>
          <div className="min-w-0">
            <p className="text-xs font-medium text-muted-foreground">{label}</p>
            <p className="font-semibold text-sm truncate">
              {recommendation.quizTitle}
            </p>
          </div>
        </div>

        <div className="flex items-center gap-2 shrink-0">
          {isRemediation && recommendation.lessonId && (
            <Link
              href={`/dashboard/${slug}/${recommendation.lessonId}`}
              className={buttonVariants({ size: "sm", variant: "outline" })}
            >
              <BookOpen className="size-3.5 mr-1.5" />
              Review lesson
            </Link>
          )}
          <Link
            href={`/dashboard/${slug}/quiz/${recommendation.quizId}`}
            className={buttonVariants({ size: "sm" })}
          >
            <Play className="size-3.5 mr-1.5" />
            {cta}
          </Link>
        </div>
      </CardContent>
    </Card>
  );
}
