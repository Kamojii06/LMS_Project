import { DEMO_READ_ONLY_MESSAGE, isDemoUser } from "@/lib/demo-account";
import { auth } from "@/lib/auth";
import { NextResponse } from "next/server";
import { z } from "zod";

const strokePointSchema = z.object({
  x: z.number(),
  y: z.number(),
  t: z.number().optional(),
});

const recognizeRequestSchema = z.object({
  boxes: z
    .array(
      z.object({
        width: z.number().min(40).max(1000),
        height: z.number().min(40).max(1000),
        strokes: z.array(z.array(strokePointSchema).min(1)),
      })
    )
    .min(1)
    .max(20),
});

const GOOGLE_HANDWRITING_ENDPOINT =
  "https://inputtools.google.com/request?ime=handwriting&app=mobilesearch&cs=1&oe=UTF-8";

async function queryHandwritingCandidates(
  strokes: { x: number; y: number; t?: number }[][],
  width: number,
  height: number
): Promise<string[]> {
  if (strokes.length === 0) return [];

  const ink = strokes.map((stroke) => [
    stroke.map((p) => Math.round(p.x)),
    stroke.map((p) => Math.round(p.y)),
    stroke.map((p, idx) => (typeof p.t === "number" ? Math.round(p.t) : idx * 20)),
  ]);

  const res = await fetch(GOOGLE_HANDWRITING_ENDPOINT, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({
      options: "enable_pre_space",
      requests: [
        {
          writing_guide: {
            writing_area_width: Math.round(width),
            writing_area_height: Math.round(height),
          },
          ink,
          language: "ja",
        },
      ],
    }),
    signal: AbortSignal.timeout(5000),
  });

  if (!res.ok) {
    throw new Error("Handwriting service unavailable");
  }

  const data = (await res.json()) as unknown;
  if (
    Array.isArray(data) &&
    data[0] === "SUCCESS" &&
    Array.isArray(data[1]) &&
    Array.isArray(data[1][0]) &&
    Array.isArray(data[1][0][1])
  ) {
    return (data[1][0][1] as unknown[]).map((item) => String(item));
  }

  return [];
}

export async function POST(req: Request) {
  const session = await auth.api.getSession({
    headers: req.headers,
  });

  if (!session?.user) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  if (isDemoUser(session.user)) {
    return NextResponse.json(
      { error: DEMO_READ_ONLY_MESSAGE },
      { status: 403 }
    );
  }

  try {
    const body = await req.json();
    const parsed = recognizeRequestSchema.safeParse(body);

    if (!parsed.success) {
      return NextResponse.json(
        { error: "Invalid handwriting payload" },
        { status: 400 }
      );
    }

    const { boxes } = parsed.data;

    const combinedStrokes: { x: number; y: number; t?: number }[][] = [];
    let offsetX = 0;
    let maxHeight = 240;

    for (const box of boxes) {
      maxHeight = Math.max(maxHeight, box.height);
      for (const stroke of box.strokes) {
        combinedStrokes.push(
          stroke.map((pt) => ({
            x: pt.x + offsetX,
            y: pt.y,
            t: pt.t,
          }))
        );
      }
      offsetX += box.width;
    }

    const [boxCandidates, wordCandidates] = await Promise.all([
      Promise.all(
        boxes.map((box) =>
          queryHandwritingCandidates(box.strokes, box.width, box.height)
        )
      ),
      boxes.length > 1
        ? queryHandwritingCandidates(
            combinedStrokes,
            Math.max(240, offsetX),
            maxHeight
          )
        : Promise.resolve<string[]>([]),
    ]);

    return NextResponse.json({
      boxCandidates,
      wordCandidates,
    });
  } catch {
    return NextResponse.json(
      { error: "Failed to recognize handwriting. Please try again." },
      { status: 502 }
    );
  }
}
