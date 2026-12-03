import { parsePromptSegments } from "@/lib/adaptive-quiz";

export function PromptText({ text }: { text: string }) {
  return (
    <>
      {parsePromptSegments(text).map((seg, i) =>
        seg.highlighted ? (
          <span key={i}>
            {" "}
            <span className="underline decoration-2 decoration-primary underline-offset-4 font-semibold text-primary">
              {seg.text.trim()}
            </span>{" "}
          </span>
        ) : (
          <span key={i}>{seg.text}</span>
        )
      )}
    </>
  );
}
