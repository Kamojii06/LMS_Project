"use client";

import { Button } from "@/components/ui/button";
import { evaluateHandwritingRecognition } from "@/lib/adaptive-quiz";
import { cn } from "@/lib/utils";
import {
  Check,
  CheckCircle2,
  Eraser,
  Loader2,
  Plus,
  Trash2,
  Undo2,
  XCircle,
} from "lucide-react";
import {
  PointerEvent,
  useCallback,
  useEffect,
  useRef,
  useState,
} from "react";
import { toast } from "sonner";

interface StrokePoint {
  x: number;
  y: number;
  t: number;
}

interface HandwritingPadProps {
  targetAnswer: string;
  disabled?: boolean;
  onResult: (result: { isCorrect: boolean; recognizedText: string }) => void;
}

const CANVAS_SIZE = 220;
const MAX_BOXES = 12;

export function HandwritingPad({
  targetAnswer,
  disabled = false,
  onResult,
}: HandwritingPadProps) {
  // Always start with ONLY 1 square box so character count is not revealed
  const [boxesStrokes, setBoxesStrokes] = useState<StrokePoint[][][]>([[]]);
  const [checking, setChecking] = useState(false);
  const [boxResults, setBoxResults] = useState<
    | {
        targetChar: string;
        recognizedChar: string;
        matched: boolean;
        strokeWarning?: string;
      }[]
    | null
  >(null);

  const canvasRefs = useRef<(HTMLCanvasElement | null)[]>([]);
  const drawingStateRef = useRef<{
    activeBox: number | null;
    currentStroke: StrokePoint[];
  }>({
    activeBox: null,
    currentStroke: [],
  });

  const redrawCanvas = useCallback(
    (boxIdx: number, strokes: StrokePoint[][]) => {
      const canvas = canvasRefs.current[boxIdx];
      if (!canvas) return;
      const ctx = canvas.getContext("2d");
      if (!ctx) return;

      ctx.clearRect(0, 0, CANVAS_SIZE, CANVAS_SIZE);
      const isDark = document.documentElement.classList.contains("dark");
      ctx.strokeStyle = isDark ? "#60a5fa" : "#2563eb";
      ctx.lineWidth = 7;
      ctx.lineCap = "round";
      ctx.lineJoin = "round";

      for (const stroke of strokes) {
        if (stroke.length === 0) continue;
        ctx.beginPath();
        ctx.moveTo(stroke[0].x, stroke[0].y);
        if (stroke.length === 1) {
          ctx.lineTo(stroke[0].x + 0.5, stroke[0].y + 0.5);
        } else {
          for (let i = 1; i < stroke.length; i++) {
            ctx.lineTo(stroke[i].x, stroke[i].y);
          }
        }
        ctx.stroke();
      }
    },
    []
  );

  useEffect(() => {
    boxesStrokes.forEach((strokes, idx) => {
      redrawCanvas(idx, strokes);
    });
  }, [boxesStrokes, redrawCanvas]);

  function getPoint(
    e: PointerEvent<HTMLCanvasElement>,
    canvas: HTMLCanvasElement
  ): StrokePoint {
    const rect = canvas.getBoundingClientRect();
    const scaleX = CANVAS_SIZE / Math.max(1, rect.width);
    const scaleY = CANVAS_SIZE / Math.max(1, rect.height);
    return {
      x: (e.clientX - rect.left) * scaleX,
      y: (e.clientY - rect.top) * scaleY,
      t: Math.round(e.timeStamp),
    };
  }

  function handlePointerDown(
    boxIdx: number,
    e: PointerEvent<HTMLCanvasElement>
  ) {
    if (disabled || checking || boxResults) return;
    const canvas = canvasRefs.current[boxIdx];
    if (!canvas) return;

    e.preventDefault();
    canvas.setPointerCapture(e.pointerId);

    const pt = getPoint(e, canvas);
    drawingStateRef.current = {
      activeBox: boxIdx,
      currentStroke: [pt],
    };

    const ctx = canvas.getContext("2d");
    if (ctx) {
      const isDark = document.documentElement.classList.contains("dark");
      ctx.strokeStyle = isDark ? "#60a5fa" : "#2563eb";
      ctx.lineWidth = 7;
      ctx.lineCap = "round";
      ctx.lineJoin = "round";
      ctx.beginPath();
      ctx.moveTo(pt.x, pt.y);
      ctx.lineTo(pt.x + 0.5, pt.y + 0.5);
      ctx.stroke();
    }
  }

  function handlePointerMove(
    boxIdx: number,
    e: PointerEvent<HTMLCanvasElement>
  ) {
    if (drawingStateRef.current.activeBox !== boxIdx) return;
    const canvas = canvasRefs.current[boxIdx];
    if (!canvas) return;

    e.preventDefault();
    const pt = getPoint(e, canvas);
    const stroke = drawingStateRef.current.currentStroke;
    const prev = stroke[stroke.length - 1];
    stroke.push(pt);

    const ctx = canvas.getContext("2d");
    if (ctx && prev) {
      ctx.beginPath();
      ctx.moveTo(prev.x, prev.y);
      ctx.lineTo(pt.x, pt.y);
      ctx.stroke();
    }
  }

  function finishStroke(boxIdx: number) {
    if (drawingStateRef.current.activeBox !== boxIdx) return;
    const finished = drawingStateRef.current.currentStroke;
    drawingStateRef.current = { activeBox: null, currentStroke: [] };

    if (finished.length === 0) return;

    setBoxesStrokes((prev) => {
      const next = [...prev];
      next[boxIdx] = [...(next[boxIdx] ?? []), finished];
      return next;
    });
  }

  function handleAddBox() {
    if (disabled || checking || boxResults || boxesStrokes.length >= MAX_BOXES) {
      return;
    }
    setBoxesStrokes((prev) => [...prev, []]);
  }

  function handleRemoveBox(boxIdx: number) {
    if (disabled || checking || boxResults || boxesStrokes.length <= 1) return;
    setBoxesStrokes((prev) => prev.filter((_, i) => i !== boxIdx));
  }

  function handleUndoBox(boxIdx: number) {
    if (disabled || checking || boxResults) return;
    setBoxesStrokes((prev) => {
      const next = [...prev];
      next[boxIdx] = (next[boxIdx] ?? []).slice(0, -1);
      return next;
    });
  }

  function handleClearBox(boxIdx: number) {
    if (disabled || checking || boxResults) return;
    setBoxesStrokes((prev) => {
      const next = [...prev];
      next[boxIdx] = [];
      return next;
    });
  }

  async function handleCheck() {
    if (disabled || checking || boxResults) return;

    if (boxesStrokes.some((s) => s.length === 0)) {
      toast.error("Write in all boxes or remove empty ones");
      return;
    }

    setChecking(true);
    try {
      const res = await fetch("/api/quiz/recognize-handwriting", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          boxes: boxesStrokes.map((strokes) => ({
            width: CANVAS_SIZE,
            height: CANVAS_SIZE,
            strokes,
          })),
        }),
      });

      if (!res.ok) {
        const err = await res.json().catch(() => ({}));
        throw new Error(err.error || "Failed to recognize handwriting");
      }

      const data = (await res.json()) as {
        boxCandidates: string[][];
        wordCandidates: string[];
      };

      const evaluation = evaluateHandwritingRecognition({
        boxCandidates: data.boxCandidates,
        wordCandidates: data.wordCandidates,
        targetAnswer,
        boxStrokeCounts: boxesStrokes.map((s) => s.length),
      });

      setBoxResults(evaluation.boxResults);
      onResult({
        isCorrect: evaluation.isCorrect,
        recognizedText: evaluation.recognizedText,
      });
    } catch (err) {
      toast.error(
        err instanceof Error ? err.message : "Handwriting check failed"
      );
    } finally {
      setChecking(false);
    }
  }

  const allBoxesFilled =
    boxesStrokes.length > 0 && boxesStrokes.every((s) => s.length > 0);

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center justify-center gap-3">
        {boxesStrokes.map((strokes, idx) => {
          const boxRes = boxResults?.[idx];
          const strokeCount = strokes.length;

          return (
            <div key={idx} className="flex flex-col items-center gap-1.5">
              <div
                className={cn(
                  "relative size-36 sm:size-44 rounded-lg border-2 bg-background overflow-hidden select-none",
                  boxRes
                    ? boxRes.matched
                      ? "border-emerald-500 bg-emerald-500/5"
                      : "border-rose-500 bg-rose-500/5"
                    : "border-border"
                )}
              >
                <div className="pointer-events-none absolute inset-0 flex items-center justify-center">
                  <div className="w-full border-t border-dashed border-muted-foreground/25" />
                </div>
                <div className="pointer-events-none absolute inset-0 flex items-center justify-center">
                  <div className="h-full border-l border-dashed border-muted-foreground/25" />
                </div>

                {boxesStrokes.length > 1 && (
                  <span className="pointer-events-none absolute top-1.5 left-2 text-[10px] font-medium text-muted-foreground">
                    {idx + 1}
                  </span>
                )}

                {boxRes && (
                  <span className="pointer-events-none absolute top-1.5 right-1.5">
                    {boxRes.matched ? (
                      <CheckCircle2 className="size-4 text-emerald-600 dark:text-emerald-400" />
                    ) : (
                      <XCircle className="size-4 text-rose-600 dark:text-rose-400" />
                    )}
                  </span>
                )}

                <canvas
                  ref={(el) => {
                    canvasRefs.current[idx] = el;
                  }}
                  width={CANVAS_SIZE}
                  height={CANVAS_SIZE}
                  onPointerDown={(e) => handlePointerDown(idx, e)}
                  onPointerMove={(e) => handlePointerMove(idx, e)}
                  onPointerUp={() => finishStroke(idx)}
                  onPointerCancel={() => finishStroke(idx)}
                  className={cn(
                    "relative z-10 w-full h-full touch-none",
                    !disabled && !boxResults && !checking
                      ? "cursor-crosshair"
                      : "cursor-default"
                  )}
                />
              </div>

              {!boxRes ? (
                <div className="flex items-center gap-1">
                  <Button
                    type="button"
                    size="icon-sm"
                    variant="ghost"
                    disabled={disabled || checking || strokeCount === 0}
                    onClick={() => handleUndoBox(idx)}
                    title="Undo"
                  >
                    <Undo2 className="size-3.5" />
                  </Button>
                  <Button
                    type="button"
                    size="icon-sm"
                    variant="ghost"
                    disabled={disabled || checking || strokeCount === 0}
                    onClick={() => handleClearBox(idx)}
                    title="Clear"
                  >
                    <Eraser className="size-3.5" />
                  </Button>
                  {boxesStrokes.length > 1 && (
                    <Button
                      type="button"
                      size="icon-sm"
                      variant="ghost"
                      className="text-destructive hover:text-destructive"
                      disabled={disabled || checking}
                      onClick={() => handleRemoveBox(idx)}
                      title="Remove box"
                    >
                      <Trash2 className="size-3.5" />
                    </Button>
                  )}
                </div>
              ) : (
                <div className="flex flex-col items-center gap-0.5 text-center">
                  <span
                    className={cn(
                      "text-xs font-medium",
                      boxRes.matched
                        ? "text-emerald-600 dark:text-emerald-400"
                        : "text-rose-600 dark:text-rose-400"
                    )}
                  >
                    {boxRes.recognizedChar}
                  </span>
                  {boxRes.strokeWarning && (
                    <span className="text-[11px] text-rose-500">
                      {boxRes.strokeWarning}
                    </span>
                  )}
                </div>
              )}
            </div>
          );
        })}

        {!boxResults && boxesStrokes.length < MAX_BOXES && (
          <Button
            type="button"
            variant="outline"
            size="icon"
            disabled={disabled || checking}
            onClick={handleAddBox}
            className="border-dashed mb-7"
            title="Add box"
          >
            <Plus className="size-4" />
          </Button>
        )}
      </div>

      {!boxResults && (
        <div className="flex justify-center">
          <Button
            type="button"
            size="sm"
            disabled={disabled || checking || !allBoxesFilled}
            onClick={handleCheck}
          >
            {checking ? (
              <>
                <Loader2 className="size-4 animate-spin mr-1.5" />
                Checking...
              </>
            ) : (
              <>
                <Check className="size-4 mr-1.5" />
                Check
              </>
            )}
          </Button>
        </div>
      )}
    </div>
  );
}
