"use client";

import { LessonContentType } from "@/app/data/course/get-lesson-content";
import { RenderDescription } from "@/components/rich-text-editor/RenderDescription";
import { Button, buttonVariants } from "@/components/ui/button";
import { tryCatch } from "@/hooks/try-catch";
import { useConfetti } from "@/hooks/use-confetti";
import { useConstructUrl } from "@/hooks/use-construct-url";
import {
  buildAttachmentDownloadUrl,
  buildAttachmentViewUrl,
  formatFileSize,
  getAttachmentPreviewKind,
  LessonAttachment,
} from "@/lib/lesson-attachments";
import {
  CheckCircle,
  Download,
  ExternalLink,
  Eye,
  EyeOff,
  File,
  FileArchive,
  FileAudio,
  FileImage,
  FileText,
  Lock,
  Paperclip,
} from "lucide-react";
import { useState, useTransition } from "react";
import { toast } from "sonner";
import { markLessonComplete } from "../actions";

interface iAppProps {
  data: LessonContentType;
  canComplete?: boolean;
  isDemo?: boolean;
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

function renderLessonFileIcon(att: LessonAttachment) {
  const kind = getAttachmentPreviewKind(att);
  const lower = att.name.toLowerCase();
  if (kind === "audio") return <FileAudio className="size-4 text-primary shrink-0" />;
  if (kind === "image") return <FileImage className="size-4 text-primary shrink-0" />;
  if (kind === "pdf") return <FileText className="size-4 text-rose-500 shrink-0" />;
  if (/\.(zip|rar|7z)$/.test(lower)) {
    return <FileArchive className="size-4 text-amber-500 shrink-0" />;
  }
  if (/\.(doc|docx|ppt|pptx|xls|xlsx|txt|md|csv|rtf|odt|ods|odp)$/.test(lower)) {
    return <FileText className="size-4 text-muted-foreground shrink-0" />;
  }
  return <File className="size-4 text-muted-foreground shrink-0" />;
}

export function CourseContent({
  data,
  canComplete = true,
  isDemo = false,
}: iAppProps) {
  const [pending, startTransition] = useTransition();
  const [openPreviewIds, setOpenPreviewIds] = useState<Record<string, boolean>>(
    {}
  );
  const { triggerConfetti } = useConfetti();

  const isCompleted = data.lessonProgress.some((p) => p.completed);
  const hasVideo = Boolean(data.videoKey && data.videoKey.trim().length > 0);
  const attachments = data.attachments ?? [];

  function togglePreview(id: string) {
    setOpenPreviewIds((prev) => ({ ...prev, [id]: !prev[id] }));
  }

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
      {hasVideo &&
        (isDemo ? (
          <div className="aspect-video bg-muted/40 rounded-xl border border-dashed mb-4 flex flex-col items-center justify-center gap-2 p-6 text-center">
            <div className="flex size-10 items-center justify-center rounded-full bg-amber-500/15">
              <Lock className="size-5 text-amber-600 dark:text-amber-400" />
            </div>
            <p className="text-sm font-medium text-foreground">
              Video playback is disabled in Demo Mode
            </p>
            <p className="text-xs text-muted-foreground">
              Sign in with a personal account to watch lesson videos.
            </p>
          </div>
        ) : (
          <VideoPlayer
            thumbnailKey={data.thumbnailKey ?? ""}
            videoKey={data.videoKey!}
          />
        ))}

      <div className="pb-4 border-b flex items-center justify-between gap-4">
        <h1 className="text-2xl md:text-3xl font-bold tracking-tight text-foreground">
          {data.title}
        </h1>

        {isDemo ? (
          <Button type="button" variant="secondary" disabled className="shrink-0">
            <Lock className="size-3.5 mr-2" />
            View-only
          </Button>
        ) : isCompleted ? (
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

      {data.description &&
        (isDemo ? (
          <div className="pt-4">
            <div className="rounded-lg border border-dashed border-amber-500/40 bg-amber-500/5 p-5 flex items-start gap-3">
              <Lock className="size-4 text-amber-600 dark:text-amber-400 shrink-0 mt-0.5" />
              <div className="space-y-1">
                <p className="text-sm font-medium text-foreground">
                  Lesson content is locked in Demo Mode
                </p>
                <p className="text-xs text-muted-foreground">
                  Demo accounts are strictly view-only. Sign in with a personal
                  account to study this lesson.
                </p>
              </div>
            </div>
          </div>
        ) : (
          <div className="pt-4">
            <RenderDescription json={data.description} />
          </div>
        ))}

      {attachments.length > 0 && (
        <div className="pt-6 space-y-3">
          <div className="flex items-center gap-2 border-b pb-2">
            <Paperclip className="size-4 text-primary" />
            <h2 className="text-base font-semibold text-foreground">
              Lesson Files ({attachments.length})
            </h2>
          </div>

          <div className="space-y-3">
            {attachments.map((file) => {
              const kind = getAttachmentPreviewKind(file);
              const viewUrl = buildAttachmentViewUrl(file.key);
              const downloadUrl = buildAttachmentDownloadUrl(file.key, file.name);
              const isPreviewOpen = Boolean(openPreviewIds[file.id]);
              const canTogglePreview = kind === "pdf" || kind === "image";

              return (
                <div
                  key={file.id}
                  className="rounded-lg border bg-card p-3.5 space-y-3"
                >
                  <div className="flex flex-wrap items-center justify-between gap-3">
                    <div className="flex items-center gap-2.5 min-w-0 flex-1">
                      {renderLessonFileIcon(file)}
                      <div className="min-w-0">
                        <p className="text-sm font-medium text-foreground truncate">
                          {file.name}
                        </p>
                        <p className="text-xs text-muted-foreground">
                          {formatFileSize(file.size)}
                        </p>
                      </div>
                    </div>

                    <div className="flex flex-wrap items-center gap-1.5 shrink-0">
                      {isDemo ? (
                        <Button type="button" size="sm" variant="secondary" disabled>
                          <Lock className="size-3.5 mr-1.5" />
                          View-only
                        </Button>
                      ) : (
                        <>
                          {canTogglePreview && (
                            <>
                              <Button
                                type="button"
                                size="sm"
                                variant="outline"
                                onClick={() => togglePreview(file.id)}
                              >
                                {isPreviewOpen ? (
                                  <>
                                    <EyeOff className="size-3.5 mr-1.5" />
                                    Hide
                                  </>
                                ) : (
                                  <>
                                    <Eye className="size-3.5 mr-1.5" />
                                    Preview
                                  </>
                                )}
                              </Button>
                              <a
                                href={viewUrl}
                                target="_blank"
                                rel="noopener noreferrer"
                                className={buttonVariants({
                                  variant: "outline",
                                  size: "sm",
                                })}
                              >
                                <ExternalLink className="size-3.5 mr-1.5" />
                                Open
                              </a>
                            </>
                          )}

                          <a
                            href={downloadUrl}
                            className={buttonVariants({
                              variant: canTogglePreview ? "secondary" : "outline",
                              size: "sm",
                            })}
                          >
                            <Download className="size-3.5 mr-1.5" />
                            Download
                          </a>
                        </>
                      )}
                    </div>
                  </div>

                  {!isDemo && kind === "audio" && (
                    <audio
                      controls
                      preload="metadata"
                      src={viewUrl}
                      className="w-full"
                    />
                  )}

                  {!isDemo && isPreviewOpen && kind === "pdf" && (
                    <iframe
                      src={viewUrl}
                      title={file.name}
                      className="w-full h-[600px] rounded-md border bg-background"
                    />
                  )}

                  {!isDemo && isPreviewOpen && kind === "image" && (
                    <div className="overflow-hidden rounded-md border bg-muted/20 p-2 flex justify-center">
                      {/* eslint-disable-next-line @next/next/no-img-element */}
                      <img
                        src={viewUrl}
                        alt={file.name}
                        className="max-h-[560px] w-auto rounded object-contain"
                      />
                    </div>
                  )}
                </div>
              );
            })}
          </div>
        </div>
      )}
    </div>
  );
}
