import {
  CourseMasteryMapData,
  getCourseMasteryMapData,
} from "@/app/data/quiz/get-student-quiz-data";
import { Card } from "@/components/ui/card";
import { Progress } from "@/components/ui/progress";
import { MapIcon } from "lucide-react";
import { ChapterPathSection } from "./_components/ChapterPathSection";
import { NextStepCard } from "./_components/NextStepCard";
import { RecentAttemptsCard } from "./_components/RecentAttemptsCard";

// 2026-12-10: Refined Mastery page — overall progress, one "next step" CTA,
// a chapter-by-chapter path (only the active chapter expanded) and a
// collapsed list of recent attempts. The learner-profile simulator and the
// tiered card grid were removed to keep the page simple for students.

type Params = Promise<{ slug: string }>;
type MasteryQuiz = CourseMasteryMapData["quizzes"][number];

interface ChapterGroup {
  id: string;
  title: string;
  quizzes: MasteryQuiz[];
}

// Quizzes already arrive ordered chapter → lessons → chapter final quiz,
// so grouping by chapterId while preserving insertion order is enough.
function groupByChapter(quizzes: MasteryQuiz[]): ChapterGroup[] {
  const groups = new Map<string, ChapterGroup>();
  for (const quiz of quizzes) {
    const group = groups.get(quiz.chapterId);
    if (group) {
      group.quizzes.push(quiz);
    } else {
      groups.set(quiz.chapterId, {
        id: quiz.chapterId,
        title: quiz.chapterTitle,
        quizzes: [quiz],
      });
    }
  }
  return Array.from(groups.values());
}

// The chapter to expand by default: the one holding the recommended quiz,
// otherwise the first chapter that is unlocked but not yet complete.
function findActiveChapterId(
  chapters: ChapterGroup[],
  recommendedQuizId: string | null
): string | null {
  if (recommendedQuizId) {
    const match = chapters.find((ch) =>
      ch.quizzes.some((q) => q.id === recommendedQuizId)
    );
    if (match) return match.id;
  }
  const inProgress = chapters.find(
    (ch) =>
      ch.quizzes.some((q) => q.unlocked) &&
      !ch.quizzes.every((q) => q.hardPassed)
  );
  return inProgress?.id ?? null;
}

export default async function CourseMasteryMapPage({
  params,
}: {
  params: Params;
}) {
  const { slug } = await params;
  const { course, quizzes, recommendation, stats, recentAttempts } =
    await getCourseMasteryMapData(slug);

  const chapters = groupByChapter(quizzes);
  const activeChapterId = findActiveChapterId(
    chapters,
    recommendation.quizId
  );
  const overallPercent = Math.round(
    (stats.masteredCount / Math.max(1, stats.totalQuizzes)) * 100
  );

  return (
    <div className="mx-auto max-w-3xl space-y-6 pb-12">
      <div className="space-y-3">
        <div>
          <h1 className="text-2xl font-bold tracking-tight">Mastery Map</h1>
          <p className="text-sm text-muted-foreground">{course.title}</p>
        </div>

        {quizzes.length > 0 && (
          <div className="flex items-center gap-3">
            <Progress
              value={overallPercent}
              aria-label="Course mastery progress"
              className="flex-1 [&_[data-slot=progress-track]]:h-2"
            />
            <span className="text-sm text-muted-foreground tabular-nums shrink-0">
              {stats.masteredCount}/{stats.totalQuizzes} mastered
            </span>
          </div>
        )}
      </div>

      {quizzes.length === 0 ? (
        <Card className="p-8 text-center space-y-2">
          <MapIcon className="size-8 mx-auto text-muted-foreground" />
          <p className="font-medium text-sm">No quizzes yet</p>
        </Card>
      ) : (
        <>
          <NextStepCard slug={slug} recommendation={recommendation} />

          <div className="space-y-3">
            {chapters.map((chapter, idx) => (
              <ChapterPathSection
                key={chapter.id}
                slug={slug}
                chapterNumber={idx + 1}
                chapterTitle={chapter.title}
                quizzes={chapter.quizzes}
                recommendedQuizId={recommendation.quizId}
                defaultOpen={chapter.id === activeChapterId}
              />
            ))}
          </div>
        </>
      )}

      <RecentAttemptsCard slug={slug} recentAttempts={recentAttempts} />
    </div>
  );
}
