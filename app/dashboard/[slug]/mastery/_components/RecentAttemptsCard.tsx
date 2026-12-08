"use client";

import { CourseMasteryMapData } from "@/app/data/quiz/get-student-quiz-data";
import { Button, buttonVariants } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import {
  Collapsible,
  CollapsibleContent,
  CollapsibleTrigger,
} from "@/components/ui/collapsible";
import { cn } from "@/lib/utils";
import { ChevronDown, ChevronRight } from "lucide-react";
import Link from "next/link";
import { useState } from "react";

interface RecentAttemptsCardProps {
  slug: string;
  recentAttempts: CourseMasteryMapData["recentAttempts"];
}

export function RecentAttemptsCard({
  slug,
  recentAttempts,
}: RecentAttemptsCardProps) {
  const [open, setOpen] = useState(recentAttempts.length <= 5);

  if (recentAttempts.length === 0) {
    return null;
  }

  return (
    <Collapsible open={open} onOpenChange={setOpen}>
      <Card className="py-0 gap-0 overflow-hidden">
        <CardHeader
          className={cn(
            "py-3.5 flex flex-row items-center justify-between gap-2",
            open && "border-b"
          )}
        >
          <button
            type="button"
            onClick={() => setOpen((prev) => !prev)}
            className="flex items-center gap-2 text-left cursor-pointer"
          >
            <CardTitle className="text-base">
              Recent Attempts ({recentAttempts.length})
            </CardTitle>
          </button>

          <CollapsibleTrigger
            render={
              <Button
                type="button"
                variant="ghost"
                size="icon-sm"
                aria-label={open ? "Collapse" : "Expand"}
              />
            }
          >
            {open ? (
              <ChevronDown className="size-4" />
            ) : (
              <ChevronRight className="size-4" />
            )}
          </CollapsibleTrigger>
        </CardHeader>

        <CollapsibleContent>
          <CardContent className="p-4">
            <div className="overflow-x-auto rounded-lg border">
              <table className="w-full text-left text-xs">
                <thead className="bg-muted/50 text-muted-foreground border-b">
                  <tr>
                    <th className="px-4 py-2.5 font-medium">Quiz</th>
                    <th className="px-4 py-2.5 font-medium">Score</th>
                    <th className="px-4 py-2.5 font-medium">Status</th>
                    <th className="px-4 py-2.5 font-medium">Date</th>
                    <th className="px-4 py-2.5 font-medium text-right"></th>
                  </tr>
                </thead>
                <tbody className="divide-y">
                  {recentAttempts.map((att) => (
                    <tr key={att.id} className="hover:bg-muted/20">
                      <td className="px-4 py-2.5 font-medium">
                        <Link
                          href={`/dashboard/${slug}/quiz/${att.quizId}`}
                          className="hover:underline hover:text-primary"
                        >
                          {att.quizTitle}
                        </Link>
                      </td>
                      <td className="px-4 py-2.5 font-semibold">
                        {att.correctCount}/{att.totalQuestions}
                      </td>
                      <td className="px-4 py-2.5">
                        {att.passed ? (
                          <span className="text-emerald-600 dark:text-emerald-400 font-medium">
                            Passed
                          </span>
                        ) : (
                          <span className="text-muted-foreground">
                            Try Again
                          </span>
                        )}
                      </td>
                      <td
                        suppressHydrationWarning
                        className="px-4 py-2.5 text-muted-foreground"
                      >
                        {new Date(att.createdAt).toLocaleDateString("en-US", {
                          month: "short",
                          day: "numeric",
                          hour: "2-digit",
                          minute: "2-digit",
                        })}
                      </td>
                      <td className="px-4 py-2.5 text-right">
                        <Link
                          href={`/dashboard/${slug}/attempts/${att.id}`}
                          className={buttonVariants({
                            variant: "outline",
                            size: "xs",
                          })}
                        >
                          Review
                        </Link>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </CardContent>
        </CollapsibleContent>
      </Card>
    </Collapsible>
  );
}
