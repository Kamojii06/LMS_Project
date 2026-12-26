"use client";

import { PromptText } from "@/components/quiz/PromptText";
import { Button } from "@/components/ui/button";
import {
  isStarOrderAnswerCorrect,
  normalizeStarOrderAnswer,
  parseFuriganaParts,
  parseStarOrderPrompt,
  QUIZ_OPTION_KEYS,
  QuizOptionKey,
  QuizOptionsMap,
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
import { Check, GripHorizontal, RotateCcw, Star, X } from "lucide-react";
import { useCallback, useEffect, useMemo, useState } from "react";

interface StarOrderPadProps {
  questionText: string;
  options: QuizOptionsMap;
  targetOrder: string;
  disabled?: boolean;
  onResult: (result: { isCorrect: boolean; orderAnswer: string }) => void;
}

type SlotState = Array<QuizOptionKey | null>;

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

function OptionChipContent({
  optKey,
  text,
  compact = false,
}: {
  optKey: QuizOptionKey;
  text: string;
  compact?: boolean;
}) {
  return (
    <span className="inline-flex items-center gap-1.5 min-w-0">
      <span
        className={cn(
          "inline-flex shrink-0 items-center justify-center rounded border border-primary/30 bg-primary/10 font-semibold text-primary",
          compact ? "size-5 text-[11px]" : "size-6 text-xs"
        )}
      >
        {optKey}
      </span>
      <span className={cn("truncate max-w-[220px]", compact ? "text-sm" : "text-sm")}>
        {renderInlineFurigana(text)}
      </span>
    </span>
  );
}

function PlacedSlotChip({
  slotIndex,
  optKey,
  text,
  disabled,
  slotStatus,
  onRemove,
}: {
  slotIndex: number;
  optKey: QuizOptionKey;
  text: string;
  disabled: boolean;
  slotStatus: "neutral" | "correct" | "wrong";
  onRemove: () => void;
}) {
  const { attributes, listeners, setNodeRef, isDragging } = useDraggable({
    id: `slot-item-${slotIndex}`,
    disabled,
    data: { source: "slot", fromSlot: slotIndex, key: optKey },
  });

  return (
    <div
      ref={setNodeRef}
      {...attributes}
      {...listeners}
      className={cn(
        "group inline-flex items-center gap-1.5 rounded-md border px-2 py-1 text-sm font-medium shadow-xs transition-colors select-none",
        !disabled && "cursor-grab active:cursor-grabbing touch-none",
        isDragging && "opacity-30",
        slotStatus === "correct"
          ? "border-emerald-500 bg-emerald-500/15 text-emerald-900 dark:text-emerald-200"
          : slotStatus === "wrong"
          ? "border-rose-500 bg-rose-500/15 text-rose-900 dark:text-rose-200"
          : "border-primary/50 bg-background text-foreground hover:border-primary"
      )}
    >
      <span
        className={cn(
          "inline-flex size-5 shrink-0 items-center justify-center rounded text-[11px] font-bold",
          slotStatus === "correct"
            ? "bg-emerald-600 text-white"
            : slotStatus === "wrong"
            ? "bg-rose-600 text-white"
            : "bg-primary text-primary-foreground"
        )}
      >
        {optKey}
      </span>
      <span className="leading-snug">{renderInlineFurigana(text)}</span>
      {!disabled && (
        <button
          type="button"
          onPointerDown={(e) => e.stopPropagation()}
          onClick={(e) => {
            e.stopPropagation();
            onRemove();
          }}
          aria-label={`Remove ${optKey}`}
          className="ml-0.5 rounded p-0.5 text-muted-foreground hover:bg-muted hover:text-foreground cursor-pointer"
        >
          <X className="size-3" />
        </button>
      )}
    </div>
  );
}

function DropSlot({
  slotIndex,
  isStarSlot,
  placedKey,
  options,
  disabled,
  slotStatus,
  onRemove,
  inline,
}: {
  slotIndex: number;
  isStarSlot: boolean;
  placedKey: QuizOptionKey | null;
  options: QuizOptionsMap;
  disabled: boolean;
  slotStatus: "neutral" | "correct" | "wrong";
  onRemove: () => void;
  inline: boolean;
}) {
  const { setNodeRef, isOver } = useDroppable({
    id: `slot-${slotIndex}`,
    disabled,
    data: { target: "slot", slotIndex },
  });

  return (
    <span
      ref={setNodeRef}
      className={cn(
        "relative inline-flex items-center justify-center align-middle rounded-lg border-2 transition-all",
        inline ? "mx-1 my-1 min-w-[92px] min-h-[40px] px-1.5 py-1" : "w-full min-h-[52px] px-2.5 py-1.5",
        placedKey
          ? "border-transparent bg-transparent px-0 py-0"
          : isStarSlot
          ? "border-dashed border-amber-500/80 bg-amber-500/10"
          : "border-dashed border-muted-foreground/45 bg-muted/30",
        isOver &&
          !disabled &&
          "border-solid border-primary bg-primary/10 ring-2 ring-primary/30 scale-[1.02]"
      )}
    >
      {placedKey ? (
        <div className="relative inline-flex items-center">
          {isStarSlot && (
            <span
              className={cn(
                "absolute -top-2.5 -right-2 z-10 inline-flex size-4 items-center justify-center rounded-full shadow-xs",
                slotStatus === "correct"
                  ? "bg-emerald-600 text-white"
                  : slotStatus === "wrong"
                  ? "bg-rose-600 text-white"
                  : "bg-amber-500 text-white"
              )}
              title="Star slot"
            >
              <Star className="size-2.5 fill-current" />
            </span>
          )}
          <PlacedSlotChip
            slotIndex={slotIndex}
            optKey={placedKey}
            text={options[placedKey]}
            disabled={disabled}
            slotStatus={slotStatus}
            onRemove={onRemove}
          />
        </div>
      ) : (
        <span
          className={cn(
            "inline-flex items-center gap-1 text-xs font-semibold select-none",
            isStarSlot
              ? "text-amber-600 dark:text-amber-400"
              : "text-muted-foreground"
          )}
        >
          {isStarSlot ? (
            <>
              <Star className="size-3.5 fill-current" />
              <span className="sr-only">Star slot #{slotIndex + 1}</span>
            </>
          ) : (
            <span>{slotIndex + 1}</span>
          )}
        </span>
      )}
    </span>
  );
}

function BankOptionCard({
  optKey,
  text,
  placedSlotIndex,
  isStarSlot,
  disabled,
  onClick,
}: {
  optKey: QuizOptionKey;
  text: string;
  placedSlotIndex: number;
  isStarSlot: boolean;
  disabled: boolean;
  onClick: () => void;
}) {
  const isPlaced = placedSlotIndex !== -1;
  const { attributes, listeners, setNodeRef, isDragging } = useDraggable({
    id: `bank-${optKey}`,
    disabled,
    data: { source: "bank", key: optKey },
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
        "group relative flex items-center gap-2.5 rounded-lg border px-3 py-2.5 text-left transition-all select-none",
        !disabled && "cursor-grab active:cursor-grabbing touch-none",
        isDragging && "opacity-35 scale-[0.98]",
        isPlaced
          ? "border-dashed border-border bg-muted/30 text-muted-foreground opacity-65 hover:opacity-90"
          : "border-border bg-background hover:border-primary hover:bg-accent/40 text-foreground"
      )}
    >
      <span
        className={cn(
          "flex size-6 shrink-0 items-center justify-center rounded-md border text-xs font-semibold transition-colors",
          isPlaced
            ? "border-border bg-muted text-muted-foreground"
            : "border-border bg-muted text-muted-foreground group-hover:border-primary group-hover:text-primary"
        )}
      >
        {optKey}
      </span>

      <span className="flex-1 text-sm leading-snug min-w-0">
        {renderInlineFurigana(text)}
      </span>

      {isPlaced ? (
        <span
          className={cn(
            "shrink-0 rounded px-1.5 py-0.5 text-[10px] font-semibold",
            isStarSlot
              ? "bg-amber-500/20 text-amber-700 dark:text-amber-300"
              : "bg-primary/10 text-primary"
          )}
        >
          #{placedSlotIndex + 1}
          {isStarSlot ? " ★" : ""}
        </span>
      ) : (
        !disabled && (
          <GripHorizontal className="size-3.5 shrink-0 text-muted-foreground/50 group-hover:text-muted-foreground" />
        )
      )}
    </button>
  );
}

function BankDropZone({
  children,
  disabled,
}: {
  children: React.ReactNode;
  disabled: boolean;
}) {
  const { setNodeRef, isOver } = useDroppable({
    id: "bank",
    disabled,
    data: { target: "bank" },
  });

  return (
    <div
      ref={setNodeRef}
      className={cn(
        "rounded-lg border border-dashed p-3 transition-colors",
        isOver && !disabled
          ? "border-primary bg-primary/5"
          : "border-border/70 bg-muted/15"
      )}
    >
      {children}
    </div>
  );
}

export function StarOrderPad({
  questionText,
  options,
  targetOrder,
  disabled = false,
  onResult,
}: StarOrderPadProps) {
  const parsed = useMemo(
    () => parseStarOrderPrompt(questionText),
    [questionText]
  );
  const expectedNorm = useMemo(
    () => normalizeStarOrderAnswer(targetOrder),
    [targetOrder]
  );

  const [slots, setSlots] = useState<SlotState>([null, null, null, null]);
  const [activeKey, setActiveKey] = useState<QuizOptionKey | null>(null);

  const allFilled = slots.every((s) => s !== null);
  const anyFilled = slots.some((s) => s !== null);

  const sensors = useSensors(
    useSensor(PointerSensor, { activationConstraint: { distance: 4 } }),
    useSensor(TouchSensor, {
      activationConstraint: { delay: 120, tolerance: 5 },
    }),
    useSensor(KeyboardSensor)
  );

  const handleCheck = useCallback(() => {
    if (disabled || !allFilled) return;
    const orderAnswer = slots.join("");
    const isCorrect = isStarOrderAnswerCorrect(orderAnswer, targetOrder);
    onResult({ isCorrect, orderAnswer });
  }, [disabled, allFilled, slots, targetOrder, onResult]);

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
    const key = event.active.data.current?.key as QuizOptionKey | undefined;
    setActiveKey(key ?? null);
  }

  function handleDragEnd(event: DragEndEvent) {
    setActiveKey(null);
    if (disabled) return;

    const { active, over } = event;
    if (!over) return;

    const source = active.data.current?.source as "bank" | "slot" | undefined;
    const key = active.data.current?.key as QuizOptionKey | undefined;
    const fromSlot = active.data.current?.fromSlot as number | undefined;
    const target = over.data.current?.target as "slot" | "bank" | undefined;

    if (!key || !source || !target) return;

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
    if (typeof toSlot !== "number" || toSlot < 0 || toSlot > 3) return;

    setSlots((prev) => {
      const next = [...prev];
      const existingAtTarget = next[toSlot];

      if (source === "slot" && typeof fromSlot === "number") {
        if (fromSlot === toSlot) return prev;
        next[toSlot] = key;
        next[fromSlot] = existingAtTarget;
        return next;
      }

      const oldSlot = next.indexOf(key);
      if (oldSlot !== -1) {
        if (oldSlot === toSlot) return prev;
        next[toSlot] = key;
        next[oldSlot] = existingAtTarget;
        return next;
      }

      next[toSlot] = key;
      return next;
    });
  }

  function handleBankClick(optKey: QuizOptionKey) {
    if (disabled) return;
    setSlots((prev) => {
      const existingIdx = prev.indexOf(optKey);
      if (existingIdx !== -1) {
        const next = [...prev];
        next[existingIdx] = null;
        return next;
      }
      const firstEmpty = prev.indexOf(null);
      if (firstEmpty === -1) return prev;
      const next = [...prev];
      next[firstEmpty] = optKey;
      return next;
    });
  }

  function handleRemoveSlot(slotIndex: number) {
    if (disabled) return;
    setSlots((prev) => {
      const next = [...prev];
      next[slotIndex] = null;
      return next;
    });
  }

  function getSlotStatus(slotIndex: number): "neutral" | "correct" | "wrong" {
    if (!disabled || !expectedNorm) return "neutral";
    const placed = slots[slotIndex];
    if (!placed) return "wrong";
    return placed === expectedNorm[slotIndex] ? "correct" : "wrong";
  }

  return (
    <DndContext
      sensors={sensors}
      collisionDetection={closestCenter}
      onDragStart={handleDragStart}
      onDragEnd={handleDragEnd}
      onDragCancel={() => setActiveKey(null)}
    >
      <div className="space-y-4">
        {parsed.contextText && (
          <PromptText
            text={`:::context\n${parsed.contextText}\n:::`}
            enableUnderline={false}
          />
        )}

        <div className="rounded-lg border bg-muted/20 p-4">
          {parsed.hasInlineSlots ? (
            <div className="text-base sm:text-lg font-medium leading-[2.6] text-foreground flex flex-wrap items-center">
              {parsed.segments.map((seg, idx) => (
                <span key={idx} className="contents">
                  {seg && (
                    <span className="whitespace-pre-wrap">
                      {renderInlineFurigana(seg)}
                    </span>
                  )}
                  {idx < 4 && (
                    <DropSlot
                      slotIndex={idx}
                      isStarSlot={idx === parsed.starSlotIndex}
                      placedKey={slots[idx]}
                      options={options}
                      disabled={disabled}
                      slotStatus={getSlotStatus(idx)}
                      onRemove={() => handleRemoveSlot(idx)}
                      inline
                    />
                  )}
                </span>
              ))}
            </div>
          ) : (
            <div className="space-y-4">
              {parsed.mainText && (
                <div className="text-base font-medium leading-relaxed text-foreground">
                  <PromptText text={parsed.mainText} enableUnderline={false} />
                </div>
              )}
              <div className="grid grid-cols-1 sm:grid-cols-2 md:grid-cols-4 gap-2.5">
                {[0, 1, 2, 3].map((slotIdx) => (
                  <div key={slotIdx} className="space-y-1">
                    <span
                      className={cn(
                        "block text-[11px] font-medium",
                        slotIdx === parsed.starSlotIndex
                          ? "text-amber-600 dark:text-amber-400"
                          : "text-muted-foreground"
                      )}
                    >
                      Slot {slotIdx + 1}
                      {slotIdx === parsed.starSlotIndex ? " ★" : ""}
                    </span>
                    <DropSlot
                      slotIndex={slotIdx}
                      isStarSlot={slotIdx === parsed.starSlotIndex}
                      placedKey={slots[slotIdx]}
                      options={options}
                      disabled={disabled}
                      slotStatus={getSlotStatus(slotIdx)}
                      onRemove={() => handleRemoveSlot(slotIdx)}
                      inline={false}
                    />
                  </div>
                ))}
              </div>
            </div>
          )}
        </div>

        <BankDropZone disabled={disabled}>
          <div className="flex items-center justify-between gap-2 mb-2.5">
            <span className="text-[11px] font-medium text-muted-foreground">
              Drag A–D into the blanks (or click to place / remove)
            </span>
            {!disabled && anyFilled && (
              <Button
                type="button"
                size="sm"
                variant="ghost"
                onClick={() => setSlots([null, null, null, null])}
                className="h-7 px-2 text-xs"
              >
                <RotateCcw className="size-3 mr-1" />
                Clear
              </Button>
            )}
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
            {QUIZ_OPTION_KEYS.map((optKey) => {
              const placedIdx = slots.indexOf(optKey);
              return (
                <BankOptionCard
                  key={optKey}
                  optKey={optKey}
                  text={options[optKey]}
                  placedSlotIndex={placedIdx}
                  isStarSlot={
                    placedIdx !== -1 && placedIdx === parsed.starSlotIndex
                  }
                  disabled={disabled}
                  onClick={() => handleBankClick(optKey)}
                />
              );
            })}
          </div>
        </BankDropZone>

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
        {activeKey ? (
          <div className="inline-flex items-center rounded-md border border-primary bg-background px-2.5 py-1.5 shadow-lg">
            <OptionChipContent
              optKey={activeKey}
              text={options[activeKey]}
              compact
            />
          </div>
        ) : null}
      </DragOverlay>
    </DndContext>
  );
}
