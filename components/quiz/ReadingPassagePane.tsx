"use client";

import { PromptText } from "@/components/quiz/PromptText";
import { QuizAudioPlayer } from "@/components/quiz/QuizAudioPlayer";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader } from "@/components/ui/card";
import { QuestionAudio } from "@/lib/adaptive-quiz";
import { cn } from "@/lib/utils";
import {
  BookOpen,
  ChevronDown,
  ChevronUp,
  Headphones,
  Highlighter,
} from "lucide-react";
import { useState } from "react";

interface ReadingPassagePaneProps {
  contextText: string | null;
  audio: QuestionAudio | null;
  audioPlaysUsed: number;
  onAudioPlayStarted: () => void;
  allowTranscript: boolean;
  sectionInfo?: { current: number; total: number } | null;
  highlightedParagraphs: number[];
  onToggleHighlight: (paraIdx: number) => void;
}

export function ReadingPassagePane({
  contextText,
  audio,
  audioPlaysUsed,
  onAudioPlayStarted,
  allowTranscript,
  sectionInfo,
  highlightedParagraphs,
  onToggleHighlight,
}: ReadingPassagePaneProps) {
  const [fontScale, setFontScale] = useState<"sm" | "base" | "lg">("sm");
  const [highlightMode, setHighlightMode] = useState(false);
  const [mobileOpen, setMobileOpen] = useState(true);

  const hasText = Boolean(contextText && contextText.trim().length > 0);
  const hasAudio = Boolean(audio);

  const titleLabel =
    hasText && hasAudio
      ? "Reading & Listening"
      : hasAudio
      ? "Listening"
      : "Reading Passage";

  const paragraphs = hasText
    ? contextText!
        .split(/\n{2,}/)
        .map((p) => p.trim())
        .filter(Boolean)
    : [];

  function decreaseFont() {
    setFontScale((prev) => (prev === "lg" ? "base" : "sm"));
  }

  function increaseFont() {
    setFontScale((prev) => (prev === "sm" ? "base" : "lg"));
  }

  return (
    <Card className="py-0 gap-0 overflow-hidden lg:sticky lg:top-20 lg:max-h-[calc(100vh-7.5rem)] flex flex-col">
      <CardHeader className="py-3 px-4 border-b bg-muted/30 shrink-0">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="flex items-center gap-2 min-w-0">
            {hasAudio && !hasText ? (
              <Headphones className="size-4 text-primary shrink-0" />
            ) : (
              <BookOpen className="size-4 text-primary shrink-0" />
            )}
            <span className="text-sm font-semibold truncate">{titleLabel}</span>
            {sectionInfo && sectionInfo.total > 1 && (
              <span className="rounded-full bg-primary/10 px-2 py-0.5 text-[11px] font-medium text-primary shrink-0">
                Q{sectionInfo.current}/{sectionInfo.total}
              </span>
            )}
          </div>

          <div className="flex items-center gap-1 shrink-0">
            {hasText && (
              <>
                <Button
                  type="button"
                  size="xs"
                  variant={highlightMode ? "default" : "outline"}
                  onClick={() => setHighlightMode((prev) => !prev)}
                  className="h-7 px-2 text-[11px]"
                  title="Toggle paragraph highlight mode"
                >
                  <Highlighter className="size-3 mr-1" />
                  Highlight
                </Button>
                <Button
                  type="button"
                  size="xs"
                  variant="ghost"
                  onClick={decreaseFont}
                  disabled={fontScale === "sm"}
                  className="h-7 px-1.5 text-[11px] font-medium"
                  aria-label="Decrease text size"
                >
                  A-
                </Button>
                <Button
                  type="button"
                  size="xs"
                  variant="ghost"
                  onClick={increaseFont}
                  disabled={fontScale === "lg"}
                  className="h-7 px-1.5 text-[11px] font-medium"
                  aria-label="Increase text size"
                >
                  A+
                </Button>
              </>
            )}
            <Button
              type="button"
              size="icon-sm"
              variant="ghost"
              onClick={() => setMobileOpen((prev) => !prev)}
              className="lg:hidden h-7 w-7"
              aria-label={mobileOpen ? "Collapse passage" : "Expand passage"}
            >
              {mobileOpen ? (
                <ChevronUp className="size-4" />
              ) : (
                <ChevronDown className="size-4" />
              )}
            </Button>
          </div>
        </div>
      </CardHeader>

      <CardContent
        className={cn(
          "p-4 space-y-4 overflow-y-auto",
          !mobileOpen && "hidden lg:block"
        )}
      >
        {audio && (
          <QuizAudioPlayer
            key={audio.key}
            audio={audio}
            playsUsed={audioPlaysUsed}
            onPlayStarted={onAudioPlayStarted}
            allowTranscript={allowTranscript}
          />
        )}

        {hasText && (
          <div className="space-y-3">
            {highlightMode && (
              <p className="text-[11px] text-amber-700 dark:text-amber-300">
                Click any paragraph to highlight or unhighlight it.
              </p>
            )}
            <div
              className={cn(
                "space-y-3 leading-relaxed text-foreground",
                fontScale === "sm" && "text-sm",
                fontScale === "base" && "text-base leading-[1.9]",
                fontScale === "lg" && "text-lg leading-[2.0]"
              )}
            >
              {paragraphs.map((para, idx) => {
                const isHighlighted = highlightedParagraphs.includes(idx);
                return (
                  <div
                    key={idx}
                    onClick={() => {
                      if (highlightMode) onToggleHighlight(idx);
                    }}
                    className={cn(
                      "rounded-md transition-colors",
                      highlightMode && "cursor-pointer hover:bg-amber-500/10 px-2 py-1 -mx-2",
                      isHighlighted &&
                        "bg-amber-500/20 px-2 py-1 -mx-2 border-l-2 border-amber-500"
                    )}
                  >
                    <PromptText text={para} enableUnderline={false} />
                  </div>
                );
              })}
            </div>
          </div>
        )}
      </CardContent>
    </Card>
  );
}
