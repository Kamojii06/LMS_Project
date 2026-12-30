import { NextRequest, NextResponse } from "next/server";
import { GetObjectCommand } from "@aws-sdk/client-s3";
import { getSignedUrl } from "@aws-sdk/s3-request-presigner";
import { S3 } from "@/lib/S3Client";
import { env } from "@/lib/env";
import { prisma } from "@/lib/db";
import { auth } from "@/lib/auth";
import { QUIZ_AUDIO_KEY_PREFIX, QUIZ_IMAGE_KEY_PREFIX } from "@/lib/adaptive-quiz";
import { DEMO_READ_ONLY_MESSAGE, isDemoUser } from "@/lib/demo-account";
import { LESSON_FILE_KEY_PREFIX } from "@/lib/lesson-attachments";

function buildAttachmentContentDisposition(originalName: string): string {
  const cleanName =
    originalName.replace(/[\r\n"]/g, "_").trim() || "file";
  const asciiFallback = cleanName.replace(/[^\x20-\x7E]/g, "_");
  const encoded = encodeURIComponent(cleanName).replace(
    /['()*]/g,
    (c) => `%${c.charCodeAt(0).toString(16).toUpperCase()}`
  );
  return `attachment; filename="${asciiFallback}"; filename*=UTF-8''${encoded}`;
}

const SIGNED_URL_EXPIRATION = 60 * 60; // 1 hour
const PUBLIC_CACHE_TTL_MS = 25 * 60 * 1000; // 25 minutes
const MAX_PUBLIC_CACHE_ENTRIES = 500;

const publicUrlCache = new Map<string, { url: string; expiresAt: number }>();

function getCachedPublicUrl(key: string): string | null {
  const cached = publicUrlCache.get(key);
  if (!cached) return null;
  if (Date.now() > cached.expiresAt) {
    publicUrlCache.delete(key);
    return null;
  }
  return cached.url;
}

function setCachedPublicUrl(key: string, url: string) {
  if (publicUrlCache.size >= MAX_PUBLIC_CACHE_ENTRIES) {
    const oldestKey = publicUrlCache.keys().next().value;
    if (oldestKey) publicUrlCache.delete(oldestKey);
  }
  publicUrlCache.set(key, {
    url,
    expiresAt: Date.now() + PUBLIC_CACHE_TTL_MS,
  });
}

export async function GET(req: NextRequest) {
  const key = req.nextUrl.searchParams.get("key")?.trim();
  const isDownload = req.nextUrl.searchParams.get("download") === "1";
  const requestedName = req.nextUrl.searchParams.get("name")?.trim();

  if (!key) {
    return NextResponse.json({ error: "Missing key" }, { status: 400 });
  }

  try {
    const lessonFileCourseId = key.startsWith(LESSON_FILE_KEY_PREFIX)
      ? key.split("/")[1] || null
      : null;

    if (!isDownload && !lessonFileCourseId) {
      const cachedPublicUrl = getCachedPublicUrl(key);
      if (cachedPublicUrl) {
        const response = NextResponse.redirect(cachedPublicUrl, 302);
        response.headers.set(
          "Cache-Control",
          "public, max-age=1800, s-maxage=1800, stale-while-revalidate=600"
        );
        return response;
      }
    }

    const isRichTextImage = key.startsWith("richtext/");
    // 2026-12-24: Quiz images are stored as quiz/<courseId>/<file> and are only
    // visible to admins and students enrolled in that course.
    const quizCourseId = key.startsWith(QUIZ_IMAGE_KEY_PREFIX)
      ? key.split("/")[1] || null
      : null;
    const quizAudioCourseId = key.startsWith(QUIZ_AUDIO_KEY_PREFIX)
      ? key.split("/")[1] || null
      : null;

    const [courseWithThumb, lessonWithMedia] =
      isRichTextImage ||
      quizCourseId ||
      quizAudioCourseId ||
      lessonFileCourseId
        ? [null, null]
        : await Promise.all([
            prisma.course.findFirst({
              where: { fileKey: key },
              select: { id: true, status: true },
            }),
            prisma.lesson.findFirst({
              where: {
                OR: [{ videoKey: key }, { thumbnailKey: key }],
              },
              select: {
                id: true,
                Chapter: {
                  select: {
                    courseId: true,
                  },
                },
              },
            }),
          ]);

    const isPublicAsset =
      !lessonFileCourseId &&
      !quizAudioCourseId &&
      (isRichTextImage ||
        (!!courseWithThumb &&
          courseWithThumb.status === "Published" &&
          !lessonWithMedia));

    if (!isPublicAsset) {
      const session = await auth.api.getSession({
        headers: req.headers,
      });

      if (!session?.user) {
        return NextResponse.json(
          { error: "Authentication required" },
          { status: 401 }
        );
      }

      if (isDemoUser(session.user)) {
        return NextResponse.json(
          { error: DEMO_READ_ONLY_MESSAGE },
          { status: 403 }
        );
      }

      if (session.user.role !== "admin") {
        const courseId =
          quizCourseId ??
          quizAudioCourseId ??
          lessonFileCourseId ??
          lessonWithMedia?.Chapter.courseId;
        if (!courseId) {
          return NextResponse.json({ error: "Access denied" }, { status: 403 });
        }

        const enrollment = await prisma.enrollment.findUnique({
          where: {
            userId_courseId: {
              userId: session.user.id,
              courseId,
            },
          },
          select: { status: true },
        });

        if (enrollment?.status !== "Active") {
          return NextResponse.json(
            { error: "Active course enrollment required" },
            { status: 403 }
          );
        }
      }
    }

    const responseContentDisposition = isDownload
      ? buildAttachmentContentDisposition(
          requestedName || key.split("/").pop() || "file"
        )
      : lessonFileCourseId
      ? "inline"
      : undefined;

    const command = new GetObjectCommand({
      Bucket: env.NEXT_PUBLIC_S3_BUCKET_NAME_IMAGES,
      Key: key,
      ...(responseContentDisposition
        ? { ResponseContentDisposition: responseContentDisposition }
        : {}),
    });

    const signedUrl = await getSignedUrl(S3, command, {
      expiresIn: SIGNED_URL_EXPIRATION,
    });

    if (isPublicAsset && !isDownload) {
      setCachedPublicUrl(key, signedUrl);
    }

    const response = NextResponse.redirect(signedUrl, 302);
    response.headers.set(
      "Cache-Control",
      isPublicAsset
        ? "public, max-age=1800, s-maxage=1800, stale-while-revalidate=600"
        : "no-store"
    );
    return response;
  } catch {
    return NextResponse.json(
      { error: "Failed to generate view URL" },
      { status: 500 }
    );
  }
}
