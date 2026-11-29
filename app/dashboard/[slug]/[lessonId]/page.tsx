import { getCoursePlayData } from "@/app/data/course/get-enrolled-courses";
import { RenderDescription } from "@/components/rich-text-editor/RenderDescription";
import { Badge } from "@/components/ui/badge";
import { buttonVariants } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import {
  Collapsible,
  CollapsibleContent,
  CollapsibleTrigger,
} from "@/components/ui/collapsible";
import { Separator } from "@/components/ui/separator";
import { cn } from "@/lib/utils";
import {
  ArrowLeft,
  ArrowRight,
  ChevronDown,
  FileVideo,
  PlayCircle,
} from "lucide-react";
import Link from "next/link";
import { notFound } from "next/navigation";

type Params = Promise<{
  slug: string;
  lessonId: string;
}>;

export default async function DashboardLessonPlayerPage({
  params,
}: {
  params: Params;
}) {
  const { slug, lessonId } = await params;
  const course = await getCoursePlayData(slug);

  const allLessons = course.chapter.flatMap((ch) =>
    ch.lessons.map((l) => ({
      ...l,
      chapterId: ch.id,
      chapterTitle: ch.title,
    }))
  );

  const currentIndex = allLessons.findIndex((l) => l.id === lessonId);
  if (currentIndex === -1) {
    return notFound();
  }

  const currentLesson = allLessons[currentIndex];
  const prevLesson = currentIndex > 0 ? allLessons[currentIndex - 1] : null;
  const nextLesson =
    currentIndex < allLessons.length - 1 ? allLessons[currentIndex + 1] : null;

  const videoUrl = currentLesson.videoKey
    ? `/api/s3/view?key=${encodeURIComponent(currentLesson.videoKey)}`
    : null;
  const posterUrl = currentLesson.thumbnailKey
    ? `/api/s3/view?key=${encodeURIComponent(currentLesson.thumbnailKey)}`
    : null;

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div className="flex items-center gap-3">
          <Link
            href="/dashboard"
            className={buttonVariants({ variant: "outline", size: "sm" })}
          >
            <ArrowLeft className="size-4 mr-1" />
            Dashboard
          </Link>
          <div>
            <p className="text-xs text-muted-foreground">{course.title}</p>
            <h1 className="text-xl md:text-2xl font-bold">
              {currentLesson.title}
            </h1>
          </div>
        </div>

        <Badge variant="outline">
          Lesson {currentIndex + 1} of {allLessons.length}
        </Badge>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-3 gap-8">
        {/* Video & Lesson Description */}
        <div className="lg:col-span-2 space-y-6">
          <div className="overflow-hidden rounded-xl border bg-black aspect-video flex items-center justify-center">
            {videoUrl ? (
              <video
                key={currentLesson.id}
                src={videoUrl}
                poster={posterUrl ?? undefined}
                controls
                className="w-full h-full object-contain"
              />
            ) : (
              <div className="flex flex-col items-center justify-center text-center p-6 text-zinc-400">
                <FileVideo className="size-12 mb-3 opacity-60" />
                <p className="font-medium text-zinc-200">
                  No video uploaded for this lesson yet
                </p>
                <p className="text-xs mt-1">
                  Read the lesson notes below or proceed to the next lesson.
                </p>
              </div>
            )}
          </div>

          <div className="flex items-center justify-between gap-4">
            {prevLesson ? (
              <Link
                href={`/dashboard/${course.slug}/${prevLesson.id}`}
                className={buttonVariants({ variant: "outline" })}
              >
                <ArrowLeft className="size-4 mr-1" />
                Previous Lesson
              </Link>
            ) : (
              <div />
            )}

            {nextLesson ? (
              <Link
                href={`/dashboard/${course.slug}/${nextLesson.id}`}
                className={buttonVariants()}
              >
                Next Lesson
                <ArrowRight className="size-4 ml-1" />
              </Link>
            ) : (
              <div />
            )}
          </div>

          <Separator />

          <Card>
            <CardHeader>
              <CardTitle>Lesson Notes</CardTitle>
            </CardHeader>
            <CardContent>
              {currentLesson.description ? (
                <RenderDescription json={currentLesson.description} />
              ) : (
                <p className="text-sm text-muted-foreground">
                  No additional description provided for this lesson.
                </p>
              )}
            </CardContent>
          </Card>
        </div>

        {/* Course Curriculum Sidebar */}
        <div className="lg:col-span-1">
          <Card className="sticky top-20 py-0 overflow-hidden">
            <CardHeader className="border-b py-4">
              <CardTitle className="text-lg">Course Content</CardTitle>
            </CardHeader>
            <CardContent className="p-0 divide-y max-h-[70vh] overflow-y-auto">
              {course.chapter.map((chapter, chapterIdx) => (
                <Collapsible key={chapter.id} defaultOpen>
                  <CollapsibleTrigger className="w-full flex items-center justify-between p-4 text-left hover:bg-muted/50 transition-colors cursor-pointer">
                    <span className="font-medium text-sm">
                      {chapterIdx + 1}. {chapter.title}
                    </span>
                    <ChevronDown className="size-4 text-muted-foreground shrink-0" />
                  </CollapsibleTrigger>
                  <CollapsibleContent>
                    <div className="px-2 pb-2 space-y-1">
                      {chapter.lessons.map((lesson, lessonIdx) => {
                        const isActive = lesson.id === currentLesson.id;
                        return (
                          <Link
                            key={lesson.id}
                            href={`/dashboard/${course.slug}/${lesson.id}`}
                            className={cn(
                              "flex items-center gap-3 rounded-md px-3 py-2 text-sm transition-colors",
                              isActive
                                ? "bg-primary/10 text-primary font-medium"
                                : "text-muted-foreground hover:bg-accent hover:text-foreground"
                            )}
                          >
                            <PlayCircle className="size-4 shrink-0" />
                            <span className="truncate">
                              {lessonIdx + 1}. {lesson.title}
                            </span>
                          </Link>
                        );
                      })}
                    </div>
                  </CollapsibleContent>
                </Collapsible>
              ))}
            </CardContent>
          </Card>
        </div>
      </div>
    </div>
  );
}
