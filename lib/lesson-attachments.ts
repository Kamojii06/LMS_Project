import { z } from "zod";

export const LESSON_FILE_KEY_PREFIX = "lesson-files/";
export const MAX_LESSON_FILE_SIZE = 50 * 1024 * 1024; // 50MB
export const MAX_LESSON_ATTACHMENTS = 20;

export const ALLOWED_LESSON_FILE_EXTENSIONS = [
  ".pdf",
  ".doc",
  ".docx",
  ".ppt",
  ".pptx",
  ".xls",
  ".xlsx",
  ".txt",
  ".md",
  ".csv",
  ".rtf",
  ".odt",
  ".ods",
  ".odp",
  ".zip",
  ".rar",
  ".7z",
  ".mp3",
  ".wav",
  ".m4a",
  ".ogg",
  ".aac",
  ".flac",
  ".png",
  ".jpg",
  ".jpeg",
  ".webp",
  ".gif",
  ".drawio",
] as const;

const ALLOWED_EXT_SET = new Set<string>(ALLOWED_LESSON_FILE_EXTENSIONS);

const AUDIO_EXTENSIONS = new Set([".mp3", ".wav", ".m4a", ".ogg", ".aac", ".flac"]);
const IMAGE_EXTENSIONS = new Set([".png", ".jpg", ".jpeg", ".webp", ".gif"]);

export interface LessonAttachment {
  id: string;
  name: string;
  key: string;
  contentType: string;
  size: number;
}

export const lessonAttachmentSchema = z.object({
  id: z.string().min(1).max(100),
  name: z.string().min(1).max(255),
  key: z
    .string()
    .min(1)
    .max(600)
    .startsWith(LESSON_FILE_KEY_PREFIX, { message: "Invalid attachment key" }),
  contentType: z.string().min(1).max(150),
  size: z.number().int().min(1).max(MAX_LESSON_FILE_SIZE),
});

export function getFileExtension(fileName: string): string {
  const trimmed = fileName.trim().toLowerCase();
  const lastDot = trimmed.lastIndexOf(".");
  if (lastDot <= 0 || lastDot === trimmed.length - 1) return "";
  return trimmed.slice(lastDot);
}

export function isAllowedLessonFile(
  fileName: string,
  _contentType?: string
): boolean {
  const ext = getFileExtension(fileName);
  return ALLOWED_EXT_SET.has(ext);
}

export function normalizeLessonAttachments(raw: unknown): LessonAttachment[] {
  if (!Array.isArray(raw)) return [];
  const items: LessonAttachment[] = [];
  for (const entry of raw) {
    const parsed = lessonAttachmentSchema.safeParse(entry);
    if (parsed.success) {
      items.push(parsed.data);
    }
  }
  return items;
}

export function formatFileSize(bytes: number): string {
  if (!Number.isFinite(bytes) || bytes <= 0) return "0 B";
  if (bytes < 1024) return `${bytes} B`;
  const kb = bytes / 1024;
  if (kb < 1024) return `${kb.toFixed(kb >= 100 ? 0 : 1)} KB`;
  const mb = kb / 1024;
  if (mb < 1024) return `${mb.toFixed(mb >= 100 ? 0 : 1)} MB`;
  const gb = mb / 1024;
  return `${gb.toFixed(2)} GB`;
}

export function getAttachmentPreviewKind(
  att: Pick<LessonAttachment, "name" | "contentType">
): "pdf" | "audio" | "image" | "other" {
  const ext = getFileExtension(att.name);
  const ct = att.contentType.toLowerCase();

  if (ext === ".pdf" || ct === "application/pdf") return "pdf";
  if (AUDIO_EXTENSIONS.has(ext) || ct.startsWith("audio/")) return "audio";
  if (IMAGE_EXTENSIONS.has(ext) || ct.startsWith("image/")) return "image";
  return "other";
}

export function buildAttachmentViewUrl(key: string): string {
  return `/api/s3/view?key=${encodeURIComponent(key)}`;
}

export function buildAttachmentDownloadUrl(key: string, name: string): string {
  return `/api/s3/view?key=${encodeURIComponent(key)}&download=1&name=${encodeURIComponent(name)}`;
}
