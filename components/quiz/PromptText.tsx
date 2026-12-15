import { parseFuriganaParts, parsePromptSegments } from "@/lib/adaptive-quiz";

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

export function PromptText({ text }: { text: string }) {
  return (
    <>
      {parsePromptSegments(text).map((seg, i) =>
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
      )}
    </>
  );
}
