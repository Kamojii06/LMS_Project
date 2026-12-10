"use client";

import { CourseMasteryMapData } from "@/app/data/quiz/get-student-quiz-data";
import { Card } from "@/components/ui/card";
import {
  Collapsible,
  CollapsibleContent,
  CollapsibleTrigger,
} from "@/components/ui/collapsible";
import { cn } from "@/lib/utils";
import { ChevronDown, History } from "lucide-react";
import Link from "next/link";
import { useState } from "react";

// 2026-12-10: Simplified to a collapsed list of the 5 latest attempts
// (each row links to its review page) instead of a 25-row table.

interface RecentAttemptsCardProps {
  slug: string;
  recentAttempts: CourseMasteryMapData["recentAttempts"];
}

export function RecentAttemptsCard({
  slug,
  recentAttempts,
}: RecentAttemptsCardProps) {
  const [open, setOpen] = useState(false);

  if (recentAttempts.length === 0) {
    return null;
  }

  return (
    <Collapsible open={open} onOpenChange={setOpen}>
      <Card className="py-0 gap-0 overflow-hidden">
        <CollapsibleTrigger className="flex w-full items-center gap-2 px-4 py-3 text-left text-sm font-medium cursor-pointer hover:bg-muted/30">
          <History className="size-4 text-muted-foreground" />
          <span className="flex-1">Recent attempts</span>
          <ChevronDown
            className={cn(
              "size-4 text-muted-foreground transition-transform",
              !open && "-rotate-90"
            )}
          />
        </CollapsibleTrigger>

        <CollapsibleContent>
          <ul className="divide-y border-t">
            {recentAttempts.map((att) => (
              <li key={att.id}>
                <Link
                  href={`/dashboard/${slug}/attempts/${att.id}`}
                  className="flex items-center gap-3 px-4 py-2.5 text-xs hover:bg-muted/30"
                >
                  <span className="flex-1 truncate font-medium text-sm">
                    {att.quizTitle}
                  </span>
                  <span className="tabular-nums font-semibold">
                    {att.correctCount}/{att.totalQuestions}
                  </span>
                  <span
                    className={cn(
                      "w-16 text-right",
                      att.passed
                        ? "text-emerald-600 dark:text-emerald-400 font-medium"
                        : "text-muted-foreground"
                    )}
                  >
                    {att.passed ? "Passed" : "Try again"}
                  </span>
                  <span
                    suppressHydrationWarning
                    className="hidden sm:inline w-14 text-right text-muted-foreground"
                  >
                    {new Date(att.createdAt).toLocaleDateString("en-US", {
                      month: "short",
                      day: "numeric",
                    })}
                  </span>
                </Link>
              </li>
            ))}
          </ul>
        </CollapsibleContent>
      </Card>
    </Collapsible>
  );
}
