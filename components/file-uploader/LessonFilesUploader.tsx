"use client";

import { Button, buttonVariants } from "@/components/ui/button";
import {
  buildAttachmentDownloadUrl,
  buildAttachmentViewUrl,
  formatFileSize,
  getAttachmentPreviewKind,
  isAllowedLessonFile,
  LessonAttachment,
  MAX_LESSON_ATTACHMENTS,
  MAX_LESSON_FILE_SIZE,
} from "@/lib/lesson-attachments";
import { cn } from "@/lib/utils";
import {
  Download,
  ExternalLink,
  File,
  FileArchive,
  FileAudio,
  FileImage,
  FileText,
  Loader2,
  Trash2,
  UploadCloud,
} from "lucide-react";
import { useCallback, useEffect, useRef, useState } from "react";
import { FileRejection, useDropzone } from "react-dropzone";
import { toast } from "sonner";
import { v4 as uuidv4 } from "uuid";

interface UploadingItem {
  tempId: string;
  name: string;
  size: number;
  progress: number;
}

interface LessonFilesUploaderProps {
  courseId: string;
  value: LessonAttachment[];
  onChange: (next: LessonAttachment[]) => void;
}

function renderAttachmentIcon(att: Pick<LessonAttachment, "name" | "contentType">) {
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

export function LessonFilesUploader({
  courseId,
  value,
  onChange,
}: LessonFilesUploaderProps) {
  const [initialSavedKeys] = useState<Set<string>>(
    () => new Set(value.map((item) => item.key))
  );
  const [uploadingItems, setUploadingItems] = useState<UploadingItem[]>([]);
  const [deletingKey, setDeletingKey] = useState<string | null>(null);

  const valueRef = useRef<LessonAttachment[]>(value);
  useEffect(() => {
    valueRef.current = value;
  }, [value]);

  const uploadSingleFile = useCallback(
    async (file: File) => {
      const tempId = uuidv4();
      const contentType = file.type || "application/octet-stream";

      setUploadingItems((prev) => [
        ...prev,
        { tempId, name: file.name, size: file.size, progress: 0 },
      ]);

      try {
        const presignRes = await fetch("/api/s3/upload", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            fileName: file.name,
            contentType,
            size: file.size,
            isImage: false,
            isFile: true,
            lessonCourseId: courseId,
          }),
        });

        if (!presignRes.ok) {
          const errJson = await presignRes.json().catch(() => null);
          throw new Error(errJson?.error || `Failed to upload ${file.name}`);
        }

        const { presignedUrl, key } = (await presignRes.json()) as {
          presignedUrl: string;
          key: string;
        };

        await new Promise<void>((resolve, reject) => {
          const xhr = new XMLHttpRequest();
          xhr.upload.onprogress = (event) => {
            if (!event.lengthComputable) return;
            const pct = Math.round((event.loaded / event.total) * 100);
            setUploadingItems((prev) =>
              prev.map((item) =>
                item.tempId === tempId ? { ...item, progress: pct } : item
              )
            );
          };
          xhr.onload = () => {
            if (xhr.status === 200 || xhr.status === 204) {
              resolve();
            } else {
              reject(new Error(`Upload failed (${xhr.status})`));
            }
          };
          xhr.onerror = () => reject(new Error("Network error during upload"));
          xhr.open("PUT", presignedUrl);
          xhr.setRequestHeader("Content-Type", contentType);
          xhr.send(file);
        });

        const attachment: LessonAttachment = {
          id: uuidv4(),
          name: file.name,
          key,
          contentType,
          size: file.size,
        };

        const nextList = [...valueRef.current, attachment];
        valueRef.current = nextList;
        onChange(nextList);
        toast.success(`Uploaded "${file.name}"`);
      } catch (err) {
        toast.error(
          err instanceof Error ? err.message : `Failed to upload ${file.name}`
        );
      } finally {
        setUploadingItems((prev) => prev.filter((item) => item.tempId !== tempId));
      }
    },
    [courseId, onChange]
  );

  const onDrop = useCallback(
    (acceptedFiles: File[]) => {
      if (acceptedFiles.length === 0) return;

      const currentTotal = valueRef.current.length + uploadingItems.length;
      const remainingSlots = MAX_LESSON_ATTACHMENTS - currentTotal;
      if (remainingSlots <= 0) {
        toast.error(`Maximum ${MAX_LESSON_ATTACHMENTS} files per lesson`);
        return;
      }

      const validFiles: File[] = [];
      for (const file of acceptedFiles) {
        if (!isAllowedLessonFile(file.name, file.type)) {
          toast.error(`"${file.name}" file type is not supported`);
          continue;
        }
        if (file.size > MAX_LESSON_FILE_SIZE) {
          toast.error(`"${file.name}" exceeds the 50MB limit`);
          continue;
        }
        if (validFiles.length >= remainingSlots) {
          toast.error(`Maximum ${MAX_LESSON_ATTACHMENTS} files per lesson`);
          break;
        }
        validFiles.push(file);
      }

      for (const file of validFiles) {
        void uploadSingleFile(file);
      }
    },
    [uploadingItems.length, uploadSingleFile]
  );

  const onDropRejected = useCallback((rejections: FileRejection[]) => {
    for (const rej of rejections) {
      if (rej.errors.some((e) => e.code === "file-too-large")) {
        toast.error(`"${rej.file.name}" exceeds the 50MB limit`);
      } else {
        toast.error(`"${rej.file.name}" cannot be uploaded`);
      }
    }
  }, []);

  const { getRootProps, getInputProps, isDragActive } = useDropzone({
    onDrop,
    onDropRejected,
    multiple: true,
    maxSize: MAX_LESSON_FILE_SIZE,
  });

  async function handleRemoveAttachment(att: LessonAttachment) {
    setDeletingKey(att.key);
    try {
      // Only delete immediately if it wasn't already saved in DB.
      // Previously saved files are removed from S3 when clicking "Save Lesson".
      if (!initialSavedKeys.has(att.key)) {
        await fetch("/api/s3/delete", {
          method: "DELETE",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ key: att.key }),
        }).catch(() => null);
      }
      const nextList = valueRef.current.filter((item) => item.key !== att.key);
      valueRef.current = nextList;
      onChange(nextList);
    } finally {
      setDeletingKey(null);
    }
  }

  return (
    <div className="space-y-3">
      <div
        {...getRootProps()}
        className={cn(
          "flex flex-col items-center justify-center rounded-lg border-2 border-dashed px-4 py-6 text-center transition-colors cursor-pointer",
          isDragActive
            ? "border-primary bg-primary/10"
            : "border-border hover:border-primary/60 hover:bg-muted/30"
        )}
      >
        <input {...getInputProps()} />
        <UploadCloud className="size-6 text-muted-foreground mb-2" />
        <p className="text-sm font-medium text-foreground">
          {isDragActive
            ? "Drop files here..."
            : "Drag & drop files here, or click to select"}
        </p>
        <p className="text-xs text-muted-foreground mt-1">
          PDF, Word, PPT, Excel, Audio (MP3/WAV/M4A), ZIP, TXT, Images, Draw.io ·
          Max 50MB per file · Up to {MAX_LESSON_ATTACHMENTS} files
        </p>
      </div>

      {(uploadingItems.length > 0 || value.length > 0) && (
        <div className="space-y-2">
          {uploadingItems.map((item) => (
            <div
              key={item.tempId}
              className="rounded-md border bg-muted/20 px-3 py-2 space-y-1.5"
            >
              <div className="flex items-center justify-between gap-2 text-xs">
                <div className="flex items-center gap-2 min-w-0">
                  <Loader2 className="size-3.5 animate-spin text-primary shrink-0" />
                  <span className="truncate font-medium">{item.name}</span>
                </div>
                <span className="text-muted-foreground shrink-0">
                  {item.progress}% · {formatFileSize(item.size)}
                </span>
              </div>
              <div className="h-1.5 w-full overflow-hidden rounded-full bg-muted">
                <div
                  className="h-full bg-primary transition-all"
                  style={{ width: `${item.progress}%` }}
                />
              </div>
            </div>
          ))}

          {value.map((att) => {
            const viewUrl = buildAttachmentViewUrl(att.key);
            const downloadUrl = buildAttachmentDownloadUrl(att.key, att.name);
            const isDeleting = deletingKey === att.key;
            return (
              <div
                key={att.id}
                className="flex flex-wrap items-center justify-between gap-2 rounded-md border bg-background px-3 py-2"
              >
                <div className="flex items-center gap-2.5 min-w-0 flex-1">
                  {renderAttachmentIcon(att)}
                  <div className="min-w-0">
                    <p className="text-sm font-medium truncate">{att.name}</p>
                    <p className="text-[11px] text-muted-foreground">
                      {formatFileSize(att.size)}
                    </p>
                  </div>
                </div>

                <div className="flex items-center gap-1 shrink-0">
                  <a
                    href={viewUrl}
                    target="_blank"
                    rel="noopener noreferrer"
                    className={buttonVariants({ variant: "ghost", size: "icon-sm" })}
                    title="Open"
                  >
                    <ExternalLink className="size-3.5" />
                  </a>
                  <a
                    href={downloadUrl}
                    className={buttonVariants({ variant: "ghost", size: "icon-sm" })}
                    title="Download"
                  >
                    <Download className="size-3.5" />
                  </a>
                  <Button
                    type="button"
                    variant="ghost"
                    size="icon-sm"
                    disabled={isDeleting}
                    onClick={() => void handleRemoveAttachment(att)}
                    className="text-destructive hover:text-destructive"
                    title="Remove"
                  >
                    {isDeleting ? (
                      <Loader2 className="size-3.5 animate-spin" />
                    ) : (
                      <Trash2 className="size-3.5" />
                    )}
                  </Button>
                </div>
              </div>
            );
          })}
        </div>
      )}
    </div>
  );
}
