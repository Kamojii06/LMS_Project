import { parseFuriganaParts, parsePromptSegments } from "@/lib/adaptive-quiz";
import { Fragment } from "react";

const CODE_FENCE = "`".repeat(3);
const CODE_BLOCK_SPLIT_REGEX = new RegExp(
  "(\\x60{3}[^\\n]*\\n[\\s\\S]*?\\x60{3})",
  "g"
);
const CODE_BLOCK_MATCH_REGEX = new RegExp(
  "^\\x60{3}([^\\n]*)\\n([\\s\\S]*?)\\x60{3}$"
);

function renderFurigana(text: string) {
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

function renderHighlightedOrPlain(text: string, enableUnderline: boolean) {
  if (!enableUnderline) {
    return renderFurigana(text);
  }
  return parsePromptSegments(text).map((seg, i) =>
    seg.highlighted ? (
      <span key={i}>
        {" "}
        <span className="underline decoration-2 decoration-primary underline-offset-4 font-semibold text-primary">
          {renderFurigana(seg.text.trim())}
        </span>{" "}
      </span>
    ) : (
      <span key={i}>{renderFurigana(seg.text)}</span>
    )
  );
}

function renderInlineFormatted(text: string, enableUnderline: boolean) {
  const parts = text.split(/(`[^`\n]+`|\*\*[^*\n]+\*\*)/g);
  return parts.map((part, idx) => {
    if (!part) return null;
    if (part.startsWith("`") && part.endsWith("`") && part.length > 2) {
      return (
        <code
          key={idx}
          className="rounded bg-muted px-1 py-0.5 font-mono text-[0.88em] font-normal"
        >
          {part.slice(1, -1)}
        </code>
      );
    }
    if (part.startsWith("**") && part.endsWith("**") && part.length > 4) {
      return (
        <strong key={idx} className="font-semibold text-foreground">
          {renderFurigana(part.slice(2, -2))}
        </strong>
      );
    }
    return (
      <Fragment key={idx}>
        {renderHighlightedOrPlain(part, enableUnderline)}
      </Fragment>
    );
  });
}

function renderTextAndCode(segment: string, enableUnderline: boolean) {
  const blocks = segment.split(CODE_BLOCK_SPLIT_REGEX);
  return blocks.map((block, idx) => {
    if (!block) return null;
    const codeMatch = block.match(CODE_BLOCK_MATCH_REGEX);
    if (codeMatch) {
      const lang = codeMatch[1].trim();
      const code = codeMatch[2].replace(/\n$/, "");
      return (
        <div
          key={idx}
          className="my-2 overflow-hidden rounded-md border bg-muted/50"
        >
          {lang && (
            <div className="border-b bg-muted/70 px-3 py-1 font-mono text-[10px] uppercase tracking-wide text-muted-foreground">
              {lang}
            </div>
          )}
          <pre className="overflow-x-auto p-3 font-mono text-xs font-normal leading-relaxed">
            <code>{code}</code>
          </pre>
        </div>
      );
    }

    const trimmed = block.trim();
    if (!trimmed) return null;
    return (
      <div key={idx} className="whitespace-pre-wrap">
        {renderInlineFormatted(trimmed, enableUnderline)}
      </div>
    );
  });
}

export function PromptText({
  text,
  enableUnderline = true,
}: {
  text: string;
  enableUnderline?: boolean;
}) {
  const hasRichBlock =
    text.includes(":::context\n") ||
    text.includes(CODE_FENCE) ||
    text.includes("\n");

  if (!hasRichBlock) {
    return <>{renderInlineFormatted(text, enableUnderline)}</>;
  }

  const sections = text.split(/(:::context\n[\s\S]*?\n:::)/g);

  return (
    <div className="space-y-2">
      {sections.map((section, idx) => {
        if (!section) return null;
        const ctxMatch = section.match(/^:::context\n([\s\S]*?)\n:::$/);
        if (ctxMatch) {
          return (
            <div
              key={idx}
              className="rounded-md border border-border/80 bg-muted/40 px-3 py-2.5 text-xs font-normal leading-relaxed text-muted-foreground space-y-1.5"
            >
              {renderTextAndCode(ctxMatch[1], false)}
            </div>
          );
        }
        return (
          <Fragment key={idx}>
            {renderTextAndCode(section, enableUnderline)}
          </Fragment>
        );
      })}
    </div>
  );
}

function renderMainReason(mainReason: string) {
  const match = mainReason.match(/^(Đáp án đúng là [A-D])(\b[\s\S]*)$/i);
  if (!match) {
    return renderInlineFormatted(mainReason, false);
  }
  return (
    <>
      <span className="font-semibold text-foreground">{match[1]}</span>
      {renderInlineFormatted(match[2], false)}
    </>
  );
}

export function ExplanationText({ text }: { text: string }) {
  const trimmed = text.trim();
  if (!trimmed) return null;

  const wrongSplit = trimmed.split(
    /\s*\|\s*(?=Vì sao các câu khác sai\s*:)/i
  );

  if (wrongSplit.length === 2) {
    const mainReason = wrongSplit[0].trim();
    const wrongBody = wrongSplit[1]
      .replace(/^Vì sao các câu khác sai\s*:\s*/i, "")
      .trim();
    const wrongItems = wrongBody
      .split(/;\s*(?=\([A-D]\)\s)/)
      .map((item) => item.trim().replace(/\.$/, ""))
      .filter(Boolean);

    return (
      <div className="space-y-2 leading-relaxed">
        <div className="whitespace-pre-wrap">{renderMainReason(mainReason)}</div>
        {wrongItems.length > 0 && (
          <div className="space-y-1 pt-1.5 border-t border-border/50">
            <div className="font-medium text-foreground">
              Vì sao các câu khác sai:
            </div>
            <ul className="space-y-1">
              {wrongItems.map((item, idx) => {
                const optMatch = item.match(/^(\([A-D]\))\s*([\s\S]+)$/);
                return (
                  <li key={idx} className="flex items-start gap-1.5">
                    <span className="font-semibold text-foreground shrink-0">
                      {optMatch ? optMatch[1] : "•"}
                    </span>
                    <span className="flex-1">
                      {renderInlineFormatted(optMatch ? optMatch[2] : item, false)}
                    </span>
                  </li>
                );
              })}
            </ul>
          </div>
        )}
      </div>
    );
  }

  return (
    <div className="whitespace-pre-wrap leading-relaxed">
      {renderMainReason(trimmed)}
    </div>
  );
}