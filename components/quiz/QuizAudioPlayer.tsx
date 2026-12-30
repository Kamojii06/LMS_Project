"use client";

import { PromptText } from "@/components/quiz/PromptText";
import { Button } from "@/components/ui/button";
import { useConstructUrl } from "@/hooks/use-construct-url";
import { QuestionAudio } from "@/lib/adaptive-quiz";
import { cn } from "@/lib/utils";
import {
  ChevronDown,
  ChevronUp,
  Headphones,
  Pause,
  Play,
  Volume2,
} from "lucide-react";
import { useEffect, useRef, useState } from "react";

interface QuizAudioPlayerProps {
  audio: QuestionAudio;
  playsUsed?: number;
  onPlayStarted?: () => void;
  allowTranscript?: boolean;
  compact?: boolean;
  className?: string;
}

const SPEED_OPTIONS = [0.75, 1, 1.25] as const;

function formatTime(seconds: number): string {
  if (!Number.isFinite(seconds) || seconds < 0) return "0:00";
  const mins = Math.floor(seconds / 60);
  const secs = Math.floor(seconds % 60);
  return `${mins}:${String(secs).padStart(2, "0")}`;
}

export function QuizAudioPlayer({
  audio,
  playsUsed = 0,
  onPlayStarted,
  allowTranscript = false,
  compact = false,
  className,
}: QuizAudioPlayerProps) {
  const src = useConstructUrl(audio.key);
  const audioRef = useRef<HTMLAudioElement | null>(null);
  const hasCountedCurrentRunRef = useRef(false);

  const [isPlaying, setIsPlaying] = useState(false);
  const [currentTime, setCurrentTime] = useState(0);
  const [duration, setDuration] = useState(0);
  const [playbackRate, setPlaybackRate] = useState<number>(1);
  const [showTranscript, setShowTranscript] = useState(false);

  const maxPlays = audio.maxPlays ?? null;
  const remainingPlays =
    maxPlays !== null ? Math.max(0, maxPlays - playsUsed) : null;
  const playLimitReached =
    maxPlays !== null && !isPlaying && playsUsed >= maxPlays;

  useEffect(() => {
    hasCountedCurrentRunRef.current = false;
    setIsPlaying(false);
    setCurrentTime(0);
    setDuration(0);
  }, [audio.key]);

  useEffect(() => {
    if (audioRef.current) {
      audioRef.current.playbackRate = playbackRate;
    }
  }, [playbackRate]);

  function togglePlay() {
    const el = audioRef.current;
    if (!el) return;
    if (isPlaying) {
      el.pause();
      return;
    }
    if (playLimitReached) return;

    if (
      (el.currentTime < 0.5 || el.ended) &&
      !hasCountedCurrentRunRef.current
    ) {
      hasCountedCurrentRunRef.current = true;
      onPlayStarted?.();
    }
    void el.play().catch(() => {
      setIsPlaying(false);
    });
  }

  function handleSeek(nextTime: number) {
    const el = audioRef.current;
    if (!el) return;
    el.currentTime = nextTime;
    setCurrentTime(nextTime);
  }

  function cycleSpeed() {
    const idx = SPEED_OPTIONS.indexOf(
      playbackRate as (typeof SPEED_OPTIONS)[number]
    );
    const next = SPEED_OPTIONS[(idx + 1) % SPEED_OPTIONS.length];
    setPlaybackRate(next);
  }

  return (
    <div
      className={cn(
        "rounded-lg border border-primary/25 bg-primary/[0.04] space-y-2.5",
        compact ? "p-2.5" : "p-3.5",
        className
      )}
    >
      <audio
        ref={audioRef}
        src={src}
        preload="metadata"
        onLoadedMetadata={(e) => setDuration(e.currentTarget.duration || 0)}
        onTimeUpdate={(e) => setCurrentTime(e.currentTarget.currentTime || 0)}
        onPlay={() => setIsPlaying(true)}
        onPause={() => setIsPlaying(false)}
        onEnded={() => {
          setIsPlaying(false);
          hasCountedCurrentRunRef.current = false;
        }}
      />

      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="flex items-center gap-1.5 min-w-0">
          <Headphones className="size-3.5 text-primary shrink-0" />
          <span className="text-xs font-medium text-foreground truncate">
            {audio.title?.trim() || "Listening Audio"}
          </span>
        </div>

        <div className="flex items-center gap-1.5 shrink-0">
          {maxPlays !== null && (
            <span
              className={cn(
                "rounded px-1.5 py-0.5 text-[10px] font-medium tabular-nums",
                remainingPlays === 0 && !isPlaying
                  ? "bg-muted text-muted-foreground"
                  : "bg-primary/15 text-primary"
              )}
            >
              {remainingPlays}/{maxPlays} plays left
            </span>
          )}
          <Button
            type="button"
            variant="ghost"
            size="xs"
            onClick={cycleSpeed}
            className="h-6 px-1.5 text-[11px] font-mono tabular-nums"
            title="Playback speed"
          >
            {playbackRate}×
          </Button>
        </div>
      </div>

      <div className="flex items-center gap-2.5">
        <Button
          type="button"
          size="icon-sm"
          variant={playLimitReached ? "secondary" : "default"}
          disabled={playLimitReached}
          onClick={togglePlay}
          aria-label={isPlaying ? "Pause audio" : "Play audio"}
          className="shrink-0 rounded-full"
        >
          {isPlaying ? (
            <Pause className="size-3.5" />
          ) : (
            <Play className="size-3.5 ml-0.5" />
          )}
        </Button>

        <input
          type="range"
          min={0}
          max={duration > 0 ? duration : 0}
          step={0.1}
          value={Math.min(currentTime, duration || 0)}
          onChange={(e) => handleSeek(Number(e.target.value))}
          disabled={duration <= 0}
          aria-label="Seek audio"
          className="flex-1 min-w-0 accent-primary cursor-pointer"
        />

        <span className="text-[11px] font-mono tabular-nums text-muted-foreground shrink-0">
          {formatTime(currentTime)} / {formatTime(duration)}
        </span>
      </div>

      {allowTranscript && audio.transcript?.trim() && (
        <div className="pt-1 border-t border-border/60">
          <button
            type="button"
            onClick={() => setShowTranscript((prev) => !prev)}
            className="inline-flex items-center gap-1 text-[11px] font-medium text-primary hover:underline cursor-pointer"
          >
            <Volume2 className="size-3" />
            {showTranscript ? "Hide Transcript" : "Show Transcript"}
            {showTranscript ? (
              <ChevronUp className="size-3" />
            ) : (
              <ChevronDown className="size-3" />
            )}
          </button>
          {showTranscript && (
            <div className="mt-2 rounded-md border bg-background/80 p-3 text-xs leading-relaxed text-foreground">
              <PromptText text={audio.transcript} enableUnderline={false} />
            </div>
          )}
        </div>
      )}
    </div>
  );
}
