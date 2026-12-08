"use client";

import { CourseMasteryMapData } from "@/app/data/quiz/get-student-quiz-data";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { cn } from "@/lib/utils";
import {
  Activity,
  Award,
  CheckCircle2,
  ChevronDown,
  ChevronRight,
  RotateCcw,
  TrendingUp,
} from "lucide-react";
import { useState } from "react";

interface LearnerProfileSimulatorProps {
  simulation: CourseMasteryMapData["simulation"];
}

type ViewTab = "struggling" | "advanced" | "comparison";

export function LearnerProfileSimulator({
  simulation,
}: LearnerProfileSimulatorProps) {
  const [open, setOpen] = useState(false);
  const [activeTab, setActiveTab] = useState<ViewTab>("struggling");

  const { baseline, struggling, advanced } = simulation.profiles;
  const allProfiles = [baseline, struggling, advanced];
  const selectedProfile =
    activeTab === "advanced" ? advanced : struggling;

  return (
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
          <Activity className="size-4 text-primary shrink-0" />
          <CardTitle className="text-base">
            Adaptive Path Comparison (Profile A vs Profile B)
          </CardTitle>
          {simulation.isFallbackDemo && (
            <Badge variant="secondary" className="text-[10px]">
              Sample Curriculum
            </Badge>
          )}
        </button>

        <Button
          type="button"
          variant="ghost"
          size="icon-sm"
          onClick={() => setOpen((prev) => !prev)}
          aria-label={open ? "Collapse" : "Expand"}
        >
          {open ? (
            <ChevronDown className="size-4" />
          ) : (
            <ChevronRight className="size-4" />
          )}
        </Button>
      </CardHeader>

      {open && (
        <CardContent className="p-4 space-y-5">
          <div className="flex flex-wrap items-center gap-2">
            <Button
              type="button"
              size="sm"
              variant={activeTab === "struggling" ? "default" : "outline"}
              onClick={() => setActiveTab("struggling")}
            >
              Profile A: Developing
            </Button>
            <Button
              type="button"
              size="sm"
              variant={activeTab === "advanced" ? "default" : "outline"}
              onClick={() => setActiveTab("advanced")}
            >
              Profile B: High-Mastery
            </Button>
            <Button
              type="button"
              size="sm"
              variant={activeTab === "comparison" ? "default" : "outline"}
              onClick={() => setActiveTab("comparison")}
            >
              vs Static Baseline
            </Button>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-3 gap-3">
            {allProfiles.map((profile) => {
              const totalQ = Math.max(1, profile.summary.totalQuestions);
              const easyPct = Math.round(
                (profile.summary.easyQuestions / totalQ) * 100
              );
              const medPct = Math.round(
                (profile.summary.mediumQuestions / totalQ) * 100
              );
              const hardPct = Math.max(0, 100 - easyPct - medPct);

              const isHighlighted =
                (activeTab === "struggling" && profile.key === "struggling") ||
                (activeTab === "advanced" && profile.key === "advanced") ||
                activeTab === "comparison";

              return (
                <div
                  key={profile.key}
                  className={cn(
                    "rounded-lg border p-3.5 space-y-2.5",
                    isHighlighted && "border-primary/40 bg-primary/5"
                  )}
                >
                  <div className="flex items-center justify-between gap-2">
                    <span className="text-xs font-semibold">
                      {profile.label}
                    </span>
                    <Badge variant="outline" className="text-[10px]">
                      {profile.summary.totalAttempts}{" "}
                      {profile.summary.totalAttempts === 1
                        ? "attempt"
                        : "attempts"}
                    </Badge>
                  </div>

                  <div className="space-y-1">
                    <div className="flex h-2 w-full overflow-hidden rounded-full bg-muted">
                      <div
                        className="bg-emerald-500"
                        style={{ width: `${easyPct}%` }}
                        title={`Easy ${easyPct}%`}
                      />
                      <div
                        className="bg-amber-500"
                        style={{ width: `${medPct}%` }}
                        title={`Medium ${medPct}%`}
                      />
                      <div
                        className="bg-rose-500"
                        style={{ width: `${hardPct}%` }}
                        title={`Hard ${hardPct}%`}
                      />
                    </div>
                    <div className="flex items-center justify-between text-[11px] text-muted-foreground">
                      <span>E: {easyPct}%</span>
                      <span>M: {medPct}%</span>
                      <span>H: {hardPct}%</span>
                    </div>
                  </div>

                  <div className="flex items-center justify-between text-[11px] pt-1 border-t">
                    <span className="text-muted-foreground">
                      {profile.key === "struggling"
                        ? "Remediation / Scaffolding"
                        : profile.key === "advanced"
                        ? "Fast-Tracked Nodes"
                        : "Adaptations"}
                    </span>
                    <span className="font-semibold">
                      {profile.key === "struggling"
                        ? profile.summary.remediationCount
                        : profile.key === "advanced"
                        ? profile.summary.fastTrackCount
                        : 0}
                    </span>
                  </div>
                </div>
              );
            })}
          </div>

          {activeTab === "comparison" ? (
            <div className="overflow-x-auto rounded-lg border">
              <table className="w-full text-left text-xs">
                <thead className="bg-muted/50 text-muted-foreground border-b">
                  <tr>
                    <th className="px-3.5 py-2.5 font-medium">Profile</th>
                    <th className="px-3.5 py-2.5 font-medium">Attempts</th>
                    <th className="px-3.5 py-2.5 font-medium">Questions</th>
                    <th className="px-3.5 py-2.5 font-medium">Easy</th>
                    <th className="px-3.5 py-2.5 font-medium">Medium</th>
                    <th className="px-3.5 py-2.5 font-medium">Hard %</th>
                    <th className="px-3.5 py-2.5 font-medium">Outcome</th>
                  </tr>
                </thead>
                <tbody className="divide-y">
                  {allProfiles.map((p) => (
                    <tr key={p.key} className="hover:bg-muted/20">
                      <td className="px-3.5 py-2.5 font-medium">{p.label}</td>
                      <td className="px-3.5 py-2.5">{p.summary.totalAttempts}</td>
                      <td className="px-3.5 py-2.5">
                        {p.summary.totalQuestions}
                      </td>
                      <td className="px-3.5 py-2.5">
                        {p.summary.easyQuestions}
                      </td>
                      <td className="px-3.5 py-2.5">
                        {p.summary.mediumQuestions}
                      </td>
                      <td className="px-3.5 py-2.5 font-semibold">
                        {p.summary.hardRatioPct}%
                      </td>
                      <td className="px-3.5 py-2.5 text-muted-foreground">
                        {p.key === "baseline"
                          ? "Static delivery (no adaptation)"
                          : p.key === "struggling"
                          ? `${p.summary.remediationCount} remediation steps -> mastered`
                          : `${p.summary.fastTrackCount} fast-tracks to Hard challenge`}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          ) : (
            <div className="space-y-2">
              {selectedProfile.steps.map((step) => (
                <div
                  key={`${selectedProfile.key}-${step.stepNumber}`}
                  className={cn(
                    "flex flex-wrap items-center justify-between gap-2 rounded-lg border px-3.5 py-2.5 text-xs",
                    step.passed
                      ? "border-emerald-500/30 bg-emerald-500/5"
                      : "border-amber-500/40 bg-amber-500/5"
                  )}
                >
                  <div className="flex items-center gap-2.5 min-w-0">
                    {step.passed ? (
                      step.action.startsWith("Fast-Tracked") ? (
                        <TrendingUp className="size-4 text-primary shrink-0" />
                      ) : (
                        <CheckCircle2 className="size-4 text-emerald-600 dark:text-emerald-400 shrink-0" />
                      )
                    ) : (
                      <RotateCcw className="size-4 text-amber-600 dark:text-amber-400 shrink-0" />
                    )}
                    <div className="min-w-0">
                      <div className="flex items-center gap-1.5 flex-wrap">
                        <span className="font-semibold truncate">
                          {step.stepNumber}. {step.quizTitle}
                        </span>
                        <span className="text-muted-foreground">
                          (Attempt #{step.attemptNumber})
                        </span>
                        {step.isChapterQuiz && (
                          <Award className="size-3.5 text-primary shrink-0" />
                        )}
                      </div>
                      <p className="text-[11px] text-muted-foreground">
                        Mix: {step.quotas.Easy}E / {step.quotas.Medium}M /{" "}
                        {step.quotas.Hard}H • Score: {step.simulatedScore}/10
                      </p>
                    </div>
                  </div>

                  <Badge
                    variant={step.passed ? "outline" : "secondary"}
                    className="text-[11px] shrink-0"
                  >
                    {step.action}
                  </Badge>
                </div>
              ))}
            </div>
          )}
        </CardContent>
      )}
    </Card>
  );
}
