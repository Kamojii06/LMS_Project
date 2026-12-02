"use client";

import { LessonContentType } from "@/app/data/course/get-lesson-content";
import { RenderDescription } from "@/components/rich-text-editor/RenderDescription";
import { Button } from "@/components/ui/button";
import { tryCatch } from "@/hooks/try-catch";
import { useConfetti } from "@/hooks/use-confetti";
import { useConstructUrl } from "@/hooks/use-construct-url";
import { CheckCircle, Lock } from "lucide-react";
import { useTransition } from "react";
import { toast } from "sonner";
import { markLessonComplete } from "../actions";

interface iAppProps {
  data: LessonContentType;
  canComplete?: boolean;
}

function VideoPlayer({
  thumbnailKey,
  videoKey,
}: {
  thumbnailKey: string;
  videoKey: string;
}) {
  const videoUrl = useConstructUrl(videoKey);
  const thumbnailUrl = useConstructUrl(thumbnailKey);

  return (
    <div className="aspect-video bg-black rounded-xl relative overflow-hidden border mb-4">
      <video
        src={videoUrl}
        className="w-full h-full object-contain"
        controls
        poster={thumbnailKey ? thumbnailUrl : undefined}
      >
        <source src={videoUrl} type="video/mp4" />
        <source src={videoUrl} type="video/webm" />
        <source src={videoUrl} type="video/ogg" />
      </video>
    </div>
  );
}

export function CourseContent({ data, canComplete = true }: iAppProps) {
  const [pending, startTransition] = useTransition();
  const { triggerConfetti } = useConfetti();

  const isCompleted = data.lessonProgress.some((p) => p.completed);
  const hasVideo = Boolean(data.videoKey && data.videoKey.trim().length > 0);

  function onSubmit() {
    if (!canComplete) return;

    startTransition(async () => {
      const { data: result, error } = await tryCatch(
        markLessonComplete(data.id, data.Chapter.Course.slug)
      );

      if (error || !result) {
        toast.error("Failed to update progress");
        return;
      }

      if (result.status === "success") {
        toast.success(result.message);
        triggerConfetti();
      } else if (result.status === "error") {
        toast.error(result.message);
      }
    });
  }

  return (
    <div className="flex flex-col bg-background">
      {hasVideo && (
        <VideoPlayer
          thumbnailKey={data.thumbnailKey ?? ""}
          videoKey={data.videoKey!}
        />
      )}

      <div className="pb-4 border-b flex items-center justify-between gap-4">
        <h1 className="text-2xl md:text-3xl font-bold tracking-tight text-foreground">
          {data.title}
        </h1>

        {isCompleted ? (
          <Button
            type="button"
            variant="outline"
            className="bg-green-500/10 text-green-600 dark:text-green-400 border-green-500/30 shrink-0"
          >
            <CheckCircle className="size-4 mr-2 text-green-500" />
            Completed
          </Button>
        ) : (
          <Button
            type="button"
            variant="outline"
            onClick={onSubmit}
            disabled={pending || !canComplete}
            title={!canComplete ? "Pass quiz to mark complete" : undefined}
            className="shrink-0"
          >
            {canComplete ? (
              <CheckCircle className="size-4 mr-2 text-green-500" />
            ) : (
              <Lock className="size-3.5 mr-2 text-muted-foreground" />
            )}
            Mark as Complete
          </Button>
        )}
      </div>

      {data.description && (
        <div className="pt-4">
          <RenderDescription json={data.description} />
        </div>
      )}
    </div>
  );
}
