"use client";

import { Button } from "@/components/ui/button";
import { useConstructUrl } from "@/hooks/use-construct-url";
import {
  clampQuestionImageWidth,
  QUESTION_IMAGE_MAX_WIDTH,
  QUESTION_IMAGE_MIN_WIDTH,
  QuestionImage,
} from "@/lib/adaptive-quiz";
import { renderDrawioToUrl } from "@/lib/drawio-renderer";
import { cn } from "@/lib/utils";
import { Loader2, RotateCcw } from "lucide-react";
import {
  KeyboardEvent,
  PointerEvent,
  useEffect,
  useRef,
  useState,
} from "react";

interface QuestionImageViewProps {
  image: QuestionImage;
  /** Shows the drag handles. Called with the new width (%) when released. */
  onWidthChange?: (width: number) => void;
  className?: string;
}

interface DrawioState {
  xml: string;
  attempt: number;
  url?: string;
  error?: string;
}

function useDrawioUrl(xml: string | null, attempt: number) {
  const [state, setState] = useState<DrawioState | null>(null);

  useEffect(() => {
    if (!xml) return;
    let cancelled = false;
    renderDrawioToUrl(xml).then(
      (url) => {
        if (!cancelled) setState({ xml, attempt, url });
      },
      (error: Error) => {
        if (!cancelled) setState({ xml, attempt, error: error.message });
      }
    );
    return () => {
      cancelled = true;
    };
  }, [xml, attempt]);

  // Ignore the result of a previous diagram while the new one is rendering.
  return state && state.xml === xml && state.attempt === attempt
    ? state
    : null;
}

// 2026-12-24: Shows the picture that belongs to a quiz question (uploaded file
// or rendered draw.io code). With `onWidthChange`, dragging either side edge
// resizes it. The picture is centred and its height follows its width, so it
// grows and shrinks evenly in both directions without being distorted.
export function QuestionImageView({
  image,
  onWidthChange,
  className,
}: QuestionImageViewProps) {
  const containerRef = useRef<HTMLDivElement>(null);
  const dragRef = useRef<{ startX: number; startWidth: number } | null>(null);
  const [dragWidth, setDragWidth] = useState<number | null>(null);
  const [attempt, setAttempt] = useState(0);
  const [failedSrc, setFailedSrc] = useState<string | null>(null);

  const fileUrl = useConstructUrl(image.kind === "file" ? image.key : "");
  const drawio = useDrawioUrl(
    image.kind === "drawio" ? image.xml : null,
    attempt
  );

  const src = image.kind === "file" ? fileUrl : drawio?.url;
  const error =
    drawio?.error ??
    (src && failedSrc === src ? "Could not load the image." : null);
  const width = dragWidth ?? image.width;

  function widthFromPointer(event: PointerEvent, side: "left" | "right") {
    const drag = dragRef.current;
    const containerWidth = containerRef.current?.clientWidth;
    if (!drag || !containerWidth) return null;
    const moved = (event.clientX - drag.startX) * (side === "right" ? 1 : -1);
    // Doubled because the centred picture grows on both sides at once, which
    // keeps the dragged edge under the pointer.
    return clampQuestionImageWidth(
      Math.max(
        QUESTION_IMAGE_MIN_WIDTH,
        drag.startWidth + ((moved * 2) / containerWidth) * 100
      )
    );
  }

  function handleKeyDown(event: KeyboardEvent, side: "left" | "right") {
    if (event.key !== "ArrowLeft" && event.key !== "ArrowRight") return;
    event.preventDefault();
    const outward = (event.key === "ArrowRight") === (side === "right");
    onWidthChange?.(clampQuestionImageWidth(image.width + (outward ? 5 : -5)));
  }

  if (error) {
    return (
      <div
        className={cn(
          "flex items-center justify-between gap-3 rounded-md border border-destructive/40 bg-destructive/10 px-3 py-2 text-xs font-normal text-destructive",
          className
        )}
      >
        <span>{error}</span>
        <Button
          type="button"
          variant="outline"
          size="sm"
          onClick={() => {
            setFailedSrc(null);
            setAttempt((prev) => prev + 1);
          }}
        >
          <RotateCcw className="size-3.5 mr-1" />
          Retry
        </Button>
      </div>
    );
  }

  return (
    <div ref={containerRef} className={cn("flex justify-center", className)}>
      <div className="relative" style={{ width: `${width}%` }}>
        {src ? (
          // Private, signed or generated URLs: next/image cannot optimise them.
          // eslint-disable-next-line @next/next/no-img-element
          <img
            src={src}
            alt="Question illustration"
            draggable={false}
            onError={() => setFailedSrc(src)}
            className="block h-auto w-full select-none rounded-md border border-border bg-white"
          />
        ) : (
          <div className="flex h-32 items-center justify-center rounded-md border border-dashed text-muted-foreground">
            <Loader2 className="size-4 animate-spin" />
          </div>
        )}

        {src && onWidthChange && (
          <>
            {(["left", "right"] as const).map((side) => (
              <div
                key={side}
                role="slider"
                tabIndex={0}
                aria-label={`Resize image from the ${side} edge`}
                aria-valuemin={QUESTION_IMAGE_MIN_WIDTH}
                aria-valuemax={QUESTION_IMAGE_MAX_WIDTH}
                aria-valuenow={width}
                onPointerDown={(e) => {
                  if (e.button !== 0) return;
                  e.preventDefault();
                  e.currentTarget.setPointerCapture(e.pointerId);
                  dragRef.current = { startX: e.clientX, startWidth: width };
                  setDragWidth(width);
                }}
                onPointerMove={(e) => {
                  const next = widthFromPointer(e, side);
                  if (next !== null) setDragWidth(next);
                }}
                onPointerUp={(e) => {
                  const next = widthFromPointer(e, side);
                  dragRef.current = null;
                  setDragWidth(null);
                  if (next !== null && next !== image.width) {
                    onWidthChange(next);
                  }
                }}
                onPointerCancel={() => {
                  dragRef.current = null;
                  setDragWidth(null);
                }}
                onKeyDown={(e) => handleKeyDown(e, side)}
                className={cn(
                  "group absolute inset-y-0 flex w-4 cursor-ew-resize touch-none items-center justify-center outline-none",
                  side === "left" ? "-left-2" : "-right-2"
                )}
              >
                <span className="h-10 max-h-[70%] w-1.5 rounded-full border border-background bg-primary transition-transform group-hover:scale-x-150 group-focus-visible:ring-3 group-focus-visible:ring-ring/50" />
              </div>
            ))}
            {dragWidth !== null && (
              <span className="pointer-events-none absolute right-3 top-2 rounded bg-foreground px-1.5 py-0.5 text-[11px] font-medium tabular-nums text-background">
                {width}%
              </span>
            )}
          </>
        )}
      </div>
    </div>
  );
}
