import { z } from "zod";
import {
  DRAWIO_XML_MAX_LENGTH,
  normalizeClozeAnswers,
  normalizeStarOrderAnswer,
  parseClozePrompt,
  QUESTION_IMAGE_MAX_WIDTH,
  QUESTION_IMAGE_MIN_WIDTH,
  QUIZ_AUDIO_KEY_PREFIX,
  QUIZ_IMAGE_KEY_PREFIX,
} from "./adaptive-quiz";
import {
  COVER_ASPECT_RATIOS,
  COVER_FITS,
  COVER_HERO_MAX_WIDTH,
  COVER_HERO_MIN_WIDTH,
  COVER_POSITIONS,
} from "./course-cover";
import {
  lessonAttachmentSchema,
  MAX_LESSON_ATTACHMENTS,
} from "./lesson-attachments";

export const courseLevels = ["Beginner", "Intermediate", "Advanced"] as const;

export const courseStatus = ["Draft", "Published", "Archived"] as const;

export const courseCategories = [
  "Development",
  "Business",
  "Finance",
  "IT & Software",
  "Office productivity",
  "Personal Development",
  "Design",
  "Marketing",
  "Health & Fitness",
  "Music",
  "Teaching & Academics",
] as const;

export const courseCoverSettingsSchema = z.object({
  aspectRatio: z.enum(COVER_ASPECT_RATIOS),
  fit: z.enum(COVER_FITS),
  position: z.enum(COVER_POSITIONS),
  heroWidth: z.number().min(COVER_HERO_MIN_WIDTH).max(COVER_HERO_MAX_WIDTH),
});

export const courseSchema = z.object({
  title: z
    .string()
    .min(3, { message: "Title must be at least 3 characters long" })
    .max(100, { message: "Title must be at most 100 characters long" }),

  description: z
    .string()
    .min(3, { message: "Description must be at least 3 characters long" }),

  fileKey: z.string().min(1, { message: "File is required" }),

  coverSettings: courseCoverSettingsSchema.optional(),

  price: z.number().min(0, { message: "Price must be 0 or greater" }),

  duration: z
    .number()
    .min(1, { message: "Duration must be at least 1 hour" })
    .max(500, { message: "Duration must be at most 500 hours." }),

  level: z.enum(courseLevels, { message: "Level is required" }),

  category: z.enum(courseCategories, {
    message: "Category is required",
  }),

  smallDescription: z
    .string()
    .min(3, {
      message: "Small Description must be at least 3 characters long",
    })
    .max(200, {
      message: "Small Description must be at most 200 characters long",
    }),

  slug: z
    .string()
    .min(3, { message: "Slug must be at least 3 characters long" }),

  status: z.enum(courseStatus, {
    message: "Status is required",
  }),
});

export const chapterSchema = z.object({
  name: z
    .string()
    .min(3, { message: "Name must be at least 3 characters long" }),
  courseId: z.string().uuid({ message: "Invalid course id" }),
});

export const lessonSchema = z.object({
  name: z
    .string()
    .min(3, { message: "Name must be at least 3 characters long" }),
  courseId: z.string().uuid({ message: "Invalid course id" }),
  chapterId: z.string().uuid({ message: "Invalid chapter id" }),
  description: z
    .string()
    .min(3, { message: "Description must be at least 3 characters long" })
    .optional()
    .or(z.literal("")),
  thumbnailKey: z.string().optional(),
  videoKey: z.string().optional(),
  attachments: z
    .array(lessonAttachmentSchema)
    .max(MAX_LESSON_ATTACHMENTS, {
      message: `At most ${MAX_LESSON_ATTACHMENTS} files per lesson`,
    })
    .optional(),
});

export type CourseSchemaType = z.infer<typeof courseSchema>;
export type ChapterSchemaType = z.infer<typeof chapterSchema>;
export type LessonSchemaType = z.infer<typeof lessonSchema>;

export const quizDifficulties = ["Easy", "Medium", "Hard"] as const;
export const quizOptionKeys = ["A", "B", "C", "D"] as const;
export const quizQuestionTypes = [
  "MULTIPLE_CHOICE",
  "HANDWRITING",
  "TEXT_INPUT",
  "STAR_ORDER",
  "CLOZE_DRAG",
] as const;

export const quizSchema = z
  .object({
    title: z
      .string()
      .min(3, { message: "Quiz title must be at least 3 characters long" })
      .max(120, { message: "Quiz title must be at most 120 characters long" }),
    passCount: z
      .number()
      .int()
      .min(1, { message: "Questions to pass must be at least 1" })
      .max(200, { message: "At most 200 questions" }),
    questionCount: z
      .number()
      .int()
      .min(1, { message: "Must select at least 1 question" })
      .max(200, { message: "At most 200 questions per attempt" }),
    lessonId: z.string().uuid({ message: "Invalid lesson id" }),
    courseId: z.string().uuid({ message: "Invalid course id" }),
    prerequisiteQuizIds: z.array(z.string().uuid()).optional(),
  })
  .refine((data) => data.passCount <= data.questionCount, {
    message: "Questions to pass cannot exceed total questions",
    path: ["passCount"],
  });

export const chapterQuizSchema = z
  .object({
    title: z
      .string()
      .min(3, { message: "Quiz title must be at least 3 characters long" })
      .max(120, { message: "Quiz title must be at most 120 characters long" }),
    passCount: z
      .number()
      .int()
      .min(1, { message: "Questions to pass must be at least 1" })
      .max(200, { message: "At most 200 questions" }),
    questionCount: z
      .number()
      .int()
      .min(1, { message: "Total questions must be at least 1" })
      .max(200, { message: "At most 200 questions per attempt" }),
    chapterId: z.string().uuid({ message: "Invalid chapter id" }),
    courseId: z.string().uuid({ message: "Invalid course id" }),
    blocksNextChapter: z.boolean().default(true),
  })
  .refine((data) => data.passCount <= data.questionCount, {
    message: "Questions to pass cannot exceed total questions",
    path: ["passCount"],
  });

// 2026-12-24: Validates the optional picture attached to a quiz question.
const questionImageWidthSchema = z
  .number()
  .min(QUESTION_IMAGE_MIN_WIDTH)
  .max(QUESTION_IMAGE_MAX_WIDTH);

export const questionImageSchema = z.discriminatedUnion("kind", [
  z.object({
    kind: z.literal("file"),
    key: z
      .string()
      .max(500)
      .startsWith(QUIZ_IMAGE_KEY_PREFIX, { message: "Invalid image file" }),
    width: questionImageWidthSchema,
  }),
  z.object({
    kind: z.literal("drawio"),
    xml: z
      .string()
      .min(1)
      .max(DRAWIO_XML_MAX_LENGTH, { message: "Drawio code is too large" }),
    width: questionImageWidthSchema,
  }),
]);

export const questionAudioSchema = z.object({
  key: z
    .string()
    .max(500)
    .startsWith(QUIZ_AUDIO_KEY_PREFIX, { message: "Invalid audio file" }),
  title: z.string().max(200).optional(),
  maxPlays: z.number().int().min(1).max(20).nullable().optional(),
  transcript: z.string().max(20000).optional(),
});

export const quizQuestionSchema = z
  .object({
    quizId: z.string().uuid({ message: "Invalid quiz id" }),
    courseId: z.string().uuid({ message: "Invalid course id" }),
    lessonId: z.string().uuid({ message: "Invalid lesson id" }),
    questionType: z.enum(quizQuestionTypes).default("MULTIPLE_CHOICE"),
    questionText: z
      .string()
      .min(1, { message: "Question text is required" }),
    optionA: z.string().optional(),
    optionB: z.string().optional(),
    optionC: z.string().optional(),
    optionD: z.string().optional(),
    wordBank: z.array(z.string()).optional().default([]),
    vocabBank: z.array(z.string()).optional().default([]),
    grammarBank: z.array(z.string()).optional().default([]),
    correctAnswer: z.string().min(1, { message: "Answer is required" }),
    isCritical: z.boolean().optional().default(false),
    includeInFinal: z.boolean().optional().default(false),
    explanation: z.string().optional(),
    audio: questionAudioSchema.nullable().optional(),
    difficulty: z.enum(quizDifficulties, {
      message: "Difficulty is required",
    }),
  })
  .superRefine((data, ctx) => {
    if (
      data.questionType === "MULTIPLE_CHOICE" ||
      data.questionType === "STAR_ORDER"
    ) {
      if (!data.optionA?.trim()) {
        ctx.addIssue({
          code: "custom",
          message: "Option A is required",
          path: ["optionA"],
        });
      }
      if (!data.optionB?.trim()) {
        ctx.addIssue({
          code: "custom",
          message: "Option B is required",
          path: ["optionB"],
        });
      }
      if (!data.optionC?.trim()) {
        ctx.addIssue({
          code: "custom",
          message: "Option C is required",
          path: ["optionC"],
        });
      }
      if (!data.optionD?.trim()) {
        ctx.addIssue({
          code: "custom",
          message: "Option D is required",
          path: ["optionD"],
        });
      }
      if (data.questionType === "MULTIPLE_CHOICE") {
        if (
          !quizOptionKeys.includes(data.correctAnswer as "A" | "B" | "C" | "D")
        ) {
          ctx.addIssue({
            code: "custom",
            message: "Correct answer must be A, B, C, or D",
            path: ["correctAnswer"],
          });
        }
      } else if (!normalizeStarOrderAnswer(data.correctAnswer)) {
        ctx.addIssue({
          code: "custom",
          message: "Correct order must contain A, B, C, D once each (e.g. DABC)",
          path: ["correctAnswer"],
        });
      }
    } else if (data.questionType === "CLOZE_DRAG") {
      const blanks = parseClozePrompt(data.questionText).blanks;
      if (blanks.length === 0) {
        ctx.addIssue({
          code: "custom",
          message: "Passage must include at least one blank (e.g. 【① ___】 or ② ___)",
          path: ["questionText"],
        });
      } else {
        const answers = normalizeClozeAnswers(data.correctAnswer);
        if (answers.length !== blanks.length) {
          ctx.addIssue({
            code: "custom",
            message: `Expected ${blanks.length} answer(s) to match the blanks in the passage`,
            path: ["correctAnswer"],
          });
        }
      }
    } else if (!data.correctAnswer.trim()) {
      ctx.addIssue({
        code: "custom",
        message: "Target answer is required",
        path: ["correctAnswer"],
      });
    }
  });

export const submitQuizAttemptSchema = z.object({
  quizId: z.string().uuid(),
  courseSlug: z.string().min(1),
  answers: z
    .array(
      z.object({
        questionId: z.string().uuid(),
        selectedOption: z.enum(quizOptionKeys).optional(),
        textAnswer: z.string().optional(),
      })
    )
    .min(1, { message: "At least one answer is required" }),
});

export type QuizSchemaType = z.infer<typeof quizSchema>;
export type ChapterQuizSchemaType = z.infer<typeof chapterQuizSchema>;
export type QuizQuestionSchemaType = z.infer<typeof quizQuestionSchema>;
export type SubmitQuizAttemptSchemaType = z.infer<
  typeof submitQuizAttemptSchema
>;
