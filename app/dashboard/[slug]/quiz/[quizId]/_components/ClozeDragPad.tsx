"use client";

import { PromptText } from "@/components/quiz/PromptText";
import { Button } from "@/components/ui/button";
import {
  ClozeBlankToken,
  evaluateClozeAnswers,
  parseClozePrompt,
  parseFuriganaParts,
  resolveClozeWordBanks,
  serializeClozeAnswers,
} from "@/lib/adaptive-quiz";
import { cn } from "@/lib/utils";
import {
  closestCenter,
  DndContext,
  DragEndEvent,
  DragOverlay,
  DragStartEvent,
  KeyboardSensor,
  PointerSensor,
  TouchSensor,
  useDraggable,
  useDroppable,
  useSensor,
  useSensors,
} from "@dnd-kit/core";
import { Check, GripHorizontal, RotateCcw, X } from "lucide-react";
import { useCallback, useEffect, useMemo, useState } from "react";

interface ClozeDragPadProps {
  questionText: string;
  wordBank: string[];
  vocabBank?: string[];
  grammarBank?: string[];
  expectedAnswer: string;
  disabled?: boolean;
  onResult: (result: {
    isCorrect: boolean;
    answersJson: string;
    correctBlanks: number;
    totalBlanks: number;
  }) => void;
}

interface BankChipItem {
  chipIndex: number;
  text: string;
  category: "vocab" | "grammar" | "shared";
}

function shuffleArray<T>(items: T[]): T[] {
  const arr = [...items];
  for (let i = arr.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [arr[i], arr[j]] = [arr[j], arr[i]];
  }
  return arr;
}

function isCategoryCompatible(
  chipCategory: "vocab" | "grammar" | "shared" | undefined,
  blankKind: "vocab" | "grammar"
): boolean {
  if (!chipCategory || chipCategory === "shared") return true;
  return chipCategory === blankKind;
}

function renderInlineFurigana(text: string) {
  return parseFuriganaParts(text).map((part, idx) =>
    part.reading ? (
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

function PlacedClozeChip({
  slotIndex,
  chipIndex,
  text,
  blankLabel,
  blankKind,
  disabled,
  slotStatus,
  expectedText,
  onRemove,
}: {
  slotIndex: number;
  chipIndex: number;
  text: string;
  blankLabel: string;
  blankKind: "vocab" | "grammar";
  disabled: boolean;
  slotStatus: "neutral" | "correct" | "wrong";
  expectedText?: string;
  onRemove: () => void;
}) {
  const { attributes, listeners, setNodeRef, isDragging } = useDraggable({
    id: `cloze-slot-item-${slotIndex}`,
    disabled,
    data: { source: "slot", fromSlot: slotIndex, chipIndex },
  });
  const isVocab = blankKind === "vocab";

  return (
    <span
      ref={setNodeRef}
      {...attributes}
      {...listeners}
      title={
        slotStatus === "wrong" && expectedText
          ? `Expected: ${expectedText}`
          : undefined
      }
      className={cn(
        "inline-flex items-center gap-1 rounded-md border px-2 py-0.5 text-sm font-medium shadow-xs transition-colors select-none leading-snug",
        !disabled && "cursor-grab active:cursor-grabbing touch-none",
        isDragging && "opacity-30",
        slotStatus === "correct"
          ? "border-emerald-500 bg-emerald-500/15 text-emerald-900 dark:text-emerald-200"
          : slotStatus === "wrong"
          ? "border-rose-500 bg-rose-500/15 text-rose-900 dark:text-rose-200"
          : isVocab
          ? "border-amber-500/70 bg-amber-500/10 text-amber-800 dark:text-amber-300 hover:border-amber-500"
          : "border-primary/70 bg-primary/10 text-primary hover:border-primary"
      )}
    >
      <span
        className={cn(
          "text-[10px] font-bold shrink-0",
          slotStatus === "correct"
            ? "text-emerald-700 dark:text-emerald-300"
            : slotStatus === "wrong"
            ? "text-rose-700 dark:text-rose-300"
            : isVocab
            ? "text-amber-600 dark:text-amber-400"
            : "text-primary"
        )}
      >
        {blankLabel}
      </span>
      <span>{renderInlineFurigana(text)}</span>
      {!disabled && (
        <button
          type="button"
          onPointerDown={(e) => e.stopPropagation()}
          onClick={(e) => {
            e.stopPropagation();
            onRemove();
          }}
          aria-label={`Remove ${text}`}
          className={cn(
            "ml-0.5 rounded p-0.5 cursor-pointer",
            slotStatus === "neutral" && isVocab
              ? "text-amber-700/70 dark:text-amber-300/70 hover:bg-amber-500/20 hover:text-amber-900 dark:hover:text-amber-100"
              : slotStatus === "neutral"
              ? "text-primary/70 hover:bg-primary/20 hover:text-primary"
              : "text-muted-foreground hover:bg-muted hover:text-foreground"
          )}
        >
          <X className="size-3" />
        </button>
      )}
    </span>
  );
}

function ClozeDropSlot({
  blank,
  placedChipIndex,
  chipTextByIndex,
  activeChipCategory,
  isFocused,
  disabled,
  slotStatus,
  expectedText,
  onSelectSlot,
  onRemove,
}: {
  blank: ClozeBlankToken;
  placedChipIndex: number | null;
  chipTextByIndex: Map<number, string>;
  activeChipCategory?: "vocab" | "grammar" | "shared";
  isFocused: boolean;
  disabled: boolean;
  slotStatus: "neutral" | "correct" | "wrong";
  expectedText?: string;
  onSelectSlot: () => void;
  onRemove: () => void;
}) {
  const isDropBlocked =
    activeChipCategory !== undefined &&
    !isCategoryCompatible(activeChipCategory, blank.kind);

  const { setNodeRef, isOver } = useDroppable({
    id: `cloze-slot-${blank.index}`,
    disabled: disabled || isDropBlocked,
    data: { target: "slot", slotIndex: blank.index },
  });

  const placedText =
    placedChipIndex !== null ? chipTextByIndex.get(placedChipIndex) ?? "" : "";
  const isVocab = blank.kind === "vocab";

  const slotBody = (
    <span
      ref={setNodeRef}
      onClick={!disabled ? onSelectSlot : undefined}
      className={cn(
        "inline-flex items-center justify-center align-middle transition-all",
        !disabled && "cursor-pointer",
        placedChipIndex !== null
          ? "mx-0.5 my-0.5"
          : isVocab
          ? "mx-0.5 my-0.5 min-w-[78px] min-h-[30px] rounded-md border border-dashed border-amber-500/70 bg-amber-500/10 px-2 py-0.5 text-xs font-semibold text-amber-700 dark:text-amber-300"
          : "mx-1 my-0.5 min-w-[78px] min-h-[30px] rounded-md border border-dashed border-primary/70 bg-primary/10 px-2 py-0.5 text-xs font-semibold text-primary",
        isFocused &&
          !disabled &&
          (isVocab
            ? "ring-2 ring-amber-500/50 border-amber-500 bg-amber-500/15"
            : "ring-2 ring-primary/50 border-primary bg-primary/15"),
        isOver &&
          !disabled &&
          !isDropBlocked &&
          (isVocab
            ? "border-solid border-amber-500 bg-amber-500/20 ring-2 ring-amber-500/45 scale-[1.03]"
            : "border-solid border-primary bg-primary/20 ring-2 ring-primary/45 scale-[1.03]")
      )}
    >
      {placedChipIndex !== null ? (
        <PlacedClozeChip
          slotIndex={blank.index}
          chipIndex={placedChipIndex}
          text={placedText}
          blankLabel={blank.label}
          blankKind={blank.kind}
          disabled={disabled}
          slotStatus={slotStatus}
          expectedText={expectedText}
          onRemove={onRemove}
        />
      ) : (
        <span className="select-none">{blank.label}</span>
      )}
    </span>
  );

  if (isVocab) {
    return (
      <span className="inline-flex items-center align-middle mx-0.5">
        <span
          aria-hidden="true"
          className="text-amber-600/80 dark:text-amber-400/80 font-semibold select-none"
        >
          【
        </span>
        {slotBody}
        <span
          aria-hidden="true"
          className="text-amber-600/80 dark:text-amber-400/80 font-semibold select-none"
        >
          】
        </span>
      </span>
    );
  }

  return slotBody;
}

function ClozeBankChip({
  item,
  placedLabel,
  disabled,
  onClick,
}: {
  item: BankChipItem;
  placedLabel: string | null;
  disabled: boolean;
  onClick: () => void;
}) {
  const isPlaced = placedLabel !== null;
  const { attributes, listeners, setNodeRef, isDragging } = useDraggable({
    id: `cloze-bank-${item.chipIndex}`,
    disabled,
    data: { source: "bank", chipIndex: item.chipIndex },
  });

  return (
    <button
      ref={setNodeRef}
      type="button"
      disabled={disabled}
      onClick={onClick}
      {...attributes}
      {...listeners}
      className={cn(
        "group inline-flex items-center gap-1.5 rounded-lg border px-2.5 py-1.5 text-sm transition-all select-none",
        !disabled && "cursor-grab active:cursor-grabbing touch-none",
        isDragging && "opacity-35 scale-[0.97]",
        isPlaced
          ? item.category === "vocab"
            ? "border-dashed border-amber-500/30 bg-amber-500/[0.04] text-amber-700/60 dark:text-amber-300/60 opacity-70 hover:opacity-90"
            : item.category === "grammar"
            ? "border-dashed border-primary/30 bg-primary/[0.04] text-primary/60 opacity-70 hover:opacity-90"
            : "border-dashed border-border bg-muted/35 text-muted-foreground opacity-60 hover:opacity-85"
          : item.category === "vocab"
          ? "border-amber-500/35 bg-background hover:border-amber-500 hover:bg-amber-500/10 text-foreground shadow-xs"
          : item.category === "grammar"
          ? "border-primary/35 bg-background hover:border-primary hover:bg-primary/10 text-foreground shadow-xs"
          : "border-border bg-background hover:border-primary hover:bg-accent/40 text-foreground shadow-xs"
      )}
    >
      {!disabled && !isPlaced && (
        <GripHorizontal className="size-3 shrink-0 text-muted-foreground/50 group-hover:text-muted-foreground" />
      )}
      <span className="leading-snug">{renderInlineFurigana(item.text)}</span>
      {isPlaced && (
        <span
          className={cn(
            "rounded px-1.5 py-0.5 text-[10px] font-semibold",
            item.category === "vocab"
              ? "bg-amber-500/20 text-amber-700 dark:text-amber-300"
              : "bg-primary/10 text-primary"
          )}
        >
          {placedLabel}
        </span>
      )}
    </button>
  );
}

function ClozeBankDropZone({
  children,
  disabled,
}: {
  children: React.ReactNode;
  disabled: boolean;
}) {
  const { setNodeRef, isOver } = useDroppable({
    id: "cloze-bank",
    disabled,
    data: { target: "bank" },
  });

  return (
    <div
      ref={setNodeRef}
      className={cn(
        "rounded-lg border border-dashed p-3.5 transition-colors",
        isOver && !disabled
          ? "border-primary bg-primary/5"
          : "border-border/70 bg-muted/15"
      )}
    >
      {children}
    </div>
  );
}

export function ClozeDragPad({
  questionText,
  wordBank,
  vocabBank,
  grammarBank,
  expectedAnswer,
  disabled = false,
  onResult,
}: ClozeDragPadProps) {
  const parsed = useMemo(() => parseClozePrompt(questionText), [questionText]);
  const [categorizedItems] = useState<{
    vocabItems: BankChipItem[];
    grammarItems: BankChipItem[];
    sharedItems: BankChipItem[];
  }>(() => {
    const hasExplicitSplit =
      (vocabBank?.length ?? 0) > 0 || (grammarBank?.length ?? 0) > 0;
    const resolved = resolveClozeWordBanks(
      questionText,
      expectedAnswer,
      hasExplicitSplit
        ? {
            vocabBank: vocabBank ?? [],
            grammarBank: grammarBank ?? [],
          }
        : wordBank
    );

    let nextIndex = 0;
    const toItems = (
      words: string[],
      category: "vocab" | "grammar" | "shared"
    ): BankChipItem[] =>
      shuffleArray(
        words.map((text) => ({
          chipIndex: nextIndex++,
          text,
          category,
        }))
      );

    return {
      vocabItems: toItems(resolved.vocabBank, "vocab"),
      grammarItems: toItems(resolved.grammarBank, "grammar"),
      sharedItems: toItems(resolved.sharedBank, "shared"),
    };
  });

  const { vocabItems, grammarItems, sharedItems } = categorizedItems;

  const chipTextByIndex = useMemo(() => {
    const map = new Map<number, string>();
    for (const item of [...vocabItems, ...grammarItems, ...sharedItems]) {
      map.set(item.chipIndex, item.text);
    }
    return map;
  }, [vocabItems, grammarItems, sharedItems]);

  const chipCategoryByIndex = useMemo(() => {
    const map = new Map<number, "vocab" | "grammar" | "shared">();
    for (const item of [...vocabItems, ...grammarItems, ...sharedItems]) {
      map.set(item.chipIndex, item.category);
    }
    return map;
  }, [vocabItems, grammarItems, sharedItems]);

  const [slots, setSlots] = useState<Array<number | null>>(() =>
    Array.from({ length: parsed.blanks.length }, () => null)
  );
  const [selectedSlotIndex, setSelectedSlotIndex] = useState<number | null>(
    null
  );
  const [activeChipIndex, setActiveChipIndex] = useState<number | null>(null);

  const filledCount = slots.filter((s) => s !== null).length;
  const totalBlanks = parsed.blanks.length;
  const allFilled = totalBlanks > 0 && filledCount === totalBlanks;
  const anyFilled = filledCount > 0;

  const hasVocabBlanks = parsed.blanks.some((b) => b.kind === "vocab");
  const hasGrammarBlanks = parsed.blanks.some((b) => b.kind === "grammar");

  const submittedList = useMemo(
    () =>
      slots.map((chipIdx) =>
        chipIdx !== null ? chipTextByIndex.get(chipIdx) ?? "" : ""
      ),
    [slots, chipTextByIndex]
  );

  const evaluation = useMemo(
    () => evaluateClozeAnswers(submittedList, expectedAnswer),
    [submittedList, expectedAnswer]
  );

  const placedLabelByChip = useMemo(() => {
    const map = new Map<number, string>();
    slots.forEach((chipIdx, slotIdx) => {
      if (chipIdx !== null) {
        map.set(chipIdx, parsed.blanks[slotIdx]?.label ?? String(slotIdx + 1));
      }
    });
    return map;
  }, [slots, parsed.blanks]);

  const sensors = useSensors(
    useSensor(PointerSensor, { activationConstraint: { distance: 4 } }),
    useSensor(TouchSensor, {
      activationConstraint: { delay: 120, tolerance: 5 },
    }),
    useSensor(KeyboardSensor)
  );

  const handleCheck = useCallback(() => {
    if (disabled || !allFilled) return;
    const answersJson = serializeClozeAnswers(submittedList);
    const evalRes = evaluateClozeAnswers(answersJson, expectedAnswer);
    onResult({
      isCorrect: evalRes.isCorrect,
      answersJson,
      correctBlanks: evalRes.correctCount,
      totalBlanks: evalRes.totalBlanks,
    });
  }, [disabled, allFilled, submittedList, expectedAnswer, onResult]);

  useEffect(() => {
    if (disabled || !allFilled) return;
    function onKeyDown(e: KeyboardEvent) {
      const target = e.target as HTMLElement | null;
      if (
        target &&
        (target.tagName === "INPUT" ||
          target.tagName === "TEXTAREA" ||
          target.isContentEditable)
      ) {
        return;
      }
      if (e.key === "Enter") {
        e.preventDefault();
        handleCheck();
      }
    }
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [disabled, allFilled, handleCheck]);

  function handleDragStart(event: DragStartEvent) {
    const chipIdx = event.active.data.current?.chipIndex as number | undefined;
    setActiveChipIndex(typeof chipIdx === "number" ? chipIdx : null);
  }

  function handleDragEnd(event: DragEndEvent) {
    setActiveChipIndex(null);
    if (disabled) return;

    const { active, over } = event;
    if (!over) return;

    const source = active.data.current?.source as "bank" | "slot" | undefined;
    const chipIndex = active.data.current?.chipIndex as number | undefined;
    const fromSlot = active.data.current?.fromSlot as number | undefined;
    const target = over.data.current?.target as "slot" | "bank" | undefined;

    if (typeof chipIndex !== "number" || !source || !target) return;

    if (target === "bank") {
      if (source === "slot" && typeof fromSlot === "number") {
        setSlots((prev) => {
          const next = [...prev];
          next[fromSlot] = null;
          return next;
        });
      }
      return;
    }

    const toSlot = over.data.current?.slotIndex as number | undefined;
    if (typeof toSlot !== "number" || toSlot < 0 || toSlot >= totalBlanks) {
      return;
    }

    const draggedCategory = chipCategoryByIndex.get(chipIndex);
    const targetKind = parsed.blanks[toSlot]?.kind;
    if (!targetKind || !isCategoryCompatible(draggedCategory, targetKind)) {
      return;
    }

    setSlots((prev) => {
      const next = [...prev];
      const existingAtTarget = next[toSlot];

      if (source === "slot" && typeof fromSlot === "number") {
        if (fromSlot === toSlot) return prev;
        if (existingAtTarget !== null) {
          const displacedCategory = chipCategoryByIndex.get(existingAtTarget);
          const sourceKind = parsed.blanks[fromSlot]?.kind;
          if (
            !sourceKind ||
            !isCategoryCompatible(displacedCategory, sourceKind)
          ) {
            return prev;
          }
        }
        next[toSlot] = chipIndex;
        next[fromSlot] = existingAtTarget;
        return next;
      }

      const oldSlot = next.indexOf(chipIndex);
      if (oldSlot !== -1) {
        if (oldSlot === toSlot) return prev;
        if (existingAtTarget !== null) {
          const displacedCategory = chipCategoryByIndex.get(existingAtTarget);
          const sourceKind = parsed.blanks[oldSlot]?.kind;
          if (
            !sourceKind ||
            !isCategoryCompatible(displacedCategory, sourceKind)
          ) {
            return prev;
          }
        }
        next[toSlot] = chipIndex;
        next[oldSlot] = existingAtTarget;
        return next;
      }

      next[toSlot] = chipIndex;
      return next;
    });
    setSelectedSlotIndex(null);
  }

  function handleBankClick(chipIndex: number) {
    if (disabled) return;
    setSlots((prev) => {
      const existingIdx = prev.indexOf(chipIndex);
      if (existingIdx !== -1) {
        const next = [...prev];
        next[existingIdx] = null;
        return next;
      }
      const category = chipCategoryByIndex.get(chipIndex);
      if (
        selectedSlotIndex !== null &&
        selectedSlotIndex >= 0 &&
        selectedSlotIndex < totalBlanks
      ) {
        const selectedKind = parsed.blanks[selectedSlotIndex]?.kind;
        if (selectedKind && isCategoryCompatible(category, selectedKind)) {
          const next = [...prev];
          next[selectedSlotIndex] = chipIndex;
          return next;
        }
      }
      let targetIdx = -1;
      if (category === "vocab" || category === "grammar") {
        targetIdx = prev.findIndex(
          (val, idx) => val === null && parsed.blanks[idx]?.kind === category
        );
      } else {
        targetIdx = prev.indexOf(null);
      }
      if (targetIdx === -1) return prev;
      const next = [...prev];
      next[targetIdx] = chipIndex;
      return next;
    });
    setSelectedSlotIndex(null);
  }

  function handleRemoveSlot(slotIndex: number) {
    if (disabled) return;
    setSlots((prev) => {
      const next = [...prev];
      next[slotIndex] = null;
      return next;
    });
  }

  function renderPassageSegment(seg: string, keyPrefix: string) {
    const paragraphs = seg.split(/\n{2,}/);
    return paragraphs.map((para, pIdx) => (
      <span key={`${keyPrefix}-p-${pIdx}`} className="contents">
        {pIdx > 0 && <span className="block w-full h-3" aria-hidden="true" />}
        {para.split("\n").map((line, lIdx) => (
          <span key={`${keyPrefix}-l-${pIdx}-${lIdx}`} className="contents">
            {lIdx > 0 && <br />}
            {line && <span>{renderInlineFurigana(line)}</span>}
          </span>
        ))}
      </span>
    ));
  }

  const activeChipText =
    activeChipIndex !== null ? chipTextByIndex.get(activeChipIndex) ?? "" : "";
  const activeChipCategory =
    activeChipIndex !== null
      ? chipCategoryByIndex.get(activeChipIndex)
      : undefined;

  return (
    <DndContext
      sensors={sensors}
      collisionDetection={closestCenter}
      onDragStart={handleDragStart}
      onDragEnd={handleDragEnd}
      onDragCancel={() => setActiveChipIndex(null)}
    >
      <div className="space-y-4">
        {parsed.contextText && (
          <PromptText
            text={`:::context\n${parsed.contextText}\n:::`}
            enableUnderline={false}
          />
        )}

        {(hasVocabBlanks || hasGrammarBlanks) && (
          <div className="flex flex-wrap items-center gap-3 text-[11px] text-muted-foreground">
            {hasVocabBlanks && (
              <span className="inline-flex items-center gap-1.5">
                <span className="rounded border border-dashed border-amber-500/70 bg-amber-500/10 px-1.5 py-0.5 font-semibold text-amber-700 dark:text-amber-300">
                  【①】
                </span>
                Key vocabulary
              </span>
            )}
            {hasGrammarBlanks && (
              <span className="inline-flex items-center gap-1.5">
                <span className="rounded border border-dashed border-primary/70 bg-primary/15 px-1.5 py-0.5 text-[11px] font-semibold text-primary">
                  ②
                </span>
                Grammar / expression
              </span>
            )}
          </div>
        )}

        <div className="rounded-lg border bg-muted/20 p-4 sm:p-5">
          <div className="text-base leading-[2.7] text-foreground break-words">
            {parsed.segments.map((seg, idx) => (
              <span key={idx} className="contents">
                {seg && renderPassageSegment(seg, `seg-${idx}`)}
                {idx < parsed.blanks.length && (
                  <ClozeDropSlot
                    blank={parsed.blanks[idx]}
                    placedChipIndex={slots[idx]}
                    chipTextByIndex={chipTextByIndex}
                    activeChipCategory={activeChipCategory}
                    isFocused={selectedSlotIndex === idx}
                    disabled={disabled}
                    slotStatus={
                      !disabled
                        ? "neutral"
                        : evaluation.slotResults[idx]
                        ? "correct"
                        : "wrong"
                    }
                    expectedText={evaluation.expected[idx]}
                    onSelectSlot={() =>
                      setSelectedSlotIndex((prev) =>
                        prev === idx ? null : idx
                      )
                    }
                    onRemove={() => handleRemoveSlot(idx)}
                  />
                )}
              </span>
            ))}
          </div>
        </div>

        <ClozeBankDropZone disabled={disabled}>
          <div className="flex flex-wrap items-center justify-between gap-2 mb-2.5">
            <span className="text-[11px] font-medium text-muted-foreground">
              Drag words into the blanks (or click a blank, then a word) ·{" "}
              <span className="text-foreground tabular-nums">
                {filledCount}/{totalBlanks} filled
              </span>
            </span>
            {!disabled && anyFilled && (
              <Button
                type="button"
                size="sm"
                variant="ghost"
                onClick={() => {
                  setSlots(Array.from({ length: totalBlanks }, () => null));
                  setSelectedSlotIndex(null);
                }}
                className="h-7 px-2 text-xs"
              >
                <RotateCcw className="size-3 mr-1" />
                Clear
              </Button>
            )}
          </div>

          <div
            className={cn(
              "grid gap-3",
              vocabItems.length > 0 && grammarItems.length > 0
                ? "grid-cols-1 md:grid-cols-2"
                : "grid-cols-1"
            )}
          >
            {vocabItems.length > 0 && (
              <div className="rounded-lg border border-amber-500/35 bg-amber-500/[0.04] p-3 space-y-2">
                <div className="flex items-center justify-between gap-2">
                  <span className="inline-flex items-center gap-1.5 text-xs font-semibold text-amber-800 dark:text-amber-300">
                    <span className="rounded border border-dashed border-amber-500/70 bg-amber-500/15 px-1.5 py-0.5 text-[11px]">
                      【】
                    </span>
                    Vocabulary
                  </span>
                  <span className="text-[11px] text-muted-foreground tabular-nums">
                    {
                      vocabItems.filter(
                        (i) => !placedLabelByChip.has(i.chipIndex)
                      ).length
                    }
                    /{vocabItems.length} left
                  </span>
                </div>
                <div className="flex flex-wrap gap-2">
                  {vocabItems.map((item) => (
                    <ClozeBankChip
                      key={item.chipIndex}
                      item={item}
                      placedLabel={placedLabelByChip.get(item.chipIndex) ?? null}
                      disabled={disabled}
                      onClick={() => handleBankClick(item.chipIndex)}
                    />
                  ))}
                </div>
              </div>
            )}

            {grammarItems.length > 0 && (
              <div className="rounded-lg border border-primary/30 bg-primary/[0.04] p-3 space-y-2">
                <div className="flex items-center justify-between gap-2">
                  <span className="inline-flex items-center gap-1.5 text-xs font-semibold text-primary">
                    <span className="rounded border border-dashed border-primary/70 bg-primary/15 px-1.5 py-0.5 text-[11px] font-semibold text-primary">
                      ___
                    </span>
                    Grammar
                  </span>
                  <span className="text-[11px] text-muted-foreground tabular-nums">
                    {
                      grammarItems.filter(
                        (i) => !placedLabelByChip.has(i.chipIndex)
                      ).length
                    }
                    /{grammarItems.length} left
                  </span>
                </div>
                <div className="flex flex-wrap gap-2">
                  {grammarItems.map((item) => (
                    <ClozeBankChip
                      key={item.chipIndex}
                      item={item}
                      placedLabel={placedLabelByChip.get(item.chipIndex) ?? null}
                      disabled={disabled}
                      onClick={() => handleBankClick(item.chipIndex)}
                    />
                  ))}
                </div>
              </div>
            )}
          </div>

          {sharedItems.length > 0 && (
            <div className="mt-3 rounded-lg border border-border/80 bg-muted/20 p-3 space-y-2">
              <div className="flex items-center justify-between gap-2">
                <span className="text-xs font-semibold text-muted-foreground">
                  Other Words
                </span>
                <span className="text-[11px] text-muted-foreground tabular-nums">
                  {
                    sharedItems.filter(
                      (i) => !placedLabelByChip.has(i.chipIndex)
                    ).length
                  }
                  /{sharedItems.length} left
                </span>
              </div>
              <div className="flex flex-wrap gap-2">
                {sharedItems.map((item) => (
                  <ClozeBankChip
                    key={item.chipIndex}
                    item={item}
                    placedLabel={placedLabelByChip.get(item.chipIndex) ?? null}
                    disabled={disabled}
                    onClick={() => handleBankClick(item.chipIndex)}
                  />
                ))}
              </div>
            </div>
          )}
        </ClozeBankDropZone>

        {!disabled && (
          <div className="flex items-center justify-end">
            <Button type="button" disabled={!allFilled} onClick={handleCheck}>
              <Check className="size-4 mr-1" />
              Check
            </Button>
          </div>
        )}
      </div>

      <DragOverlay dropAnimation={null}>
        {activeChipIndex !== null ? (
          <div
            className={cn(
              "inline-flex items-center rounded-md border px-2.5 py-1 text-sm font-medium shadow-lg",
              activeChipCategory === "vocab"
                ? "border-amber-500 bg-background text-amber-800 dark:text-amber-300"
                : "border-primary bg-background text-primary"
            )}
          >
            {renderInlineFurigana(activeChipText)}
          </div>
        ) : null}
      </DragOverlay>
    </DndContext>
  );
}
