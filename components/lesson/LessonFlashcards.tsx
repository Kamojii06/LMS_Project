"use client";

import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Progress } from "@/components/ui/progress";
import type {
  FlashcardRubyPart,
  LessonFlashcard,
} from "@/lib/lesson-flashcards";
import { cn } from "@/lib/utils";
import {
  ArrowLeftRight,
  Check,
  ChevronLeft,
  ChevronRight,
  Eye,
  EyeOff,
  RotateCcw,
  RotateCw,
  Shuffle,
  Star,
  Volume2,
} from "lucide-react";
import {
  KeyboardEvent,
  MouseEvent,
  useEffect,
  useMemo,
  useState,
} from "react";

interface LessonFlashcardsProps {
  lessonId: string;
  cards: LessonFlashcard[];
  compact?: boolean;
}

type MasteryFilter = "all" | "learning" | "mastered";

function renderRubyParts(parts: FlashcardRubyPart[], showFurigana: boolean) {
  return parts.map((part, idx) =>
    part.reading && showFurigana ? (
      <ruby key={idx} className="furigana-ruby">
        {part.text}
        <rp>(</rp>
        <rt>{part.reading}</rt>
        <rp>)</rp>
      </ruby>
    ) : (
      <span key={idx}>{part.text}</span>
    )
  );
}

function getStorageKey(lessonId: string) {
  return `lms-lesson-flashcards-v1:${lessonId}`;
}

export function LessonFlashcards({
  lessonId,
  cards,
  compact = false,
}: LessonFlashcardsProps) {
  const [sectionFilter, setSectionFilter] = useState<string>("all");
  const [masteryFilter, setMasteryFilter] = useState<MasteryFilter>("all");
  const [showFurigana, setShowFurigana] = useState(true);
  const [reverseMode, setReverseMode] = useState(false); // false = JP -> VI, true = VI -> JP
  const [isFlipped, setIsFlipped] = useState(false);
  const [currentIndex, setCurrentIndex] = useState(0);
  const [shuffledOrder, setShuffledOrder] = useState<string[] | null>(null);
  const [masteredIds, setMasteredIds] = useState<Record<string, boolean>>({});
  const [canSpeak, setCanSpeak] = useState(false);

  useEffect(() => {
    setCanSpeak(
      typeof window !== "undefined" && "speechSynthesis" in window
    );
    try {
      const saved = localStorage.getItem(getStorageKey(lessonId));
      if (saved) {
        const parsed = JSON.parse(saved);
        if (parsed && typeof parsed === "object") {
          setMasteredIds(parsed as Record<string, boolean>);
        }
      }
    } catch {
      // Ignore storage errors
    }
  }, [lessonId]);

  function persistMastered(next: Record<string, boolean>) {
    setMasteredIds(next);
    try {
      localStorage.setItem(getStorageKey(lessonId), JSON.stringify(next));
    } catch {
      // Ignore storage errors
    }
  }

  const sections = useMemo(() => {
    const seen = new Set<string>();
    const list: string[] = [];
    for (const c of cards) {
      if (c.section && !seen.has(c.section)) {
        seen.add(c.section);
        list.push(c.section);
      }
    }
    return list;
  }, [cards]);

  const cardById = useMemo(() => {
    const m = new Map<string, LessonFlashcard>();
    for (const c of cards) m.set(c.id, c);
    return m;
  }, [cards]);

  const orderedCards = useMemo(() => {
    if (!shuffledOrder) return cards;
    const out: LessonFlashcard[] = [];
    for (const id of shuffledOrder) {
      const c = cardById.get(id);
      if (c) out.push(c);
    }
    return out.length === cards.length ? out : cards;
  }, [cards, cardById, shuffledOrder]);

  const filteredCards = useMemo(() => {
    return orderedCards.filter((c) => {
      if (sectionFilter !== "all" && c.section !== sectionFilter) return false;
      const done = Boolean(masteredIds[c.id]);
      if (masteryFilter === "mastered" && !done) return false;
      if (masteryFilter === "learning" && done) return false;
      return true;
    });
  }, [orderedCards, sectionFilter, masteryFilter, masteredIds]);

  const totalCount = cards.length;
  const masteredCount = useMemo(
    () => cards.filter((c) => masteredIds[c.id]).length,
    [cards, masteredIds]
  );
  const learningCount = totalCount - masteredCount;
  const masteredPct =
    totalCount > 0 ? Math.round((masteredCount / totalCount) * 100) : 0;

  const safeIndex =
    filteredCards.length > 0
      ? Math.min(currentIndex, filteredCards.length - 1)
      : 0;
  const currentCard = filteredCards[safeIndex] ?? null;

  function goTo(nextIdx: number) {
    if (filteredCards.length === 0) return;
    const wrapped = (nextIdx + filteredCards.length) % filteredCards.length;
    setCurrentIndex(wrapped);
    setIsFlipped(false);
  }

  function handleSpeak(e: MouseEvent<HTMLButtonElement>, text: string) {
    e.stopPropagation();
    if (!canSpeak || !text) return;
    try {
      window.speechSynthesis.cancel();
      const cleaned = text.replace(/\s*\/\s*/g, "、").trim();
      const utter = new SpeechSynthesisUtterance(cleaned);
      utter.lang = "ja-JP";
      utter.rate = 0.9;
      window.speechSynthesis.speak(utter);
    } catch {
      // Ignore synthesis errors
    }
  }

  function handleShuffle() {
    const ids = cards.map((c) => c.id);
    for (let i = ids.length - 1; i > 0; i--) {
      const j = Math.floor(Math.random() * (i + 1));
      [ids[i], ids[j]] = [ids[j], ids[i]];
    }
    setShuffledOrder(ids);
    setCurrentIndex(0);
    setIsFlipped(false);
  }

  function handleResetProgress() {
    persistMastered({});
    setMasteryFilter("all");
    setCurrentIndex(0);
    setIsFlipped(false);
  }

  function handleMark(mastered: boolean) {
    if (!currentCard) return;
    const next = { ...masteredIds };
    if (mastered) next[currentCard.id] = true;
    else delete next[currentCard.id];
    persistMastered(next);

    if (masteryFilter === "all") {
      goTo(safeIndex + 1);
    } else {
      setIsFlipped(false);
      setCurrentIndex((prev) =>
        Math.min(prev, Math.max(0, filteredCards.length - 2))
      );
    }
  }

  function handleKeyDown(e: KeyboardEvent<HTMLDivElement>) {
    if (e.key === " " || e.key === "Enter") {
      e.preventDefault();
      setIsFlipped((v) => !v);
    } else if (e.key === "ArrowLeft") {
      e.preventDefault();
      goTo(safeIndex - 1);
    } else if (e.key === "ArrowRight") {
      e.preventDefault();
      goTo(safeIndex + 1);
    }
  }

  const showingJp = !reverseMode ? !isFlipped : isFlipped;
  const currentMastered = currentCard ? Boolean(masteredIds[currentCard.id]) : false;

  return (
    <div className="rounded-xl border bg-card/80 p-4 space-y-3.5 shadow-sm">
      {/* Header */}
      <div className="flex items-center justify-between gap-2">
        <div className="min-w-0">
          <h3 className="text-sm font-semibold text-foreground leading-none">
            Flashcard từ vựng
          </h3>
          <p className="text-[11px] text-muted-foreground mt-1">
            Đã thuộc {masteredCount}/{totalCount} từ ({masteredPct}%)
          </p>
        </div>

        <div className="flex items-center gap-1 shrink-0">
          <Button
            type="button"
            variant={showFurigana ? "secondary" : "ghost"}
            size="icon-sm"
            onClick={() => setShowFurigana((v) => !v)}
            title={showFurigana ? "Ẩn Furigana" : "Hiện Furigana"}
          >
            {showFurigana ? (
              <Eye className="size-3.5" />
            ) : (
              <EyeOff className="size-3.5" />
            )}
          </Button>
          <Button
            type="button"
            variant={reverseMode ? "secondary" : "ghost"}
            size="icon-sm"
            onClick={() => {
              setReverseMode((v) => !v);
              setIsFlipped(false);
            }}
            title={
              reverseMode
                ? "Đang xem: Nghĩa → Nhật"
                : "Đang xem: Nhật → Nghĩa"
            }
          >
            <ArrowLeftRight className="size-3.5" />
          </Button>
          <Button
            type="button"
            variant="ghost"
            size="icon-sm"
            onClick={handleShuffle}
            title="Trộn thẻ ngẫu nhiên"
          >
            <Shuffle className="size-3.5" />
          </Button>
          <Button
            type="button"
            variant="ghost"
            size="icon-sm"
            onClick={handleResetProgress}
            title="Đặt lại tiến độ thuộc"
            disabled={masteredCount === 0}
          >
            <RotateCcw className="size-3.5" />
          </Button>
        </div>
      </div>

      <Progress value={masteredPct} className="h-1.5" />

      {/* Section Filter (only when >1 section) */}
      {sections.length > 1 && (
        <div className="flex flex-wrap gap-1.5">
          <button
            type="button"
            onClick={() => {
              setSectionFilter("all");
              setCurrentIndex(0);
              setIsFlipped(false);
            }}
            className={cn(
              "rounded-full border px-2.5 py-0.5 text-[11px] font-medium transition-colors",
              sectionFilter === "all"
                ? "bg-primary text-primary-foreground border-primary"
                : "bg-muted/40 text-muted-foreground hover:text-foreground border-border"
            )}
          >
            Tất cả
          </button>
          {sections.map((sec, idx) => {
            const shortLabel = sec.includes(":")
              ? sec.split(":")[0].trim()
              : `Phần ${idx + 1}`;
            return (
              <button
                key={sec}
                type="button"
                onClick={() => {
                  setSectionFilter(sec);
                  setCurrentIndex(0);
                  setIsFlipped(false);
                }}
                title={sec}
                className={cn(
                  "rounded-full border px-2.5 py-0.5 text-[11px] font-medium transition-colors truncate max-w-[140px]",
                  sectionFilter === sec
                    ? "bg-primary text-primary-foreground border-primary"
                    : "bg-muted/40 text-muted-foreground hover:text-foreground border-border"
                )}
              >
                {shortLabel}
              </button>
            );
          })}
        </div>
      )}

      {/* Mastery Filter Pills */}
      <div className="flex flex-wrap gap-1.5">
        {(
          [
            { key: "all", label: `Tất cả (${totalCount})` },
            { key: "learning", label: `Chưa thuộc (${learningCount})` },
            { key: "mastered", label: `Đã thuộc (${masteredCount})` },
          ] as { key: MasteryFilter; label: string }[]
        ).map((tab) => (
          <button
            key={tab.key}
            type="button"
            onClick={() => {
              setMasteryFilter(tab.key);
              setCurrentIndex(0);
              setIsFlipped(false);
            }}
            className={cn(
              "rounded-md px-2 py-1 text-[11px] font-medium transition-colors",
              masteryFilter === tab.key
                ? "bg-secondary text-foreground border border-border"
                : "text-muted-foreground hover:text-foreground hover:bg-muted/50"
            )}
          >
            {tab.label}
          </button>
        ))}
      </div>

      {/* Flip Card */}
      {currentCard ? (
        <div
          role="button"
          tabIndex={0}
          onClick={() => setIsFlipped((v) => !v)}
          onKeyDown={handleKeyDown}
          aria-label="Lật thẻ flashcard"
          className={cn(
            "relative flex flex-col justify-between rounded-xl border-2 p-5 cursor-pointer select-none transition-all outline-none focus-visible:ring-2 focus-visible:ring-primary/50",
            compact ? "min-h-[210px]" : "min-h-[260px]",
            isFlipped
              ? "border-primary/40 bg-primary/[0.04] dark:bg-primary/[0.08]"
              : currentMastered
              ? "border-emerald-500/40 bg-emerald-500/[0.04]"
              : "border-border bg-background hover:border-primary/35"
          )}
        >
          {/* Card Top Badges */}
          <div className="flex items-center justify-between gap-2">
            <div className="flex items-center gap-1.5 flex-wrap">
              <Badge variant="outline" className="text-[10px] font-medium">
                {showingJp ? "日本語" : "Nghĩa tiếng Việt"}
              </Badge>
              {currentCard.pos && (
                <Badge variant="secondary" className="text-[10px]">
                  {currentCard.pos}
                </Badge>
              )}
              {currentCard.important && (
                <Star className="size-3.5 fill-amber-400 text-amber-400" />
              )}
              {currentMastered && (
                <Badge className="text-[10px] bg-emerald-600 text-white hover:bg-emerald-600">
                  Đã thuộc
                </Badge>
              )}
            </div>

            {canSpeak && showingJp && (
              <Button
                type="button"
                variant="ghost"
                size="icon-sm"
                onClick={(e) => handleSpeak(e, currentCard.reading || currentCard.term)}
                title="Nghe phát âm tiếng Nhật"
                className="shrink-0"
              >
                <Volume2 className="size-4 text-primary" />
              </Button>
            )}
          </div>

          {/* Card Center Content */}
          <div className="flex flex-col items-center justify-center text-center my-4 space-y-2.5">
            {showingJp ? (
              <>
                <div
                  className={cn(
                    "font-bold text-foreground tracking-wide leading-snug",
                    compact ? "text-2xl" : "text-3xl"
                  )}
                >
                  {renderRubyParts(currentCard.termParts, showFurigana)}
                </div>
                {isFlipped && currentCard.reading && (
                  <p className="text-xs text-muted-foreground bg-muted px-2.5 py-0.5 rounded-full">
                    {currentCard.reading}
                  </p>
                )}
              </>
            ) : (
              <>
                {currentCard.reading && (
                  <p className="text-xs text-muted-foreground bg-muted px-2.5 py-0.5 rounded-full">
                    {currentCard.reading}
                  </p>
                )}
                <p
                  className={cn(
                    "font-semibold text-foreground leading-snug",
                    compact ? "text-lg" : "text-xl"
                  )}
                >
                  {currentCard.meaning}
                </p>
              </>
            )}

            {isFlipped && currentCard.exampleParts && currentCard.exampleParts.length > 0 && (
              <div className="pt-2 border-t border-border/60 w-full">
                <p className="text-xs text-muted-foreground leading-relaxed">
                  {renderRubyParts(currentCard.exampleParts, showFurigana)}
                </p>
              </div>
            )}
          </div>

          {/* Card Bottom Hint */}
          <div className="flex items-center justify-center gap-1.5 text-[11px] text-muted-foreground">
            <RotateCw className="size-3" />
            <span>Nhấn để lật thẻ</span>
          </div>
        </div>
      ) : (
        <div className="rounded-xl border border-dashed p-6 text-center space-y-2">
          <p className="text-sm font-medium text-foreground">
            {masteryFilter === "learning"
              ? "Bạn đã đánh dấu thuộc hết từ trong mục này!"
              : "Chưa có thẻ nào trong bộ lọc này."}
          </p>
          <Button
            type="button"
            variant="outline"
            size="sm"
            onClick={() => {
              setMasteryFilter("all");
              setCurrentIndex(0);
            }}
          >
            Xem tất cả thẻ
          </Button>
        </div>
      )}

      {/* Self-assessment + Navigation */}
      {currentCard && (
        <div className="space-y-2.5">
          <div className="grid grid-cols-2 gap-2">
            <Button
              type="button"
              variant="outline"
              size="sm"
              onClick={() => handleMark(false)}
              className="text-xs"
            >
              <RotateCcw className="size-3.5 mr-1.5 text-amber-500" />
              Cần ôn lại
            </Button>
            <Button
              type="button"
              size="sm"
              onClick={() => handleMark(true)}
              className="text-xs bg-emerald-600 hover:bg-emerald-700 text-white"
            >
              <Check className="size-3.5 mr-1.5" />
              Đã thuộc
            </Button>
          </div>

          <div className="flex items-center justify-between gap-2 pt-1">
            <Button
              type="button"
              variant="ghost"
              size="sm"
              onClick={() => goTo(safeIndex - 1)}
              className="h-8 px-2 text-xs"
            >
              <ChevronLeft className="size-4 mr-1" />
              Trước
            </Button>
            <span className="text-xs font-medium text-muted-foreground tabular-nums">
              {safeIndex + 1} / {filteredCards.length}
            </span>
            <Button
              type="button"
              variant="ghost"
              size="sm"
              onClick={() => goTo(safeIndex + 1)}
              className="h-8 px-2 text-xs"
            >
              Sau
              <ChevronRight className="size-4 ml-1" />
            </Button>
          </div>
        </div>
      )}
    </div>
  );
}
