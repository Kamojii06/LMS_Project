import { z } from "zod";
import { NextResponse } from "next/server";
import { env } from "@/lib/env";
import { PutObjectCommand } from "@aws-sdk/client-s3";
import { v4 as uuidv4 } from "uuid";
import { getSignedUrl } from "@aws-sdk/s3-request-presigner";
import { S3 } from "@/lib/S3Client";
import arcjet, { fixedWindow } from "@/lib/arcjet";
import { auth } from "@/lib/auth";
import { MAX_QUIZ_AUDIO_SIZE, QUIZ_AUDIO_KEY_PREFIX, QUIZ_IMAGE_KEY_PREFIX } from "@/lib/adaptive-quiz";
import { DEMO_READ_ONLY_MESSAGE, isDemoUser } from "@/lib/demo-account";
import {
  isAllowedLessonFile,
  LESSON_FILE_KEY_PREFIX,
  MAX_LESSON_FILE_SIZE,
} from "@/lib/lesson-attachments";

const MAX_IMAGE_SIZE = 5 * 1024 * 1024; // 5MB
const MAX_VIDEO_SIZE = 5000 * 1024 * 1024; // 5GB

export const fileUploadSchema = z
  .object({
    fileName: z.string().min(1, { message: "Filename is required" }),
    contentType: z.string().min(1, { message: "Content type is required" }),
    size: z.number().min(1, { message: "Size is required" }),
    isImage: z.boolean(),
    isAudio: z.boolean().optional(),
    isRichText: z.boolean().optional(),
    isFile: z.boolean().optional(),
    // 2026-12-24: Set for quiz question images. The course id goes into the
    // object key so /api/s3/view can check enrollment from the key alone.
    quizCourseId: z.string().uuid().optional(),
    lessonCourseId: z.string().uuid().optional(),
  })
  .superRefine((data, ctx) => {
    if (data.isAudio) {
      if (!data.quizCourseId) {
        ctx.addIssue({
          code: "custom",
          message: "Missing course ID for quiz audio",
          path: ["quizCourseId"],
        });
      }
      const isAudioMime = data.contentType.startsWith("audio/");
      const isAudioExt = /\.(mp3|wav|m4a|ogg|aac|webm|flac)$/i.test(
        data.fileName
      );
      if (!isAudioMime && !isAudioExt) {
        ctx.addIssue({
          code: "custom",
          message: "Only audio files (mp3, wav, m4a, ogg, aac, webm, flac) are allowed",
          path: ["contentType"],
        });
      }
      if (data.size > MAX_QUIZ_AUDIO_SIZE) {
        ctx.addIssue({
          code: "custom",
          message: "Audio size exceeds 25MB limit",
          path: ["size"],
        });
      }
    } else if (data.isFile) {
      if (!data.lessonCourseId) {
        ctx.addIssue({
          code: "custom",
          message: "Missing course ID for lesson attachment",
          path: ["lessonCourseId"],
        });
      }
      if (!isAllowedLessonFile(data.fileName, data.contentType)) {
        ctx.addIssue({
          code: "custom",
          message: "File type is not allowed for lesson attachments",
          path: ["fileName"],
        });
      }
      if (data.size > MAX_LESSON_FILE_SIZE) {
        ctx.addIssue({
          code: "custom",
          message: "File size exceeds 50MB limit",
          path: ["size"],
        });
      }
    } else if (data.isImage) {
      if (!data.contentType.startsWith("image/")) {
        ctx.addIssue({
          code: "custom",
          message: "Only image files are allowed",
          path: ["contentType"],
        });
      }
      if (data.size > MAX_IMAGE_SIZE) {
        ctx.addIssue({
          code: "custom",
          message: "Image size exceeds 5MB limit",
          path: ["size"],
        });
      }
    } else {
      if (!data.contentType.startsWith("video/")) {
        ctx.addIssue({
          code: "custom",
          message: "Only video files are allowed",
          path: ["contentType"],
        });
      }
      if (data.size > MAX_VIDEO_SIZE) {
        ctx.addIssue({
          code: "custom",
          message: "Video size exceeds 5GB limit",
          path: ["size"],
        });
      }
    }
  });

const aj = arcjet.withRule(
  fixedWindow({
    mode: "LIVE",
    window: "1m",
    max: 20,
  })
);

export async function POST(request: Request) {
  const session = await auth.api.getSession({
    headers: request.headers,
  });

  if (!session?.user) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  if (session.user.role !== "admin") {
    return NextResponse.json({ error: "Forbidden" }, { status: 403 });
  }

  if (isDemoUser(session.user)) {
    return NextResponse.json(
      { error: DEMO_READ_ONLY_MESSAGE },
      { status: 403 }
    );
  }

  try {
    const decision = await aj.protect(request, {
      fingerprint: session.user.id,
    });

    if (decision.isDenied()) {
      return NextResponse.json(
        { error: "Too many upload requests. Please wait a moment." },
        { status: 429 }
      );
    }

    const body = await request.json();
    const validation = fileUploadSchema.safeParse(body);

    if (!validation.success) {
      return NextResponse.json(
        { error: validation.error.issues[0]?.message || "Invalid request body" },
        { status: 400 }
      );
    }

    const {
      fileName,
      contentType,
      size,
      isImage,
      isAudio,
      isRichText,
      isFile,
      quizCourseId,
      lessonCourseId,
    } = validation.data;
    const sanitizedName = fileName.replace(/[^\w.\- ]+/g, "_");
    const uniqueKey =
      isAudio && quizCourseId
        ? `${QUIZ_AUDIO_KEY_PREFIX}${quizCourseId}/${uuidv4()}-${sanitizedName}`
        : isFile && lessonCourseId
        ? `${LESSON_FILE_KEY_PREFIX}${lessonCourseId}/${uuidv4()}-${sanitizedName}`
        : isImage && quizCourseId
        ? `${QUIZ_IMAGE_KEY_PREFIX}${quizCourseId}/${uuidv4()}-${sanitizedName}`
        : isImage && isRichText
        ? `richtext/${uuidv4()}-${sanitizedName}`
        : `${uuidv4()}-${sanitizedName}`;

    const command = new PutObjectCommand({
      Bucket: env.NEXT_PUBLIC_S3_BUCKET_NAME_IMAGES,
      ContentType: contentType || "application/octet-stream",
      ContentLength: size,
      Key: uniqueKey,
    });

    const presignedUrl = await getSignedUrl(S3, command, {
      expiresIn: 360,
    });

    return NextResponse.json({
      presignedUrl,
      key: uniqueKey,
    });
  } catch {
    return NextResponse.json(
      { error: "Failed to generate presigned URL" },
      { status: 500 }
    );
  }
}
